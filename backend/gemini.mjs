/** Chamada direta ao Gemini, tentando outro modelo quando um falha. */
const models = () => [...new Set([process.env.GEMINI_MODEL || "gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-2.5-flash"])];

export async function geminiGenerate(body, { fetcher = fetch, key = process.env.GEMINI_API_KEY, timeoutMs = 20000 } = {}) {
  if (!key) throw new Error("GEMINI_API_KEY ausente");
  let lastError;
  for (const model of models()) {
    try {
      const response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`Gemini ${model} ${response.status}: ${(await response.text()).slice(0, 160)}`);
      const candidate = (await response.json())?.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      const text = parts.filter((p) => !p.thought && p.text).map((p) => p.text).join("").trim();
      const calls = parts.filter((p) => p.functionCall).map((p) => p.functionCall);
      if (!text && !calls.length) throw new Error(`Gemini ${model}: resposta vazia (${candidate?.finishReason || "sem motivo"})`);
      return { text, calls, sources: candidate?.groundingMetadata?.groundingChunks?.map((c) => c.web).filter(Boolean) || [] };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
