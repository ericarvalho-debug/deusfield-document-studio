import { JUDGE_BASE_PROMPT, AREA_PROMPTS } from "../../../supabase/functions/_shared/judge_prompt";

// A nuvem do Lovable está sem chave/créditos de IA: quando ela recusa, o backend da Railway responde.
const BACKEND_URL = import.meta.env.VITE_TRAINING_URL || "https://backend-gygy-production.up.railway.app";

function judgeSystem(area: string) {
  const now = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full", timeStyle: "short" }).format(new Date());
  return `${JUDGE_BASE_PROMPT}${AREA_PROMPTS[area] || ""}\n\nCONTEXTO TEMPORAL: ${now}.`;
}

/** Mesmo contrato do fetch: tenta a função da nuvem e, se falhar, pede ao backend. */
export function withBackendFallback(onFallback: () => void = () => {}, fetcher: typeof fetch = (input, init) => fetch(input, init)) {
  return (async (url: RequestInfo | URL, init?: RequestInit) => {
    try {
      const response = await fetcher(url, init);
      if (response.ok) return response;
    } catch (error) {
      if (init?.signal?.aborted) throw error;
    }
    const { messages, system, area } = JSON.parse(String(init?.body));
    const response = await fetcher(`${BACKEND_URL}/api/training-ai/chat`, {
      method: "POST",
      // O CORS do backend não aceita o cabeçalho apikey.
      headers: { "Content-Type": "application/json", Authorization: new Headers(init?.headers).get("Authorization") || "" },
      body: JSON.stringify({ messages, system: system ?? judgeSystem(area) }),
      signal: init?.signal,
    });
    if (response.ok) onFallback();
    return response;
  }) as typeof fetch;
}
