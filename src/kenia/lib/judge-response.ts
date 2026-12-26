import { readChatSse } from "./chat-stream";
import { judgeHttpError, JudgeRequestError } from "./judge-errors";
import { JUDGE_BASE_PROMPT, AREA_PROMPTS } from "../../../supabase/functions/_shared/judge_prompt";

export const DEFAULT_JUDGE_MODEL = "big-pickle";

export function resolveJudgeModel(stored: string, availableModels: readonly string[]) {
  return availableModels.includes(stored) ? stored : DEFAULT_JUDGE_MODEL;
}

async function readResponse(response: Response, onDelta: (text: string) => void): Promise<string> {
  if (!response.ok) throw await judgeHttpError(response);
  let reply: string;
  if (response.headers.get("content-type")?.includes("application/json")) {
    const data = await response.json();
    if (data.error) throw new Error(typeof data.error === "string" ? data.error : data.error.message);
    reply = data.response ?? data.reply ?? data.choices?.[0]?.message?.content ?? "";
    if (typeof reply !== "string" || !reply.trim()) throw new Error("Resposta vazia do juiz.");
    onDelta(reply);
  } else reply = await readChatSse(response, onDelta);
  // The old deployed judge encodes provider errors as successful SSE content.
  if (/^\s*Erro:\s*(?:todos?\s+(?:os\s+)?provedores?\s+falharam|API key is inactive)/i.test(reply)) throw new Error(reply);
  return reply;
}

export async function requestJudgeReply(options: {
  baseUrl: string; authorization: string; apiKey: string; model: string; area: string;
  messages: Array<{ role: string; content: unknown }>;
  onDelta: (text: string) => void; onReset: () => void;
}, fetcher: typeof fetch = fetch): Promise<string> {
  const headers = { "Content-Type": "application/json", Authorization: options.authorization, apikey: options.apiKey };
  const base = options.baseUrl.replace(/\/+$/, "");
  try {
    const response = await fetcher(`${base}/functions/v1/judge-ai`, {
      method: "POST", headers, body: JSON.stringify({ messages: options.messages, model: options.model, area: options.area, cloudOnly: true }),
    });
    return await readResponse(response, options.onDelta);
  } catch (error) {
    // Only the known legacy endpoint failures justify another request.
    // Payment, permissions, rate limits and unknown outcomes never replay inference.
    const legacyError = error instanceof Error && /^\s*Erro:\s*(?:todos?\s+(?:os\s+)?provedores?\s+falharam|API key is inactive)/i.test(error.message);
    if (!(error instanceof JudgeRequestError && error.status === 404) && !legacyError) throw error;
    options.onReset();
    // Use the same live multimodel path, preserving the shared legal protocol and area.
    const temporal = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full", timeStyle: "short" }).format(new Date());
    const system = `${JUDGE_BASE_PROMPT}${AREA_PROMPTS[options.area] || ""}\n\nCONTEXTO TEMPORAL: ${temporal}.`;
    const response = await fetcher(`${base}/functions/v1/multi-model-chat`, {
      method: "POST", headers, body: JSON.stringify({ messages: options.messages, model: options.model, system, cloudOnly: true }),
    });
    return await readResponse(response, options.onDelta);
  }
}
