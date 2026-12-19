import { normalizeCorrection } from "./legal-training-request.mjs";

function errorText(error) {
  return String(error?.message || error || "Erro desconhecido").trim();
}

export function buildMultimodelCorrectionRequest(body) {
  const caseData = { ...(body.case_data || {}) };
  const legalInstructions = String(caseData.legal_review_instructions || "").trim();
  delete caseData.legal_review_instructions;
  const modeLabel = body.mode === "lawyer" ? "ADVOCACIA" : body.mode === "secretary" ? "SECRETARIA" : "JULGAMENTO";
  const system = `Você é um mentor jurídico brasileiro sênior. Reescreva integralmente a resposta do profissional, preservando seus acertos e corrigindo erros e omissões.
Retorne APENAS um objeto JSON válido, sem markdown, com esta estrutura:
{"corrected_response":"texto completo corrigido","changes":[{"original":"trecho original","corrected":"trecho corrigido","reason":"motivo da alteração"}],"summary":"resumo objetivo das melhorias"}
Não invente fatos, leis, artigos, súmulas, precedentes, números de processos, relatores, datas ou links. Use somente jurisprudência fornecida ou efetivamente verificada; declare qualquer limitação de verificação. Não prometa resultados judiciais. Responda em português do Brasil.
${legalInstructions}`;
  const userContent = `Profissional no modo ${modeLabel}. Score obtido: ${Number(body.score) || 0}/100.

CASO:
${JSON.stringify(caseData, null, 2)}

RESPOSTA ORIGINAL DO PROFISSIONAL:
${String(body.user_response || "").trim()}

AVALIAÇÃO DETALHADA:
${JSON.stringify(body.evaluation || {}, null, 2)}

Reescreva a resposta completa com fundamentação pertinente aos fatos fornecidos, argumentos contrários e riscos quando relevantes. Não apresente referências não verificadas como confirmadas.`;
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((message) => message && ["user", "assistant"].includes(message.role) && typeof message.content === "string")
    .slice(-6)
    .map((message) => ({ role: message.role, content: message.content }));
  return {
    model: "llama-3.3-70b-versatile",
    system,
    messages: [...history, { role: "user", content: userContent }],
    cloudOnly: true,
  };
}

export async function readProviderText(response) {
  if (!response.ok) {
    const details = (await response.text()).slice(0, 300);
    throw new Error(`O serviço alternativo respondeu ${response.status}: ${details || "sem detalhes"}`);
  }
  if (response.headers.get("content-type")?.includes("application/json")) {
    const data = await response.json();
    if (data?.error) throw new Error(typeof data.error === "string" ? data.error : data.error.message);
    if (typeof data?.corrected_response === "string") return JSON.stringify(data);
    return data?.response ?? data?.reply ?? data?.choices?.[0]?.message?.content ?? "";
  }
  const body = await response.text();
  let text = "";
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) continue;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    let data;
    try { data = JSON.parse(payload); } catch { continue; }
    if (data?.error) throw new Error(typeof data.error === "string" ? data.error : data.error.message);
    const delta = data?.choices?.[0]?.delta?.content ?? data?.choices?.[0]?.message?.content
      ?? data?.delta?.text ?? data?.response ?? "";
    if (typeof delta === "string") text += delta;
  }
  if (!text.trim()) throw new Error("O serviço alternativo retornou uma resposta vazia.");
  return text;
}

export function parseMultimodelObject(raw) {
  let text = String(raw || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const codeBlock = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (codeBlock) text = codeBlock[1].trim();
  if (!text) throw new Error("A IA alternativa retornou uma resposta vazia.");
  let data;
  try { data = JSON.parse(text); } catch {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try { data = JSON.parse(text.slice(start, end + 1)); } catch {}
    }
  }
  if (!data || typeof data !== "object") throw new Error("A IA alternativa não retornou o resultado estruturado. Tente novamente.");
  return { ...data, provider: "multi-model-chat" };
}

export function parseMultimodelCorrection(raw) {
  return normalizeCorrection(parseMultimodelObject(raw));
}

export async function requestTrainingCorrection(options) {
  try {
    const result = await options.primary();
    if (result?.error) throw result.error;
    return normalizeCorrection(result?.data);
  } catch (primaryError) {
    console.warn("[legal-training] Correção principal indisponível; usando contingência:", errorText(primaryError));
  }

  try {
    const response = await (options.fetcher || globalThis.fetch)(`${options.baseUrl.replace(/\/+$/, "")}/functions/v1/multi-model-chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.accessToken || options.apiKey}`,
        apikey: options.apiKey,
      },
      body: JSON.stringify(buildMultimodelCorrectionRequest(options.body)),
      signal: AbortSignal.timeout(150000),
    });
    return parseMultimodelCorrection(await readProviderText(response));
  } catch (fallbackError) {
    throw new Error(`Não foi possível corrigir a resposta no momento. ${errorText(fallbackError)}`);
  }
}
