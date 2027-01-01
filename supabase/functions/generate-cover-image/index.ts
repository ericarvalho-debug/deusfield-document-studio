import { generateWithNanoBanana, stripDataUrl } from '../_shared/nano-banana.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { prompt, reference_image_base64, logo_base64, provider, title, subtitle, network, format, tone, case_type } = body || {};
    if (!prompt || typeof prompt !== "string") {
      return new Response(JSON.stringify({ error: "Prompt obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build context from optional fields
    const contextParts: string[] = [];
    if (title) contextParts.push(`Título: ${title}`);
    if (subtitle) contextParts.push(`Subtítulo: ${subtitle}`);
    if (network) contextParts.push(`Rede social: ${network}`);
    if (format) contextParts.push(`Formato: ${format}`);
    if (tone) contextParts.push(`Tom: ${tone}`);
    if (case_type) contextParts.push(`Área do direito: ${case_type}`);
    const contextStr = contextParts.length ? `\nContexto adicional:\n${contextParts.join("\n")}` : "";

    // Build ultra-photorealistic prompt that USES the user's actual prompt
    // The nano-banana pipeline already applies ULTRA_PHOTOREALISTIC_LOCK, HYPERREAL_LOCK, etc.
    const fullPrompt = `Ultra-photorealistic professional commercial photography, captured with a real high-end full-frame DSLR camera.

${prompt}

CRITICAL CAMERA SETTINGS: 85mm professional lens, f/5.6 aperture, ISO 100, 1/250s shutter speed, precise autofocus, crystal-clear details, professional studio lighting, balanced exposure, high dynamic range.

IMAGE QUALITY: True photographic realism, natural textures, physically accurate lighting, realistic shadows, professional color grading, extremely high detail, crisp edges, lifelike appearance, 8K photographic quality.

COMPOSITION: Professional editorial composition, vertical 4:5 Instagram format, well-balanced framing.

The final image must look like an authentic photograph taken by an award-winning professional photographer, NOT AI-generated art.

MANDATORY GENERATION RULES:
- Present EXCLUSIVELY people, objects and environments directly related to the requested topic.
- NO animals mixed with unrelated scenes unless the prompt explicitly requests animals.
- NO inventing objects, characters or events unrelated to the subject.
- NO absurd combinations between people, objects, animals and environments.
- NO people with deformed anatomy, duplicated faces, incorrect hands or extra limbs.
- NO fantasy, surreal, magical or fictional elements unless explicitly requested.
- Maintain ABSOLUTE coherence between the requested topic and all visible elements.

PHOTOGRAPHIC STANDARD:
- Produce a photograph with the appearance of a real capture by a professional photographer, using a high-quality full-frame camera.
- Extremely sharp details, natural textures, detailed hair/fur/feathers, anatomically correct proportions, natural expressions.
- Professional balanced lighting, natural shadows, correct perspective, realistic depth of field and natural colors.

SCENARIO:
- Use authentic environments appropriate to the requested topic.
- If the topic is legal: modern law offices, meeting rooms, courts, corporate environments.
- If the topic is nature/animals: natural habitats, outdoor environments.
- If the topic is commercial: professional settings appropriate to the business.

VISUAL IDENTITY:
- Sophisticated aesthetic appropriate to the topic. Professional, polished, high-end appearance.

FINAL QUALITY:
- Hyper-realistic photography, high sharpness.${contextStr}`;

    const toDataUrl = (b64: string) =>
      b64.startsWith("data:") ? b64 : `data:image/png;base64,${b64}`;

    const imageUrls: string[] = [];
    const promptParts: string[] = [fullPrompt];

    if (reference_image_base64) {
      imageUrls.push(toDataUrl(reference_image_base64));
      promptParts.push("Use a primeira imagem enviada como referência visual principal. Preserve a identidade visual do sujeito, recriando-o no cenário solicitado.");
    }
    if (logo_base64) {
      imageUrls.push(toDataUrl(logo_base64));
      promptParts.push("Incorpore o logo enviado (última imagem) de forma discreta e elegante em um dos cantos da arte, preservando suas cores e proporções originais, sem distorcer.");
    }

    // ALWAYS use nano-banana pipeline with ultra-photorealistic locks for ALL generations
    const result = await generateWithNanoBanana({
      prompt: promptParts.join("\n\n"),
      subject: prompt,
      imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
      preferProvider: provider || "auto",
      outputPreset: { w: 1024, h: 1280 }, // 4:5 vertical for Instagram
    });

    if (!result.url) {
      return new Response(JSON.stringify({ error: result.error || "Sem imagem gerada" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ b64_json: stripDataUrl(result.url), image_data_url: result.url, provider: result.provider }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
