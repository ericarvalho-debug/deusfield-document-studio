import { supabase } from "@/integrations/supabase/client";

// A nuvem não tem chave de IA: o treinamento roda no backend da Railway.
const TRAINING_URL = import.meta.env.VITE_TRAINING_URL || "https://backend-gygy-production.up.railway.app";

/** Cabeçalho com o login do painel. */
export async function sessionHeaders() {
  const { data } = await supabase.auth.getSession();
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
}

/** Mesmo formato de retorno de supabase.functions.invoke. */
async function invokeBackend(path, body) {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const response = await fetch(`${TRAINING_URL}/api/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.session?.access_token || ""}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(/^auto_train/.test(body?.action || "") ? 295000 : 150000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) return { data: null, error: new Error(data?.error || `Serviço de IA indisponível (${response.status})`) };
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

/** Para requestJudgeAction: envia o mesmo corpo ao backend, que tem a chave de IA. */
export const judgeFetcher = (_url, init) => {
  const { apikey, ...headers } = init.headers; // o CORS do backend não aceita o cabeçalho apikey
  return fetch(`${TRAINING_URL}/api/training-ai/chat`, { ...init, headers });
};

export const invokeKeys = (action, body) => invokeBackend(`keys/${action}`, body);
export const invokeAssistant = (body) => invokeBackend("assistant", body);
export const invokeTraining = ({ body }) => invokeBackend("training-ai", body);
export const invokeDocumentBuilder = ({ body }) => invokeBackend("document-builder", body);

/** O pedido vem primeiro; o estilo é curto para não abafar a cena. */
export function creativePrompt(topic) {
  return `${String(topic || "").trim()}\n\nFotografia realista para post de um escritório de advocacia brasileiro, com luz natural. Sem texto, letras ou marca d'água.`;
}

/**
 * Gera a imagem na nuvem com o Gemini (o ChatGPT é a reserva). O serviço gratuito do
 * backend fica para quando o usuário o escolhe ou a nuvem falha.
 */
export async function generateCreative(body) {
  if (body.provider !== "pollinations") {
    try {
      const { data, error } = await supabase.functions.invoke("generate-image-free", {
        body: { prompt: creativePrompt(body.topic), preferProvider: "lovable-gemini", skipTypoNormalization: true, size: "1024x1024" },
      });
      if (!error && data?.image) return { image: data.image };
      console.warn("[creatives] nuvem não gerou a imagem:", error?.message || data?.error);
    } catch (e) {
      console.warn("[creatives] nuvem indisponível:", e?.message || e);
    }
  }
  try {
    const response = await fetch(`${TRAINING_URL}/api/creatives/generate`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(170000),
    });
    const data = await response.json();
    const raw = data.image_b64 || "";
    if (!raw) return { image: "", error: data.error || "Imagem não gerada" };
    return { image: `data:image/${raw.startsWith("/9j/") ? "jpeg" : "png"};base64,${raw}` };
  } catch {
    return { image: "", error: "Não foi possível falar com o servidor de imagens." };
  }
}
