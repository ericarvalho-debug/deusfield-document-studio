import { corsHeaders } from "../_shared/cors.ts";
import { generateImage } from "../_shared/llm.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { prompt, size = "1024x1024", quality = "high", preferProvider = "auto", skipTypoNormalization = false } = body;

    if (!prompt || typeof prompt !== "string") {
      return new Response(
        JSON.stringify({ error: "Prompt é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Usa o fallback automático do llm.ts: Pollinations (grátis) → Lovable (GPT) → Gemini → Emergent
    // preferProvider: "lovable" força GPT (gpt-image-2 via Lovable), "pollinations" = grátis Flux
    const result = await generateImage({
      prompt,
      size,
      quality,
      preferProvider,
      skipTypoNormalization,
    });

    if (!result.ok) {
      return new Response(
        JSON.stringify({ error: result.error || "Falha ao gerar imagem", provider: result.provider }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Pollinations retorna base64, outros podem retornar URL
    const imageData = result.b64
      ? `data:image/png;base64,${result.b64}`
      : result.url;

    return new Response(
      JSON.stringify({
        success: true,
        image: imageData,
        provider: result.provider,
        model: result.model,
        prompt,
        size,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e: any) {
    return new Response(
      JSON.stringify({ error: String(e?.message ?? e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});