// Substitui o gateway de IA do Lovable (sem créditos) pelo Gemini no pacote do construtor.
import { chatCompletion } from "../supabase/functions/_shared/llm.ts";

export class GatewayError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export async function streamResponse({ instructions, input, max_output_tokens }) {
  const result = await chatCompletion({
    messages: [{ role: "system", content: instructions }, ...input],
    response_format: { type: "json_object" }, temperature: 0.2, maxTokens: max_output_tokens,
  });
  if (!result.ok) throw new GatewayError(result.status === 429 ? "rate_limited" : "upstream_error");
  const delta = result.data?.choices?.[0]?.message?.content || "";
  return [{ type: "response.output_text.delta", delta }];
}
