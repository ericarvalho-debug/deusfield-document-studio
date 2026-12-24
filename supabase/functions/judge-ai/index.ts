import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { chatCompletion } from "../_shared/llm.ts";
import { getEvolvedPrompt } from "../_shared/prompts.ts";
import { JUDGE_BASE_PROMPT, AREA_PROMPTS } from "../_shared/judge_prompt.ts";
import { requestJudgeChat, type JudgeMessage } from "../_shared/judge_transport.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const messages: JudgeMessage[] = Array.isArray(body.messages) ? body.messages : [];
    const model: string = typeof body.model === "string" && body.model.trim() ? body.model : "claude-fcc";
    const area: string = body.area || "";

    if (!messages.length && !body.case) {
      return new Response(
        JSON.stringify({ error: "messages ou case obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Build system prompt
    let systemPrompt = JUDGE_BASE_PROMPT;
    if (area && AREA_PROMPTS[area]) {
      systemPrompt += AREA_PROMPTS[area];
    }

    // Buscar configuração do agente na tabela ai_agents
    let agentConfig: any = null;
    if (area) {
      try {
        const sbAgent = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
        const { data: agent } = await sbAgent
          .from("ai_agents")
          .select("*")
          .ilike("area", area)
          .eq("active", true)
          .limit(1)
          .single();
        if (agent) {
          agentConfig = agent;
          if (agent.instructions) {
            systemPrompt += `\n\nINSTRUÇÕES ESPECÍFICAS DO AGENTE (${agent.name}):\n${agent.instructions}`;
          }
          if (agent.goal) {
            systemPrompt += `\n\nObjetivo do agente: ${agent.goal}`;
          }
        }
      } catch (e) {
        console.warn("[judge-ai] Falha ao buscar agente:", e);
      }
    }

    try {
      const evolved = await getEvolvedPrompt("judge", area || "*");
      if (evolved && evolved.trim().length > 100) {
        systemPrompt = evolved;
      }
    } catch (e) {
      console.warn("[judge-ai] Falha ao buscar prompt evoluído:", e);
    }

    // Temporal context
    const now = new Date();
    const fmtDate = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "2-digit",
    }).format(now);
    const fmtTime = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
    }).format(now);

    systemPrompt += `\n\nCONTEXTO TEMPORAL: Hoje é ${fmtDate}, ${fmtTime}. Use essa referência quando necessário.`;

    // Build messages
    let finalMessages = [...messages];
    if (body.case && !messages.length) {
      finalMessages = [{
        role: "user",
        content: `Abaixo está o enunciado do caso a ser julgado. Elabore a sentença original completa, resolvendo integralmente o caso, seguindo OBRIGATORIAMENTE as seções do fluxo (Relatório, Fundamentação, Análise das Provas, Enfrentamento das Questões Jurídicas, Fundamentação Constitucional e Dispositivo). O tópico de Direito Internacional deve ser incluído apenas se houver elemento de internacionalidade; o tópico de Inteligência Artificial deve ser incluído apenas se fizer parte do caso:\n\n${body.case}`,
      }];
    }

    // Mesmo caminho de provedores, modelos e alternativas do Chat Multimodelo.
    // Mantém o prompt jurídico, a especialização, os papéis e os anexos.
    let upstream: Response | null = null;
    let upstreamError = "";
    try {
      upstream = await requestJudgeChat({
        baseUrl: SUPABASE_URL,
        authorization: req.headers.get("authorization"),
        apiKey: req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "",
        model,
        system: systemPrompt,
        messages: finalMessages,
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(150_000)]),
      });
    } catch (error) {
      upstreamError = error instanceof Error ? error.message : String(error);
    }

    if (upstream?.ok) {
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          ...corsHeaders,
          "Content-Type": upstream.headers.get("content-type") || "text/event-stream",
          "Cache-Control": "no-cache",
        },
      });
    }

    if (upstream) upstreamError = await upstream.text().catch(() => "");
    console.warn("[judge-ai] multi-model indisponível; tentando o gateway compartilhado:", upstreamError.slice(0, 300));
    const fallback = await chatCompletion({
      model,
      messages: [{ role: "system", content: systemPrompt }, ...finalMessages],
      timeoutMs: 150_000,
      maxTokens: 8192,
    });
    const fallbackText = fallback.ok
      ? fallback.data?.choices?.[0]?.message?.content
      : "";
    if (typeof fallbackText === "string" && fallbackText.trim()) {
      return new Response(JSON.stringify({
        response: fallbackText,
        provider: fallback.provider,
        model: "model" in fallback ? fallback.model : model,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const detail = fallback.ok
      ? "O provedor retornou uma resposta vazia."
      : fallback.error || upstreamError || "Nenhum provedor de IA está disponível.";
    return new Response(JSON.stringify({
      error: "O Juiz Virtual não conseguiu acessar um provedor de IA em nuvem.",
      details: detail,
    }), {
      status: fallback.ok ? 502 : fallback.status || 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
