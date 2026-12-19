import { readChatSse } from "./chat-stream";
import { JUDGE_BASE_PROMPT, AREA_PROMPTS } from "../../../supabase/functions/_shared/judge_prompt";

type Message = { role: string; content: string; attachments?: { kind: string; dataUrl: string; name: string }[] };
export type JudgeAction = "improve_judge_sentence" | "improve_prompt" | "auto_correct";
export function judgeActionContext(messages: Message[], index: number) {
  const selected = messages[index];
  if (!selected || selected.role !== "assistant" || !selected.content.trim()) throw new Error("Selecione uma sentença concluída.");
  return messages.slice(0, index + 1).map((message) => ({
    role: message.role,
    content: message.attachments?.length ? [
      { type: "text", text: message.content || "Analise os documentos anexados." },
      ...message.attachments.map((a) => a.kind === "image"
        ? { type: "image_url", image_url: { url: a.dataUrl } }
        : { type: "file", file: { filename: a.name, file_data: a.dataUrl } }),
    ] : message.content,
  }));
}
export async function requestJudgeAction(options: {
  baseUrl: string; authorization: string; apiKey: string; model: string; area: string;
  action: JudgeAction; messages: Message[]; index: number;
}, fetcher: typeof fetch = fetch) {
  const messages = judgeActionContext(options.messages, options.index);
  const field = options.action === "improve_prompt" ? "improved_prompt" : "corrected_response";
  const instruction = options.action === "improve_prompt"
    ? "Gere um prompt reutilizável para o Juiz Virtual com base no caso e na sentença selecionada. Não inclua dados pessoais do caso no prompt reutilizável."
    : "Melhore a sentença selecionada, preservando os fatos e as provas. Não invente fatos, leis ou jurisprudência; indique incertezas e informações ausentes.";
  const system = `${JUDGE_BASE_PROMPT}${AREA_PROMPTS[options.area] || ""}\n\n${instruction}\nResponda apenas com um objeto JSON válido contendo ${field} (texto completo), changes (lista de objetos com original, corrected, reason) e reasoning (resumo objetivo das melhorias, sem raciocínio interno).`;
  const response = await fetcher(`${options.baseUrl.replace(/\/+$/, "")}/functions/v1/multi-model-chat`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: options.authorization, apikey: options.apiKey },
    body: JSON.stringify({ messages: [...messages, { role: "user", content: instruction }], model: options.model, system, cloudOnly: true }),
    signal: AbortSignal.timeout(150000),
  });
  if (!response.ok) throw new Error(`Falha ao consultar IA (${response.status}): ${await response.text()}`);
  let raw: string;
  if (response.headers.get("content-type")?.includes("application/json")) {
    const data = await response.json();
    if (data.error) throw new Error(typeof data.error === "string" ? data.error : data.error.message);
    raw = typeof data[field] === "string" ? JSON.stringify(data) : data.response ?? data.reply ?? data.choices?.[0]?.message?.content ?? "";
  } else raw = await readChatSse(response, () => {});
  if (typeof raw !== "string") throw new Error("Formato inválido da resposta da IA.");
  raw = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  if (!raw || /^(?:Erro:|API key is inactive)/i.test(raw)) throw new Error(raw || "A IA retornou uma resposta vazia.");
  let result;
  try { result = JSON.parse(raw); } catch { throw new Error("A IA não retornou o resultado estruturado. Tente novamente."); }
  if (!result || typeof result[field] !== "string" || !result[field].trim()) throw new Error("A IA não retornou o texto solicitado. Tente novamente.");
  return { ...result, changes: Array.isArray(result.changes) ? result.changes.filter((c: unknown) => c && typeof c === "object" && ["original", "corrected", "reason"].every((k) => typeof (c as Record<string, unknown>)[k] === "string")) : [], reasoning: typeof result.reasoning === "string" ? result.reasoning : "" };
}
