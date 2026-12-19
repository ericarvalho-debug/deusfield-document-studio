import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { chatCompletion } from "../_shared/llm.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const SYSTEM_PROMPT = `Você é um analista sênior de marketing digital especializado em escritórios de advocacia no Instagram brasileiro.

TAREFA: Produzir uma análise estratégica COMPLETA em JSON VÁLIDO para o perfil solicitado.

REGRAS ABSOLUTAS - VIOLAÇÃO = FALHA:
1. RETORNE APENAS JSON VÁLIDO. Sem markdown, sem cercas de código, sem comentários, sem texto antes ou depois.
2. NUNCA SE RECUSE A RESPONDER. NUNCA diga "não tenho acesso a dados do Instagram", "não posso acessar", "não tenho dados reais", "como modelo de linguagem", etc. VOCÊ DEVE GERAR A ANÁLISE.
3. GERE DADOS SIMULADOS REALISTAS para escritório de advocacia brasileiro: seguidores 5.000-100.000, engajamento 1-5%, posts/semana 3-7.
4. **SE POSTS REAIS FOREM FORNECIDOS (no bloco DADOS REAIS DE POSTS): USE ESSES POSTS REAIS para criar os top_posts e worst_posts.** Os objetos "creative" DEVEM conter a caption REAL, hashtags REAIS extraídas da legenda, media_description baseada no media_type e media_url reais. NÃO invente posts diferentes dos fornecidos.
5. Se NENHUM post real for fornecido, CRIE posts simulados realistas condizentes com o nicho.
6. engagement_rate como string com % (ex: "3.2%"). media_type: "video" para reels, "image" para posts/carrosséis.
7. OBRIGATÓRIO: 3 top_posts e 2 worst_posts com objetos "creative" COMPLETOS (caption, hashtags, media_description, hook, cta, duration_seconds, music_trend). Para worst_posts, inclua array "issues".

ESTRUTURA EXATA DO JSON:
{
  "profile": { "username": "@handle", "name": "Nome do Escritório", "followers": 15000, "following": 500, "posts_count": 320, "bio": "Bio realista do escritório", "category": "Lawyer/Law Firm", "is_business": true },
  "engagement": { "avg_likes": 450, "avg_comments": 35, "avg_shares": 25, "avg_saves": 80, "engagement_rate": "3.2%", "reach_avg": 8000, "impressions_avg": 12000 },
  "content_strategy": { "posts_per_week": 5, "best_days": ["terça", "quinta", "sábado"], "best_times": ["09:00", "14:00", "18:00"], "formats": { "reels": 40, "carousels": 35, "images": 20, "stories": 5 }, "content_themes": ["Direitos do consumidor", "Dicas jurídicas", "Casos de sucesso"], "hashtag_strategy": "Mistura de hashtags de nicho (#direitoconsumidor) e localização (#sp)", "caption_style": "Educativo com CTA para agendamento" },
  "top_posts": [
    { "type": "reel", "theme": "Direito do consumidor - reembolso voo cancelado", "likes": 1200, "comments": 85, "engagement": "alto", "why_it_works": "Tema de alta demanda, linguagem simples, hook visual nos 3s", "creative": { "caption": "Seu voo foi cancelado? A companhia TEM que reembolsar! 📋✈️\\n\\nMuita gente não sabe, mas a ANAC garante reembolso integral em até 7 dias. Se a empresa oferecer apenas crédito, VOCÊ PODE RECUSAR.\\n\\nSalve este post e compartilhe com quem precisa saber disso! 👇\\n\\n#direitoconsumidor #voocancelado #reembolso #anac #direitobrasileiro #advocacia #dicasjuridicas", "hashtags": ["#direitoconsumidor", "#voocancelado", "#reembolso", "#anac", "#advocacia"], "media_type": "video", "media_description": "Advogado em escritório moderno, falando diretamente para a câmera. Texto na tela: 'Voo cancelado? Seus direitos'. Corte para tela com tópicos: 'Reembolso 7 dias', 'Não aceite só crédito', 'Procure um advogado'. Música de fundo suave, transições limpas.", "hook": "Seu voo foi cancelado e a companhia só ofereceu crédito? ISSO É ILEGAL!", "cta": "Comente 'QUERO MEUS DIREITOS' que te explico como proceder", "duration_seconds": 45, "music_trend": "Áudio original - voz do advogado" } },
    { "type": "carousel", "theme": "5 dicas antes de assinar contrato de aluguel", "likes": 890, "comments": 42, "engagement": "alto", "why_it_works": "Formato carousel educativo, salvo com frequência, compartilhável", "creative": { "caption": "Vai alugar? NÃO ASSINE antes de verificar estes 5 pontos! 🏠📝\\n\\n1️⃣ Vistoria detalhada com fotos/vídeos\\n2️⃣ Cláusula de reajuste (IGPM/IPCA?)\\n3️⃣ Responsabilidade por reparos\\n4️⃣ Multa por rescisão antecipada\\n5️⃣ Garantias exigidas (fiador, seguro, caução)\\n\\n💡 Dica de ouro: Tudo que for combinado verbalmente, EXIJA POR ESCRITO.\\n\\nSalve para conferir na hora da assinatura! 💾\\n\\n#aluguel #contratodealuguel #inquilino #direitoimobiliario #dicasjuridicas #advocacia", "hashtags": ["#aluguel", "#contratodealuguel", "#inquilino", "#direitoimobiliario", "#advocacia"], "media_type": "image", "media_description": "Carousel de 6 slides. Slide 1: Capa '5 Coisas para Verificar ANTES de Assinar Aluguel' com ícone de casa e lupa. Slides 2-6: Cada dica com ícone, título em destaque e explicação breve. Design clean, cores azul marinho e dourado (identidade visual). Último slide: CTA 'Precisa de revisão contratual? Link na bio'.", "hook": "Vai alugar? Pare! Não assine o contrato antes de ver isso.", "cta": "Salve este post para usar na hora da assinatura 📌", "duration_seconds": null, "music_trend": null } },
    { "type": "image", "theme": "Divórcio consensual - como funciona", "likes": 650, "comments": 28, "engagement": "médio", "why_it_works": "Tema sensível tratado com empatia, informação clara, gera leads qualificados", "creative": { "caption": "Divórcio não precisa ser guerra. ⚖️🤝\\n\\nO divórcio consensual é mais rápido, barato e menos desgastante. Ambos concordam com os termos: partilha de bens, guarda dos filhos, pensão.\\n\\n✅ Feito em cartório (se não houver filhos menores)\\n✅ Ou judicial (com filhos menores - mais rápido que litigioso)\\n✅ Custo dividido entre o casal\\n\\nSe vocês conseguem dialogar, esse é o melhor caminho.\\n\\nPrecisa de orientação? Link na bio para agendar. 📞\\n\\n#divorcioconsensual #divorcio #direitodefamilia #advogadofamilia #partilhadebens #guarda #pensaoalimenticia", "hashtags": ["#divorcioconsensual", "#divorcio", "#direitodefamilia", "#advogadofamilia", "#partilhadebens"], "media_type": "image", "media_description": "Imagem estática elegante: fundo gradiente azul escuro para dourado. Texto central: 'Divórcio Consensual: Rápido, Justo e Menos Doloroso'. Ícones de balança, coração e aperto de mãos. Rodapé: 'Escritório [Nome] - Agende sua consulta'. Design profissional, transmitindo confiança e serenidade.", "hook": "Divórcio não precisa ser briga. Existe um caminho mais leve.", "cta": "Agende sua consulta pelo link na bio", "duration_seconds": null, "music_trend": null } }
  ],
  "worst_posts": [
    { "type": "image", "theme": "Foto genérica de equipe sem contexto", "likes": 45, "comments": 2, "engagement": "baixo", "why_it_failed": "Sem valor educativo, não gera identificação, CTA fraco", "creative": { "caption": "Nossa equipe! 👨‍💼👩‍💼\\n\\nVenha nos conhecer.\\n\\n#advocacia #equipe #escritorio", "hashtags": ["#advocacia", "#equipe"], "media_type": "image", "media_description": "Foto posada de 6 advogados em frente à recepção. Iluminação de escritório, fundo genérico. Legenda apenas 'Nossa equipe!' sem contexto, sem dor do cliente, sem CTA claro.", "hook": "Nossa equipe!", "cta": "Venha nos conhecer", "issues": ["Sem dor/gancho", "Hashtags genéricas", "CTA vago", "Não educa", "Não gera confiança"], "duration_seconds": null, "music_trend": null } },
    { "type": "reel", "theme": "Advogado lendo artigo de lei por 60s", "likes": 32, "comments": 1, "engagement": "baixo", "why_it_failed": "Conteúdo técnico demais, sem linguagem acessível, retenção baixa", "creative": { "caption": "Art. 186 do Código Civil... [leitura completa do artigo]", "hashtags": ["#codigocivil", "#artigo186"], "media_type": "video", "media_description": "Advogado parado lendo o Código Civil em voz monótona por 60 segundos. Sem cortes, sem texto na tela, sem exemplos práticos. Câmera fixa, áudio com eco do escritório.", "hook": "Artigo 186 do Código Civil diz que...", "cta": "Leia o código civil", "issues": ["Linguagem jurídica demais", "Sem visual dinâmico", "Sem aplicação prática", "Áudio ruim", "Retenção próxima de zero"], "duration_seconds": 60, "music_trend": "Sem música - áudio original ruim" } }
  ],
  "weaknesses": ["Pouca variação de formatos (foca só em imagem)", "Ausência de provas sociais (depoimentos, casos reais anonimizados)", "CTAs genéricos sem urgência ética"],
  "opportunities": ["Investir em Reels educativos curtos (30-45s)", "Criar série 'Pergunte ao Advogado' nos Stories", "Parceria com influenciadores locais de consumo/imóveis"],
  "recommendations": ["Aumente Reels para 50% do conteúdo - maior alcance orgânico", "Padronize identidade visual nos carousels (cores, fontes, logo)", "Use Stories diários com enquetes jurídicas interativas", "Crie 'Perguntas Frequentes' fixas nos Destaques do perfil", "Inclua depoimentos de clientes (anonimizados) semanalmente"],
  "overall_score": 68,
  "verdict": "Perfil com base sólida mas subaproveitando formatos de vídeo e provas sociais. Foco em Reels educativos e carousels padronizados pode dobrar engajamento em 90 dias."
}`;

function extractJSON(text: string): any | null {
  if (!text) return null;
  const cleaned = text.replace(/```(?:json)?/gi, "");
  let start = -1;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
    } else {
      if (ch === '"') inString = true;
      else if (ch === "{") {
        if (depth === 0 && start === -1) start = i;
        depth++;
      } else if (ch === "}") {
        if (depth > 0) depth--;
        if (depth === 0 && start !== -1) {
          const candidate = cleaned.slice(start, i + 1);
          try {
            return JSON.parse(candidate);
          } catch {}
          start = -1;
        }
      }
    }
  }
  const m = cleaned.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {}
  }
  return null;
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "No authorization header" }, 401);
    }

    const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { Authorization: authHeader, apikey: SUPABASE_SERVICE_ROLE_KEY },
    });
    const user = await userRes.json().catch(() => null);
    if (!user?.id) {
      return jsonResponse({ error: "Sessão inválida. Faça login novamente." }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const handle = String(body.handle || "").replace(/^@/, "").trim();
    if (!handle) {
      return jsonResponse({ error: "handle obrigatório" }, 400);
    }

    const name = String(body.name || handle);
    const niche = String(body.niche || "").trim();
    const posts = Array.isArray(body.posts) ? body.posts.slice(0, 25) : [];

    const postsBlock = posts.length
      ? posts
          .map((p: any, i: number) => {
            const parts = [
              `Post ${i + 1}:`,
              `tipo=${p.type || "desconhecido"}`,
              p.timestamp ? `data=${p.timestamp}` : "",
              Number.isFinite(p.likes) ? `likes=${p.likes}` : "",
              Number.isFinite(p.comments) ? `comentarios=${p.comments}` : "",
              p.caption
                ? `legenda="${String(p.caption).replace(/\s+/g, " ").slice(0, 220)}"`
                : "",
            ];
            return parts.filter(Boolean).join(" | ");
          })
          .join("\n")
      : "Nenhum dado real de posts foi fornecido. GERE dados simulados realistas para escritório de advocacia brasileiro no Instagram.";

    const systemPrompt = SYSTEM_PROMPT.replace("@${handle}", `@${handle}`).replace("${niche ? ` (nicho: ${niche})` : \"\"}", niche ? ` (nicho: ${niche})` : "");

    const userPrompt = `Perfil: @${handle}
Nome: ${name}${niche ? `\nNicho: ${niche}` : ""}

DADOS REAIS DE POSTS (quando disponíveis):
${postsBlock}

INSTRUÇÃO CRÍTICA: Se não há dados reais, CRIE posts simulados realistas. NÃO RECUSE. Retorne APENAS o JSON completo.`;

    let parsed: any = null;
    let lastText = "";

    for (let attempt = 0; attempt < 3 && !parsed; attempt++) {
      const messages: Array<{ role: string; content: string }> = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ];
      if (attempt > 0) {
        messages.push({
          role: "user",
          content:
            "ERRO: Resposta anterior inválida. Responda AGORA apenas com o objeto JSON completo começando com { e terminando com }. NENHUM texto fora do JSON. NÃO RECUSE - gere dados simulados realistas.",
        });
      }

      const result = await chatCompletion({
        messages,
        temperature: attempt === 0 ? 0.4 : 0.1,
        maxTokens: 8000,
        timeoutMs: 180000,
      });

      if (!result.ok) {
        lastText = String(result.error || "LLM indisponível");
        console.warn(`[competitor-analysis] tentativa ${attempt + 1} falhou:`, lastText.slice(0, 200));
        continue;
      }

      lastText = result.data?.choices?.[0]?.message?.content || "";
      parsed = extractJSON(lastText);
    }

    if (!parsed) {
      return jsonResponse(
        {
          error: "A IA não retornou JSON válido após 3 tentativas. Tente novamente.",
          details: lastText.slice(0, 300),
        },
        502,
      );
    }

    return jsonResponse({ ok: true, analysis: parsed });
  } catch (e) {
    return jsonResponse({ error: String((e as Error)?.message || e) }, 500);
  }
});
