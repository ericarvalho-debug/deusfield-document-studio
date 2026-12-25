import { supabase } from "@/integrations/supabase/client";

// A nuvem não tem chave de IA: o treinamento roda no backend da Railway.
const TRAINING_URL = import.meta.env.VITE_TRAINING_URL || "https://backend-gygy-production.up.railway.app";

/** Mesmo formato de retorno de supabase.functions.invoke. */
async function invokeBackend(path, body) {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const response = await fetch(`${TRAINING_URL}/api/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.session?.access_token || ""}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(150000),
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

export const invokeTraining = ({ body }) => invokeBackend("training-ai", body);
export const invokeDocumentBuilder = ({ body }) => invokeBackend("document-builder", body);
