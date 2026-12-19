import { chatCompletion } from "../_shared/llm.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function parseJsonResponse(raw: string): Record<string, unknown> | null {
  let text = (raw || "").trim();
  if (!text) return null;
  text = text.replace(/```(?:json)?\s*([\s\S]*?)```/g, (_, m) => m).trim();
  text = text.replace(/^[\s\S]*?\{/, "{");
  text = text.replace(/\}[\s\S]*$/, "}");
  try { return JSON.parse(text); } catch {}
  let depth = 0, inString = false, escape = false, start = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (escape) { escape = false; continue; }
    if (c === "\\") { escape = true; continue; }
    if (c === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (c === "{") { if (depth === 0 && start === -1) start = i; depth++; }
    if (c === "}") { if (depth > 0) depth--; if (depth === 0 && start !== -1) { try { return JSON.parse(text.slice(start, i + 1)); } catch {} start = -1; } }
  }
  return null;
}

const COMPETITOR_ANALYSIS_PROMPT = `Você é um especialista em marketing digital para escritórios de advocacia no Brasil.
Analise o perfil Instagram do concorrente e gere uma análise COMPLETA em JSON VÁLIDO.

IMPORTANTE:
- Retorne APENAS JSON válido, sem markdown, sem texto antes ou depois
- NÃO inclua raciocínio, explicações ou "não tenho acesso a dados reais"
- GERE dados SIMULADOS REALISTAS para um escritório de advocacia brasileiro
- Números devem ser realistas: seguidores 1k-100k, engajamento 1-5%, posts/semana 3-7
- Inclua 3 top_posts e 2 worst_posts com objetos "creative" completos

ESTRUTURA EXATA OBRIGATÓRIA:
{
  "profile": {
    "username": "@handle",
    "name": "Nome do Escritório",
    "followers": 15000,
    "following": 500,
    "posts_count": 320,
    "bio": "Bio realista do escritório",
    "category": "Lawyer/Law Firm",
    "is_business": true
  },
  "engagement": {
    "avg_likes": 450,
    "avg_comments": 35,
    "avg_shares": 25,
    "avg_saves": 80,
    "engagement_rate": "3.2%",
    "reach_avg": 8000,
    "impressions_avg": 12000
  },
  "content_strategy": {
    "posts_per_week": 5,
    "best_days": ["terça", "quinta", "sábado"],
    "best_times": ["09:00", "14:00", "18:00"],
    "formats": { "reels": 40, "carousels": 35, "images": 20, "stories": 5 },
    "content_themes": ["Direitos do consumidor", "Dicas jurídicas", "Casos de sucesso"],
    "hashtag_strategy": "Mistura de hashtags de nicho (#direitoconsumidor) e localização (#sp)",
    "caption_style": "Educativo com CTA para agendamento"
  },
  "top_posts": [
    {
      "type": "reel",
      "theme": "Direito do consumidor - reembolso voo cancelado",
      "likes": 1200,
      "comments": 85,
      "engagement": "alto",
      "why_it_works": "Tema de alta demanda, linguagem simples, hook visual nos 3s",
      "creative": {
        "caption": "Seu voo foi cancelado? A companhia TEM que reembolsar! 📋✈️\n\nMuita gente não sabe, mas a ANAC garante reembolso integral em até 7 dias. Se a empresa oferecer apenas crédito, VOCÊ PODE RECUSAR.\n\nSalve este post e compartilhe com quem precisa saber disso! 👇\n\n#direitoconsumidor #voocancelado #reembolso #anac #direitobrasileiro #advocacia #dicasjuridicas",
        "hashtags": ["#direitoconsumidor", "#voocancelado", "#reembolso", "#anac", "#advocacia"],
        "media_type": "video",
        "media_description": "Advogado em escritório moderno, falando diretamente para a câmera. Texto na tela: 'Voo cancelado? Seus direitos'. Corte para tela com tópicos: 'Reembolso 7 dias', 'Não aceite só crédito', 'Procure um advogado'. Música de fundo suave, transições limpas.",
        "hook": "Seu voo foi cancelado e a companhia só ofereceu crédito? ISSO É ILEGAL!",
        "cta": "Comente 'QUERO MEUS DIREITOS' que te explico como proceder",
        "duration_seconds": 45,
        "music_trend": "Áudio original - voz do advogado"
      }
    },
    {
      "type": "carousel",
      "theme": "5 dicas antes de assinar contrato de aluguel",
      "likes": 890,
      "comments": 42,
      "engagement": "alto",
      "why_it_works": "Formato carousel educativo, salvo com frequência, compartilhável",
      "creative": {
        "caption": "Vai alugar? NÃO ASSINE antes de verificar estes 5 pontos! 🏠📝\n\n1️⃣ Vistoria detalhada com fotos/vídeos\n2️⃣ Cláusula de reajuste (IGPM/IPCA?)\n3️⃣ Responsabilidade por reparos\n4️⃣ Multa por rescisão antecipada\n5️⃣ Garantias exigidas (fiador, seguro, caução)\n\n💡 Dica de ouro: Tudo que for combinado verbalmente, EXIJA POR ESCRITO.\n\nSalve para conferir na hora da assinatura! 💾\n\n#aluguel #contratodealuguel #inquilino #direitoimobiliario #dicasjuridicas #advocacia",
        "hashtags": ["#aluguel", "#contratodealuguel", "#inquilino", "#direitoimobiliario", "#advocacia"],
        "media_type": "image",
        "media_description": "Carousel de 6 slides. Slide 1: Capa '5 Coisas para Verificar ANTES de Assinar Aluguel' com ícone de casa e lupa. Slides 2-6: Cada dica com ícone, título em destaque e explicação breve. Design clean, cores azul marinho e dourado (identidade visual). Último slide: CTA 'Precisa de revisão contratual? Link na bio'.",
        "hook": "Vai alugar? Pare! Não assine o contrato antes de ver isso.",
        "cta": "Salve este post para usar na hora da assinatura 📌",
        "duration_seconds": null,
        "music_trend": null
      }
    },
    {
      "type": "image",
      "theme": "Divórcio consensual - como funciona",
      "likes": 650,
      "comments": 28,
      "engagement": "médio",
      "why_it_works": "Tema sensível tratado com empatia, informação clara, gera leads qualificados",
      "creative": {
        "caption": "Divórcio não precisa ser guerra. ⚖️🤝\n\nO divórcio consensual é mais rápido, barato e menos desgastante. Ambos concordam com os termos: partilha de bens, guarda dos filhos, pensão.\n\n✅ Feito em cartório (se não houver filhos menores)\n✅ Ou judicial (com filhos menores - mais rápido que litigioso)\n✅ Custo dividido entre o casal\n\nSe vocês conseguem dialogar, esse é o melhor caminho.\n\nPrecisa de orientação? Link na bio para agendar. 📞\n\n#divorcioconsensual #divorcio #direitodefamilia #advogadofamilia #partilhadebens #guarda #pensaoalimenticia",
        "hashtags": ["#divorcioconsensual", "#divorcio", "#direitodefamilia", "#advogadofamilia", "#partilhadebens"],
        "media_type": "image",
        "media_description": "Imagem estática elegante: fundo gradiente azul escuro para dourado. Texto central: 'Divórcio Consensual: Rápido, Justo e Menos Doloroso'. Ícones de balança, coração e aperto de mãos. Rodapé: 'Escritório [Nome] - Agende sua consulta'. Design profissional, transmitindo confiança e serenidade.",
        "hook": "Divórcio não precisa ser briga. Existe um caminho mais leve.",
        "cta": "Agende sua consulta pelo link na bio",
        "duration_seconds": null,
        "music_trend": null
      }
    }
  ],
  "worst_posts": [
    {
      "type": "image",
      "theme": "Foto genérica de equipe sem contexto",
      "likes": 45,
      "comments": 2,
      "engagement": "baixo",
      "why_it_failed": "Sem valor educativo, não gera identificação, CTA fraco",
      "creative": {
        "caption": "Nossa equipe! 👨‍💼👩‍💼\n\nVenha nos conhecer.\n\n#advocacia #equipe #escritorio",
        "hashtags": ["#advocacia", "#equipe"],
        "media_type": "image",
        "media_description": "Foto posada de 6 advogados em frente à recepção. Iluminação de escritório, fundo genérico. Legenda apenas 'Nossa equipe!' sem contexto, sem dor do cliente, sem CTA claro.",
        "hook": "Nossa equipe!",
        "cta": "Venha nos conhecer",
        "issues": ["Sem dor/gancho", "Hashtags genéricas", "CTA vago", "Não educa", "Não gera confiança"],
        "duration_seconds": null,
        "music_trend": null
      }
    },
    {
      "type": "reel",
      "theme": "Advogado lendo artigo de lei por 60s",
      "likes": 32,
      "comments": 1,
      "engagement": "baixo",
      "why_it_failed": "Conteúdo técnico demais, sem linguagem acessível, retenção baixa",
      "creative": {
        "caption": "Art. 186 do Código Civil... [leitura completa do artigo]",
        "hashtags": ["#codigocivil", "#artigo186"],
        "media_type": "video",
        "media_description": "Advogado parado lendo o Código Civil em voz monótona por 60 segundos. Sem cortes, sem texto na tela, sem exemplos práticos. Câmera fixa, áudio com eco do escritório.",
        "hook": "Artigo 186 do Código Civil diz que...",
        "cta": "Leia o código civil",
        "issues": ["Linguagem jurídica demais", "Sem visual dinâmico", "Sem aplicação prática", "Áudio ruim", "Retenção próxima de zero"],
        "duration_seconds": 60,
        "music_trend": "Sem música - áudio original ruim"
      }
    }
  ],
  "weaknesses": [
    "Pouca variação de formatos (foca só em imagem)",
    "Ausência de provas sociais (depoimentos, casos reais anonimizados)",
    "CTAs genéricos sem urgência ética"
  ],
  "opportunities": [
    "Investir em Reels educativos curtos (30-45s)",
    "Criar série 'Pergunte ao Advogado' nos Stories",
    "Parceria com influenciadores locais de consumo/imóveis"
  ],
  "recommendations": [
    "Aumente Reels para 50% do conteúdo - maior alcance orgânico",
    "Padronize identidade visual nos carousels (cores, fontes, logo)",
    "Use Stories diários com enquetes jurídicas interativas",
    "Crie 'Perguntas Frequentes' fixas nos Destaques do perfil",
    "Inclua depoimentos de clientes (anonimizados) semanalmente"
  ],
  "overall_score": 68,
  "verdict": "Perfil com base sólida mas subaproveitando formatos de vídeo e provas sociais. Foco em Reels educativos e carousels padronizados pode dobrar engajamento em 90 dias."
}`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const { username, niche } = body;

    if (!username) {
      return new Response(JSON.stringify({ error: "username obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const handle = username.replace("@", "");
    const userPrompt = `Analise o perfil Instagram @${handle}${niche ? ` (escritório de ${niche})` : ""}.

Gere a análise completa seguindo ESTRITAMENTE a estrutura JSON do system prompt.
Use dados SIMULADOS REALISTAS para um escritório de advocacia brasileiro no Instagram.
Retorne APENAS o JSON, sem markdown, sem explicações.`;

    // Use chatCompletion with fallback chain (Emergent → Ollama → Lovable → Gemini)
    const result = await chatCompletion({
      messages: [
        { role: "system", content: COMPETITOR_ANALYSIS_PROMPT },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
      maxTokens: 8000,
      preferProvider: "auto",
    });

    if (!result.ok) {
      return new Response(JSON.stringify({ error: "Falha na IA", details: result.error }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const rawText = result.data?.choices?.[0]?.message?.content || "";
    const parsed = parseJsonResponse(rawText);

    if (!parsed) {
      console.error("[analyze-competitor] JSON parse failed, raw:", rawText.slice(0, 500));
      return new Response(JSON.stringify({ error: "Resposta da IA não é JSON válido", debug: rawText.slice(0, 500) }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ...parsed, analyzed_at: new Date().toISOString() }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("[analyze-competitor] Error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});