import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const hasEmergent = !!Deno.env.get("EMERGENT_API_KEY");
  const hasOpenAI = !!Deno.env.get("OPENAI_API_KEY");
  const hasGemini = !!Deno.env.get("GEMINI_API_KEY");
  const hasLovable = !!Deno.env.get("LOVABLE_API_KEY");

  return new Response(JSON.stringify({
    emergent: hasEmergent,
    openai: hasOpenAI,
    gemini: hasGemini,
    lovable: hasLovable,
    pollinations: true, // sempre disponível (gratuito)
    recommended: hasOpenAI || hasGemini || hasLovable
      ? "Qualidade alta disponível"
      : "Configure OPENAI_API_KEY ou GEMINI_API_KEY no Supabase para qualidade máxima (GPT-Image-1 / Gemini Nano Banana direto). Pollinations é gratuito mas não aceita referências de imagem para edição/fusão.",
  }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});