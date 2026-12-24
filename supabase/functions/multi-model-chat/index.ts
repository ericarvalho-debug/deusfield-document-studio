import { convertGeminiStream } from "./stream.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3.25.76";
import { cloudText } from "../_shared/cloud-text.ts";
import { SECRETARY_MODEL } from "../_shared/secretary-policy.ts";
import { convertMessagesForProvider, convertMessagesForGemini } from "../_shared/judge_transport.ts";
// Multi-model chat: Provedores diretos (cloud, grátis) → OpenRouter → Claude FCC.
// Emergent removido como primário (requer $5+ lifetime spend para API externa).
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const EMERGENT_BASE = "https://integrations.emergentagent.com/llm/chat/completions";

const ZEN_BASE = "https://opencode.ai/zen/v1/chat/completions";
const ZEN_KEY = Deno.env.get("ZEN_API_KEY") || "";

const OPENROUTER_BASE = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
// Modelos gratuitos OpenRouter (ordem de preferência)
const OPENROUTER_FREE_MODELS = [
  "openrouter/free",
  "nousresearch/hermes-4-70b",
  "meta-llama/llama-3.1-405b-instruct:free",
  "google/gemma-2-9b-it:free",
  "mistralai/mistral-7b-instruct:free",
];

// FCC (proxy local) só é usado se FCC_BASE_URL for um endereço público fixo; ngrok/localhost são ignorados.
const FCC_RAW_URL = Deno.env.get("FCC_BASE_URL") || "";
const FCC_BASE_URL = /ngrok|localhost|127\.0\.0\.1/i.test(FCC_RAW_URL) ? "" : FCC_RAW_URL;
const FCC_AUTH_TOKEN = Deno.env.get("FCC_AUTH_TOKEN") || "freecc";
const FCC_MODEL = Deno.env.get("FCC_MODEL") || "claude-3-5-sonnet-20241022";

// NVIDIA NIM API direto (sem ngrok) - Nemotron grátis
const NVIDIA_NIM_API_KEY = Deno.env.get("NVIDIA_NIM_API_KEY") || "";
const NVIDIA_NIM_BASE = "https://integrate.api.nvidia.com/v1";
const NEMOTRON_MODEL = "nvidia/nemotron-3-super-120b-a12b";

// Groq API direto - modelos gratuitos rápidos
const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") || "";
const GROQ_BASE = "https://api.groq.com/openai/v1";
const GROQ_FREE_MODELS = [
  Deno.env.get("GROQ_MODEL") || "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
];

// Google Gemini API direto
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") || "";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const GEMINI_FREE_MODELS = [
  Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite",
];

// Meta AI API direto
const META_API_KEY = Deno.env.get("META_API_KEY") || "";
const META_BASE = "https://api.meta.ai/v1";
const META_MODEL = "meta-llama-3.1-405b-instruct";

// Maps frontend model IDs to Emergent candidate model names (tries each in order)
const MODEL_CANDIDATES: Record<string, string[]> = {
  "big-pickle": ["big-pickle", "deepseek-v4-flash-free", "nemotron-3-ultra-free"],
  "openai/gpt-5.5": ["gpt-5.5", "gpt-5.4", "gpt-4o", "gpt-4o-mini"],
  "openai/gpt-5-mini": ["gpt-5-mini", "gpt-5-nano", "gpt-4o-mini", "gpt-4o"],
  "google/gemini-2.5-pro": ["gemini-2.5-pro", "gemini-2.5-flash", "gpt-4o-mini"],
  "google/gemini-2.5-flash": ["gemini-2.5-flash", "gemini-2.5-pro", "gpt-4o-mini"],
  "anthropic/claude-sonnet-4-20250514": [
    "claude-3-5-sonnet-20241022",
    "claude-3-5-haiku-20241022",
    "gpt-4o-mini",
  ],
};

const FALLBACK_CANDIDATES = ["gpt-4o-mini"];

// O sinal permanece ativo enquanto o corpo da resposta é lido.
const PROVIDER_TIMEOUT_MS = 20_000;
async function fetchProvider(url: string, options: RequestInit): Promise<Response> {
  return fetch(url, { ...options, signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS) });
}

async function tryEmergent(key: string, model: string, payload: any): Promise<Response> {
  return fetchProvider(EMERGENT_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ ...payload, model }),
  });
}

async function tryZen(messages: any[], system?: string, model?: string): Promise<Response | null> {
  if (!ZEN_KEY) return null;
  const patchedSystem = system
    ? `INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio ou análise. Responda apenas com a resposta final.\n\n${system}`
    : undefined;
  const apiMessages = convertMessagesForProvider([
    ...(patchedSystem ? [{ role: "system", content: patchedSystem }] : []),
    ...messages,
  ], "openai");
  const zenModels = model ? [model, "big-pickle", "deepseek-v4-flash-free"] : ["big-pickle", "deepseek-v4-flash-free"];
  for (const candidate of zenModels) {
    try {
      const resp = await fetchProvider(ZEN_BASE, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ZEN_KEY}`,
        },
        body: JSON.stringify({ model: candidate, messages: apiMessages, max_tokens: 8192, stream: true }),
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => "");
        console.warn(`OpenCode Zen ${candidate} falhou: ${resp.status} ${text.slice(0, 200)}`);
        continue;
      }
      const ct = resp.headers.get("content-type") || "";
      if (ct.includes("application/json")) {
        const body = await resp.json().catch(() => ({}));
        const reply = body?.choices?.[0]?.message?.content;
        if (!body?.error && typeof reply === "string" && reply.trim()) {
          return new Response(JSON.stringify(body), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        continue;
      }
      if (!resp.body) continue;
      // SSE stream válido — converte para formato OpenAI SSE
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let hasContent = false;
      const sseChunks: string[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const t = line.trim();
          if (!t.startsWith("data:")) continue;
          const data = t.slice(5).trim();
          if (data === "[DONE]") {
            sseChunks.push("data: [DONE]\n\n");
            continue;
          }
          try {
            const json = JSON.parse(data);
            if (json?.error) {
              console.warn(`Zen stream error: ${json.error}`);
              continue;
            }
            const delta = json?.choices?.[0]?.delta?.content;
            if (delta) {
              hasContent = true;
              sseChunks.push(`data: ${JSON.stringify({ choices: [{ delta: { content: delta } }] })}\n\n`);
            }
          } catch {}
        }
      }
      if (hasContent && sseChunks.length > 0) {
        console.log(`OpenCode Zen OK com ${candidate}`);
        const stream = new ReadableStream({
          start(controller) {
            for (const chunk of sseChunks) {
              controller.enqueue(new TextEncoder().encode(chunk));
            }
            controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
            controller.close();
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" },
        });
      }
      console.warn(`OpenCode Zen ${candidate} sem conteúdo válido`);
    } catch (e) {
      console.warn(`OpenCode Zen ${candidate} erro:`, (e as Error)?.message);
    }
  }
  return null;
}

async function tryOpenRouter(messages: any[], system?: string): Promise<Response | null> {
  if (!OPENROUTER_KEY) return null;
  const apiMessages = convertMessagesForProvider([
    ...(system ? [{ role: "system", content: String(system) }] : []),
    ...messages,
  ], "openai");
  for (const candidate of OPENROUTER_FREE_MODELS) {
    try {
      const resp = await fetchProvider(OPENROUTER_BASE, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENROUTER_KEY}`,
          "HTTP-Referer": "https://deusfiel.onrender.com",
          "X-Title": "Kenia Garcia Advocacia",
        },
        body: JSON.stringify({ model: candidate, messages: apiMessages, max_tokens: 8192 }),
      });
      if (resp.ok && resp.body) {
        console.log(`OpenRouter fallback OK com ${candidate}`);
        return resp;
      }
      console.warn(`OpenRouter ${candidate} falhou: ${resp.status}`);
    } catch (e) {
      console.warn(`OpenRouter ${candidate} erro:`, (e as Error)?.message);
    }
  }
  return null;
}

async function tryClaudeFCC(messages: any[], system?: string): Promise<Response> {
  // Sem FCC na nuvem: usa Nemotron direto na NVIDIA (funciona com o PC desligado).
  if (!FCC_BASE_URL) return tryNemotronDirect(messages, system);
  // Força resposta em PT-BR e instruções críticas
  const patchedSystem = system
    ? `INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.\n\n${system}`
    : "INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.";
  // Converte mensagens para formato Anthropic, suportando imagens (base64 data URLs)
  const apiMessages = convertMessagesForProvider(messages, "anthropic");
  const resp = await fetchProvider(`${FCC_BASE_URL}/v1/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": FCC_AUTH_TOKEN,
      "Authorization": `Bearer ${FCC_AUTH_TOKEN}`,
      "anthropic-version": "2023-06-01",
      "ngrok-skip-browser-warning": "true",
    },
    body: JSON.stringify({
      model: FCC_MODEL,
      max_tokens: 4096,
      stream: true,
      system: patchedSystem,
      temperature: 0.3,
      messages: apiMessages,
    }),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    return new Response(JSON.stringify({ error: `Claude FCC ${resp.status}: ${text.slice(0, 200)}` }), {
      status: resp.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  // Stream Anthropic SSE → converter para OpenAI SSE
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";
  const sseChunks: string[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const data = t.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        const json = JSON.parse(data);
        // Anthropic streaming: content_block_delta com text
        if (json.type === "content_block_delta" && json.delta?.text) {
          fullText += json.delta.text;
          sseChunks.push(`data: ${JSON.stringify({ choices: [{ delta: { content: json.delta.text } }] })}\n\n`);
        }
      } catch {}
    }
  }
  // Retorna como SSE stream
  if (sseChunks.length > 0) {
    const stream = new ReadableStream({
      start(controller) {
        for (const chunk of sseChunks) {
          controller.enqueue(new TextEncoder().encode(chunk));
        }
        controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" },
    });
  }
  // Fallback: se não conseguiu streamar, retorna texto completo
  const sseData = `data: ${JSON.stringify({ choices: [{ delta: { content: fullText || "Resposta vazia do Claude FCC" } }] })}\n\ndata: [DONE]\n\n`;
  return new Response(sseData, {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" },
  });
}

// NVIDIA NIM API direto — streaming nativo, sem ngrok
async function tryNemotronDirect(messages: any[], system?: string): Promise<Response> {
  if (!NVIDIA_NIM_API_KEY) {
    return new Response(JSON.stringify({ error: "NVIDIA_NIM_API_KEY não configurada. Adicione como secret no Supabase." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  // Força resposta em PT-BR e instruções críticas para modelos gratuitos
  const patchedSystem = system
    ? `INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.\n\n${system}`
    : "INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.";
  const apiMessages = convertMessagesForProvider([
    ...(patchedSystem ? [{ role: "system", content: String(patchedSystem) }] : []),
    ...messages,
  ], "openai");
  const resp = await fetchProvider(`${NVIDIA_NIM_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${NVIDIA_NIM_API_KEY}`,
    },
    body: JSON.stringify({
      model: NEMOTRON_MODEL,
      messages: apiMessages,
      max_tokens: 4096,
      stream: true,
      temperature: 0.3,
    }),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    return new Response(JSON.stringify({ error: `Nemotron NIM ${resp.status}: ${text.slice(0, 200)}` }), {
      status: resp.status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  // NVIDIA NIM usa formato OpenAI SSE — streaming direto
  return new Response(resp.body, {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" },
  });
}

// OpenRouter direto — modelos gratuitos
async function tryOpenRouterDirect(messages: any[], system?: string, model?: string): Promise<Response | null> {
  if (!OPENROUTER_KEY) return null;
  // Força resposta em PT-BR e instruções críticas para modelos gratuitos
  const patchedSystem = system
    ? `INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.\n\n${system}`
    : "INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.";
  const apiMessages = convertMessagesForProvider([
    ...(patchedSystem ? [{ role: "system", content: String(patchedSystem) }] : []),
    ...messages,
  ], "openai");
  const requested = model?.startsWith("openrouter/") && model !== "openrouter/free"
    ? model.slice("openrouter/".length) : model;
  const modelsToTry = requested && requested !== "openrouter"
    ? [...new Set([requested, ...OPENROUTER_FREE_MODELS])] : OPENROUTER_FREE_MODELS;
  for (const candidate of modelsToTry) {
    try {
      const resp = await fetchProvider(OPENROUTER_BASE, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${OPENROUTER_KEY}`,
          "HTTP-Referer": "https://deusfiel.onrender.com",
          "X-Title": "Kenia Garcia Advocacia",
        },
        body: JSON.stringify({ model: candidate, messages: apiMessages, max_tokens: 4096, stream: true, temperature: 0.3 }),
      });
      if (resp.ok && resp.body) {
        console.log(`[multi-model-chat] OpenRouter direto OK com ${candidate}`);
        return new Response(resp.body, {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" },
        });
      }
      const text = await resp.text().catch(() => "");
      console.warn(`OpenRouter ${candidate} falhou: ${resp.status} ${text.slice(0, 200)}`);
    } catch (e) {
      console.warn(`OpenRouter ${candidate} erro:`, (e as Error)?.message);
    }
  }
  return null;
}

// Groq direto — modelos gratuitos rápidos
async function tryGroqDirect(messages: any[], system?: string, model?: string): Promise<Response | null> {
  if (!GROQ_API_KEY) return null;
  // Força resposta em PT-BR e instruções críticas para modelos gratuitos
  const patchedSystem = system
    ? `INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.\n\n${system}`
    : "INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.";
  const apiMessages = convertMessagesForProvider([
    ...(patchedSystem ? [{ role: "system", content: String(patchedSystem) }] : []),
    ...messages,
  ], "openai");
  const requested = model?.replace(/^groq\//, "");
  const retired = ["llama-3.1-70b-versatile", "mixtral-8x7b-32768", "gemma2-9b-it", "llama-3.1-8b-instant"];
  const modelsToTry = requested && requested !== "groq" && !retired.includes(requested)
    ? [...new Set([requested, ...GROQ_FREE_MODELS])] : GROQ_FREE_MODELS;
  for (const candidate of modelsToTry) {
    try {
      const resp = await fetchProvider(`${GROQ_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({ model: candidate, messages: apiMessages, max_tokens: 4096, stream: true, temperature: 0.3 }),
      });
      if (resp.ok && resp.body) {
        console.log(`[multi-model-chat] Groq direto OK com ${candidate}`);
        return new Response(resp.body, {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" },
        });
      }
      const text = await resp.text().catch(() => "");
      console.warn(`Groq ${candidate} falhou: ${resp.status} ${text.slice(0, 200)}`);
    } catch (e) {
      console.warn(`Groq ${candidate} erro:`, (e as Error)?.message);
    }
  }
  return null;
}

// Google Gemini direto
async function tryGeminiDirect(messages: any[], system?: string, model?: string): Promise<Response | null> {
  if (!GEMINI_API_KEY) return null;
  // Força resposta em PT-BR e instruções críticas para modelos gratuitos
  const patchedSystem = system
    ? `INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.\n\n${system}`
    : "INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.";
  // Converte para formato Gemini
  const geminiMessages = convertMessagesForGemini(messages);
  const systemInstruction = { parts: [{ text: String(patchedSystem) }] };
  const requested = model?.replace(/^google\//, "");
  const modelsToTry = requested && requested !== "gemini" && !requested.startsWith("gemini-1.5")
    ? [...new Set([requested, ...GEMINI_FREE_MODELS])] : GEMINI_FREE_MODELS;
  for (const candidate of modelsToTry) {
    try {
      const url = `${GEMINI_BASE}/models/${candidate}:streamGenerateContent?alt=sse`;
      const resp = await fetchProvider(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
        body: JSON.stringify({
          contents: geminiMessages,
          system_instruction: systemInstruction,
          generationConfig: { maxOutputTokens: 4096 },
        }),
      });
      if (resp.ok && resp.body) {
        console.log(`[multi-model-chat] Gemini direto OK com ${candidate}`);
        // Converter compartilhado suporta eventos fragmentados e a última linha sem \n.
        return new Response(convertGeminiStream(resp.body), {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
        });
      }
      const text = await resp.text().catch(() => "");
      console.warn(`Gemini ${candidate} falhou: ${resp.status} ${text.slice(0, 200)}`);
    } catch (e) {
      console.warn(`Gemini ${candidate} erro:`, (e as Error)?.message);
    }
  }
  return null;
}

// Meta AI direto
async function tryMetaDirect(messages: any[], system?: string): Promise<Response | null> {
  if (!META_API_KEY) return null;
  // Força resposta em PT-BR e instruções críticas para modelos gratuitos
  const patchedSystem = system
    ? `INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.\n\n${system}`
    : "INSTRUÇÃO CRÍTICA: Responda SEMPRE em português brasileiro. NUNCA responda em inglês. NÃO inclua raciocínio interno ou análise. Seja direto, claro e conciso.";
  const apiMessages = convertMessagesForProvider([
    ...(patchedSystem ? [{ role: "system", content: String(patchedSystem) }] : []),
    ...messages,
  ], "openai");
  try {
    const resp = await fetchProvider(`${META_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${META_API_KEY}`,
      },
      body: JSON.stringify({ model: META_MODEL, messages: apiMessages, max_tokens: 4096, stream: true, temperature: 0.3 }),
    });
    if (resp.ok && resp.body) {
      console.log(`[multi-model-chat] Meta AI direto OK`);
      return new Response(resp.body, {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" },
      });
    }
    const text = await resp.text().catch(() => "");
    console.warn(`Meta AI falhou: ${resp.status} ${text.slice(0, 200)}`);
  } catch (e) {
    console.warn(`Meta AI erro:`, (e as Error)?.message);
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { messages, model, system, cloudOnly = false } = await req.json();
    if (model === SECRETARY_MODEL) {
      const authorization = req.headers.get("Authorization") || "";
      const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
      const { data, error } = await client.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
      if (error || !data.user) return new Response(JSON.stringify({ error: "Entre no painel para usar o modelo da nuvem." }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const parsed = z.object({ messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(16000) })).min(1).max(30), system: z.string().max(20000).optional() }).safeParse({ messages, system });
      if (!parsed.success) return new Response(JSON.stringify({ error: "Mensagens inválidas." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const validatedMessages = parsed.data.messages.map(message => ({ role: message.role!, content: message.content! }));
      const reply = await cloudText(validatedMessages, parsed.data.system || "Responda em português brasileiro. Analise o histórico, confira seu raciocínio e forneça uma resposta clara. Não invente fatos ou fontes.");
      return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: reply } }], model: SECRETARY_MODEL }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (typeof model !== "string" || !model.trim()) {
      return new Response(JSON.stringify({ error: "model obrigatório" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!Array.isArray(messages) || !messages.length) {
      return new Response(JSON.stringify({ error: "messages obrigatório" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ===== ROTAS DIRETAS — Provedores cloud gratuitos (sem Emergent) =====

    // OpenCode Zen (big-pickle, gratuito)
    if (["big-pickle", "zen", "deepseek-v4-flash-free", "nemotron-3-ultra-free"].includes(model)) {
      console.log("Rota direta: OpenCode Zen");
      try {
        const zenResp = await tryZen(messages, system, model === "zen" ? "big-pickle" : model);
        if (zenResp) return zenResp;
      } catch (e) { console.warn("Zen erro:", (e as Error)?.message); }
    }

    // Nemotron via NVIDIA NIM direto (sem ngrok)
    if (model === "nemotron" || model === "nvidia/nemotron-3-super-120b-a12b") {
      console.log("Rota direta: Nemotron via NVIDIA NIM");
      try {
        const nemotronResp = await tryNemotronDirect(messages, system);
        if (nemotronResp.ok) return nemotronResp;
      } catch (e) { console.warn("Nemotron NIM erro:", (e as Error)?.message); }
    }

    // Groq direto — modelos gratuitos rápidos
    if (model === "groq" || model.startsWith("groq/") || model.startsWith("llama-") || model.startsWith("mixtral-") || GROQ_FREE_MODELS.includes(model)) {
      console.log("Rota direta: Groq");
      try {
        const groqResp = await tryGroqDirect(messages, system, model);
        if (groqResp) return groqResp;
      } catch (e) { console.warn("Groq erro:", (e as Error)?.message); }
    }

    // Google Gemini direto
    if (model === "gemini" || model.startsWith("google/gemini") || model.startsWith("gemini-") || GEMINI_FREE_MODELS.includes(model)) {
      console.log("Rota direta: Google Gemini");
      try {
        const geminiResp = await tryGeminiDirect(messages, system, model);
        if (geminiResp) return geminiResp;
      } catch (e) { console.warn("Gemini erro:", (e as Error)?.message); }
    }

    // Meta AI direto
    if (model === "meta" || model === "meta-llama-3.1-405b-instruct") {
      console.log("Rota direta: Meta AI");
      try {
        const metaResp = await tryMetaDirect(messages, system);
        if (metaResp) return metaResp;
      } catch (e) { console.warn("Meta AI erro:", (e as Error)?.message); }
    }

    // OpenRouter direto — modelos gratuitos
    if (model === "openrouter" || model.startsWith("openrouter/") || OPENROUTER_FREE_MODELS.some(m => model.includes(m.split("/")[1]))) {
      console.log("Rota direta: OpenRouter");
      try {
        const orResp = await tryOpenRouterDirect(messages, system, model);
        if (orResp) return orResp;
      } catch (e) { console.warn("OpenRouter direto erro:", (e as Error)?.message); }
    }

    // Claude FCC via ngrok
    if (model === "claude-fcc" && !cloudOnly) {
      console.log("Rota direta: Claude FCC");
      try {
        const claudeResp = await tryClaudeFCC(messages, system);
        if (claudeResp.ok) return claudeResp;
      } catch (e) { console.warn("Claude FCC erro:", (e as Error)?.message); }
    }

    // ===== FALLBACKS — Tentar provedores diretos disponíveis antes do Emergent =====
    const tryDirectFallbacks = async () => {
      // Uma falha de rede em um provedor nunca interrompe os demais.
      const attempts: Array<() => Promise<Response | null>> = [];
      if (OPENROUTER_KEY) attempts.push(() => tryOpenRouterDirect(messages, system));
      if (GROQ_API_KEY) attempts.push(() => tryGroqDirect(messages, system));
      if (GEMINI_API_KEY) attempts.push(() => tryGeminiDirect(messages, system));
      if (ZEN_KEY) attempts.push(() => tryZen(messages, system));
      if (META_API_KEY) attempts.push(() => tryMetaDirect(messages, system));
      if (NVIDIA_NIM_API_KEY) attempts.push(() => tryNemotronDirect(messages, system));
      if (FCC_BASE_URL && !cloudOnly) attempts.push(() => tryClaudeFCC(messages, system));
      for (const attempt of attempts) {
        try {
          const response = await attempt();
          if (response?.ok && response.body) return response;
        } catch {
          console.warn("[multi-model-chat] Provedor indisponível; tentando alternativa.");
        }
      }
      return null;
    };

    const directFallback = await tryDirectFallbacks();
    if (directFallback) return directFallback;

    // ===== EMERGENT — Último recurso (só se tiver créditos válidos para API externa) =====
    const emergentKey = Deno.env.get("EMERGENT_API_KEY") || Deno.env.get("EMERGENT_LLM_KEY") || "";
    if (emergentKey) {
      const candidates = MODEL_CANDIDATES[model] || [...(model ? [model] : []), ...FALLBACK_CANDIDATES];
      for (const candidate of candidates) {
        const emergentPayload = {
          stream: true,
          messages: convertMessagesForProvider([
            ...(system ? [{ role: "system", content: String(system) }] : []),
            ...messages,
          ], "openai"),
        };
        let upstream: Response;
        try {
          upstream = await tryEmergent(emergentKey, candidate, emergentPayload);
        } catch {
          continue;
        }
        if (upstream.ok && upstream.body) {
          console.log(`[multi-model-chat] Emergent OK com ${candidate}`);
          return new Response(upstream.body, {
            status: 200,
            headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" },
          });
        }
        const text = await upstream.text().catch(() => "");
        if (upstream.status === 403 && text.includes("UK_EXTERNAL_ACCESS_NOT_ELIGIBLE")) {
          console.warn("Emergent bloqueado: Universal Key precisa $5+ lifetime spend. Pulando...");
          break; // Não adianta tentar outros modelos
        }
        if (upstream.status === 400 || upstream.status === 404) continue;
      }
    }

    // Todos falharam
    return new Response(JSON.stringify({ error: "Todos os provedores falharam. Configure pelo menos uma chave: OPENROUTER_API_KEY, GROQ_API_KEY, GEMINI_API_KEY, NVIDIA_NIM_API_KEY, META_API_KEY ou FCC." }), {
      status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String((e as Error)?.message || e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
