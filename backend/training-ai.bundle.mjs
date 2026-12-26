// backend/training-deno-shim.mjs
var CLOUD_URL = "https://c--8305fe5d-55ad-4778-8558-bc886cc2cc96-prod.lovable.cloud";
var CLOUD_KEY = "sb_publishable_xpxc3ziGyIXPSiO3g345UA_pIK_owkf";
var overrides = { SUPABASE_URL: CLOUD_URL, SUPABASE_SERVICE_ROLE_KEY: CLOUD_KEY, GEMINI_FIRST: "true" };
var handler;
var Deno = {
  env: { get: (name) => overrides[name] ?? process.env[name] },
  serve: (fn) => {
    handler = fn;
  }
};
var cloud = { url: CLOUD_URL, key: CLOUD_KEY };

// supabase/functions/_shared/realism.ts
var REALISM_PROMPT = [
  "Photorealistic photograph indistinguishable from a real one, taken by a professional photographer with a latest-generation DSLR or mirrorless camera and a real lens.",
  "Natural authentic textures, physically correct lighting, reflections, transparencies and materials, soft shadows coherent with the light source, realistic depth of field, real-world imperfections, natural colors without artificial saturation.",
  "Realistic cinematic natural light, balanced exposure, discreet natural HDR.",
  "When people appear: natural skin with pores and small imperfections. Fabrics with real fibres and folds.",
  "Professional composition, correct perspective and proportions, natural sharpness without over-processing.",
  "Avoid any AI look: no plastic or waxy skin, no overly smooth surfaces, no 3D render, CGI, illustration or cartoon, no deformed faces or hands, no extra fingers, no artificial glow, no garbled text or watermark."
].join(" ");

// supabase/functions/_shared/llm.ts
var LOVABLE_KEY = Deno.env.get("LOVABLE_API_KEY");
var GEMINI_KEY = Deno.env.get("GEMINI_API_KEY");
var EMERGENT_KEY = Deno.env.get("EMERGENT_API_KEY");
var OLLAMA_RAW_URL = Deno.env.get("OLLAMA_URL")?.trim().replace(/\/+$/, "").replace(/\/api\/(generate|chat|tags)$/, "") || "";
var OLLAMA_URL = isUnsupportedOllamaHost(OLLAMA_RAW_URL) ? "" : OLLAMA_RAW_URL;
var OLLAMA_MODEL = Deno.env.get("OLLAMA_MODEL") || "qwen3:8b";
var OLLAMA_API_KEY = Deno.env.get("OLLAMA_API_KEY");
var FCC_RAW_URL = Deno.env.get("FCC_BASE_URL")?.trim().replace(/\/+$/, "") || "";
var FCC_BASE_URL = isUnsupportedOllamaHost(FCC_RAW_URL) ? "" : FCC_RAW_URL;
var FCC_AUTH_TOKEN = Deno.env.get("FCC_AUTH_TOKEN") || "freecc";
var FCC_MODEL = Deno.env.get("FCC_MODEL") || "claude-sonnet-4-5";
var META_API_KEY = Deno.env.get("META_API_KEY") || Deno.env.get("MODEL_API_KEY") || "";
var META_BASE_URL = (Deno.env.get("META_BASE_URL") || "https://api.meta.ai/v1").replace(/\/+$/, "");
var META_MODEL = Deno.env.get("META_MODEL") || "meta-llama-3.1-405b-instruct";
function isMetaAllowed(opts) {
  if (opts.preferProvider === "meta") return true;
  return !!META_API_KEY;
}
function isEmergentAllowed(opts) {
  if (opts.allowEmergent === true) return true;
  if (opts.preferProvider === "emergent") return true;
  if (Deno.env.get("EMERGENT_ENABLED") === "true") return true;
  return false;
}
var EMERGENT_EXTERNAL_ACCESS_DENIED = "UK_EXTERNAL_ACCESS_NOT_ELIGIBLE";
async function fetchWithTimeout(url, init = {}, timeoutMs = 3e5) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.max(6e4, timeoutMs));
  try {
    return await fetch(url, { ...init, signal: init.signal || controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}
async function chatLovable(opts) {
  if (!LOVABLE_KEY) return { ok: false, status: 0, error: "LOVABLE_API_KEY ausente" };
  const model = toLovableChatModel(opts.model);
  try {
    const resp = await fetchWithTimeout("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": LOVABLE_KEY },
      body: JSON.stringify({
        model,
        messages: opts.messages,
        ...opts.response_format ? { response_format: opts.response_format } : {},
        ...typeof opts.temperature === "number" ? { temperature: opts.temperature } : {},
        ...typeof opts.maxTokens === "number" ? { max_tokens: opts.maxTokens } : {}
      })
    }, opts.timeoutMs || 3e5);
    if (!resp.ok) return { ok: false, status: resp.status, error: await resp.text() };
    return { ok: true, data: await resp.json(), provider: "lovable", model };
  } catch (error) {
    return { ok: false, status: 0, error: String(error instanceof Error ? error.message : error) };
  }
}
function messageToText(content) {
  return typeof content === "string" ? content : Array.isArray(content) ? content.map((p) => p?.text || p?.content || "").filter(Boolean).join("\n") : String(content || "");
}
function attachmentParts(content) {
  if (!Array.isArray(content)) return [];
  return content.flatMap((p) => {
    const match = /^data:([^;,]+);base64,(.+)$/s.exec(p?.image_url?.url || p?.file?.file_data || "");
    return match ? [{ inline_data: { mime_type: match[1], data: match[2] } }] : [];
  });
}
var LOVABLE_CHAT_MODELS = /* @__PURE__ */ new Set([
  "google/gemini-3-flash-preview",
  "google/gemini-3.1-flash-lite",
  "google/gemini-3.5-flash",
  "google/gemini-3.1-pro-preview",
  "google/gemini-2.5-pro",
  "google/gemini-2.5-flash",
  "google/gemini-2.5-flash-lite",
  "openai/gpt-5",
  "openai/gpt-5-mini",
  "openai/gpt-5-nano",
  "openai/gpt-5.2",
  "openai/gpt-5.4",
  "openai/gpt-5.4-mini",
  "openai/gpt-5.4-nano",
  "openai/gpt-5.5"
]);
function isClaudeModel(model = "") {
  return /(^|\/)claude/i.test(model.trim());
}
function toLovableChatModel(model = "") {
  const requested = model.trim();
  if (LOVABLE_CHAT_MODELS.has(requested)) return requested;
  if (isClaudeModel(requested)) return "google/gemini-2.5-flash";
  if (/^gpt-4o(?:-mini)?$/i.test(requested)) return "openai/gpt-5-mini";
  return "google/gemini-2.5-flash";
}
function messagesToGeminiContents(messages) {
  const system = [];
  const contents = [];
  for (const m of messages) {
    const text = messageToText(m.content);
    if (m.role === "system") {
      system.push(text);
      continue;
    }
    contents.push({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text }, ...attachmentParts(m.content)]
    });
  }
  return { system: system.join("\n\n"), contents };
}
async function chatGemini(opts) {
  if (!GEMINI_KEY) return { ok: false, status: 0, error: "GEMINI_API_KEY ausente" };
  const { system, contents } = messagesToGeminiContents(opts.messages);
  const models = [Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite", "gemini-flash-latest"];
  const body = { contents };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (opts.response_format?.type === "json_object") {
    body.generationConfig = { responseMimeType: "application/json" };
  }
  if (typeof opts.temperature === "number") {
    body.generationConfig = { ...body.generationConfig || {}, temperature: opts.temperature };
  }
  if (typeof opts.maxTokens === "number") {
    body.generationConfig = { ...body.generationConfig || {}, maxOutputTokens: opts.maxTokens };
  }
  const deadline = Date.now() + Number(Deno.env.get("GEMINI_RETRY_BUDGET_MS") || 45e3);
  let failure = { ok: false, status: 0, error: "Gemini indispon\xEDvel" };
  for (let attempt = 0; ; attempt++) {
    let wait = 5e3 * 2 ** attempt;
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_KEY}`;
      try {
        const resp = await fetchWithTimeout(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        }, opts.timeoutMs || 3e5);
        if (!resp.ok) {
          const error = await resp.text();
          if (resp.status !== 404 || !failure.status) failure = { ok: false, status: resp.status, error };
          if (![404, 429, 500, 503].includes(resp.status)) return failure;
          const asked = /"retryDelay":\s*"(\d+)/.exec(error)?.[1];
          if (asked) wait = Math.max(wait, Number(asked) * 1e3);
          continue;
        }
        const data = await resp.json();
        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p?.text || "").join("") || "";
        return {
          ok: true,
          provider: "gemini",
          model,
          data: { choices: [{ message: { role: "assistant", content: text } }] }
        };
      } catch (error) {
        return { ok: false, status: 0, error: String(error instanceof Error ? error.message : error) };
      }
    }
    if (failure.status === 404 || Date.now() + wait > deadline) return failure;
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}
async function chatEmergent(opts) {
  if (!EMERGENT_KEY) return { ok: false, status: 0, error: "EMERGENT_API_KEY ausente" };
  if (!isEmergentAllowed(opts)) return { ok: false, status: 0, error: "Emergent desabilitado no painel" };
  let lastError = "";
  let lastStatus = 0;
  for (const model of emergentCandidates(opts.model)) try {
    const resp = await fetchWithTimeout("https://integrations.emergentagent.com/llm/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${EMERGENT_KEY}` },
      body: JSON.stringify({
        model,
        messages: opts.messages,
        ...opts.response_format ? { response_format: opts.response_format } : {},
        ...typeof opts.temperature === "number" ? { temperature: opts.temperature } : {},
        ...typeof opts.maxTokens === "number" ? { max_tokens: opts.maxTokens } : {}
      })
    }, opts.timeoutMs || 3e5);
    if (!resp.ok) {
      lastStatus = resp.status;
      lastError = await resp.text();
      if (resp.status === 400 || resp.status === 404) {
        console.warn(`\u26A0\uFE0F Emergent rejeitou o modelo ${model}, tentando pr\xF3ximo:`, resp.status, lastError.slice(0, 180));
        continue;
      }
      if (lastError.includes(EMERGENT_EXTERNAL_ACCESS_DENIED) || lastError.includes("UK_EXTERNAL_ACCESS_NOT_ELIGIBLE")) {
        console.warn("\u26A0\uFE0F Emergent: chave Universal Key sem acesso externo (precisa $5+ lifetime purchases). Caindo para fallback.");
        return { ok: false, status: 403, error: "Emergent external access denied - fallback to other providers", model };
      }
      return { ok: false, status: resp.status, error: lastError, model };
    }
    return { ok: true, data: await resp.json(), provider: "emergent", model };
  } catch (error) {
    lastStatus = 0;
    lastError = String(error instanceof Error ? error.message : error);
  }
  return { ok: false, status: lastStatus, error: lastError || "Nenhum modelo Emergent aceito" };
}
function emergentCandidates(model = "") {
  const requested = model.trim();
  const base = requested.replace(/^(anthropic|openai|google)\//i, "");
  const candidates = isClaudeModel(requested) ? [
    requested,
    base,
    "claude-sonnet-4-5",
    "claude-sonnet-4-5-20250929",
    "claude-haiku-4-5"
  ] : /^gpt-4o(?:-mini)?$/i.test(base) ? [base] : requested ? [requested, base, "gpt-4o-mini"] : ["gpt-4o-mini"];
  return [...new Set(candidates.filter(Boolean))];
}
async function chatGeminiFallbackForClaude(opts) {
  const fallbackOpts = {
    ...opts,
    model: "google/gemini-2.5-flash",
    timeoutMs: Math.max(opts.timeoutMs || 2e4, 2e4)
  };
  if (GEMINI_KEY) {
    const direct = await chatGemini(fallbackOpts);
    if (direct.ok) return direct;
    console.warn("\u26A0\uFE0F Claude via Emergent falhou; Gemini direto tamb\xE9m falhou:", direct.status, direct.error?.slice?.(0, 200));
  }
  if (LOVABLE_KEY) {
    const gateway = await chatLovable(fallbackOpts);
    if (gateway.ok) return gateway;
    console.warn("\u26A0\uFE0F Claude via Emergent falhou; Lovable/Gemini tamb\xE9m falhou:", gateway.status, gateway.error?.slice?.(0, 200));
  }
  return null;
}
function isUnsupportedOllamaHost(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "0.0.0.0" || host === "[::1]" || host.endsWith(".local") || /ngrok/i.test(host) || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  } catch {
    return true;
  }
}
async function chatOllama(opts) {
  if (!OLLAMA_URL) return { ok: false, status: 0, error: "OLLAMA_URL ausente" };
  if (isUnsupportedOllamaHost(OLLAMA_URL)) {
    return { ok: false, status: 0, error: "OLLAMA_URL precisa ser uma URL p\xFAblica acess\xEDvel pelo backend" };
  }
  const controller = new AbortController();
  const timeoutMs = Math.max(6e4, Math.min(3e5, opts.timeoutMs || Number(Deno.env.get("OLLAMA_CHAT_TIMEOUT_MS") || 3e5)));
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
        ...OLLAMA_API_KEY ? { Authorization: `Bearer ${OLLAMA_API_KEY}` } : {}
      },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: opts.messages.map((message) => ({ role: message.role, content: String(message.content || "") })),
        stream: false,
        ...opts.response_format?.type === "json_object" ? { format: "json" } : {},
        options: {
          temperature: typeof opts.temperature === "number" ? opts.temperature : 0.7,
          ...typeof opts.maxTokens === "number" ? { num_predict: opts.maxTokens } : {}
        }
      })
    });
    const text = await resp.text();
    if (!resp.ok) return { ok: false, status: resp.status, error: text };
    const data = JSON.parse(text || "{}");
    const content = data?.message?.content || data?.response || "";
    return {
      ok: true,
      provider: "ollama",
      data: { choices: [{ message: { role: "assistant", content } }] }
    };
  } catch (error) {
    return { ok: false, status: 0, error: String(error instanceof Error ? error.message : error) };
  } finally {
    clearTimeout(timeout);
  }
}
async function chatClaudeFCC(opts) {
  if (!FCC_BASE_URL) return { ok: false, status: 0, error: "FCC_BASE_URL ausente" };
  const systemMessages = [];
  const apiMessages = opts.messages.filter((m) => m.role !== "system").map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: messageToText(m.content)
  }));
  for (const m of opts.messages) if (m.role === "system") systemMessages.push(messageToText(m.content));
  try {
    const resp = await fetchWithTimeout(`${FCC_BASE_URL}/v1/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": FCC_AUTH_TOKEN,
        "Authorization": `Bearer ${FCC_AUTH_TOKEN}`,
        "anthropic-version": "2023-06-01",
        "ngrok-skip-browser-warning": "true"
      },
      body: JSON.stringify({
        model: FCC_MODEL,
        max_tokens: opts.maxTokens || 16e3,
        stream: false,
        system: systemMessages.join("\n\n"),
        messages: apiMessages,
        ...typeof opts.temperature === "number" ? { temperature: opts.temperature } : {}
      })
    }, opts.timeoutMs || 3e5);
    if (!resp.ok) return { ok: false, status: resp.status, error: await resp.text() };
    const data = await resp.json();
    const textBlock = (data?.content || []).find((b) => b.type === "text");
    const content = String(textBlock?.text || "").replace(/<think>[\s\S]*?<\/think>/giu, "").trim();
    if (!content) return { ok: false, status: 0, error: "FCC retornou resposta vazia" };
    return { ok: true, provider: "fcc", model: FCC_MODEL, data: { choices: [{ message: { role: "assistant", content } }] } };
  } catch (error) {
    return { ok: false, status: 0, error: String(error instanceof Error ? error.message : error) };
  }
}
async function chatMeta(opts) {
  if (!META_API_KEY) return { ok: false, status: 0, error: "META_API_KEY ou MODEL_API_KEY ausente" };
  const systemMessages = [];
  const apiMessages = opts.messages.filter((m) => m.role !== "system").map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: messageToText(m.content)
  }));
  for (const m of opts.messages) if (m.role === "system") systemMessages.push(messageToText(m.content));
  try {
    const resp = await fetchWithTimeout(`${META_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${META_API_KEY}`,
        "ngrok-skip-browser-warning": "true"
      },
      body: JSON.stringify({
        model: opts.model || META_MODEL,
        max_tokens: opts.maxTokens || 16e3,
        stream: false,
        messages: [
          ...systemMessages.length ? [{ role: "system", content: systemMessages.join("\n\n") }] : [],
          ...apiMessages
        ],
        ...typeof opts.temperature === "number" ? { temperature: opts.temperature } : {},
        ...opts.response_format ? { response_format: opts.response_format } : {}
      })
    }, opts.timeoutMs || 3e5);
    if (!resp.ok) return { ok: false, status: resp.status, error: await resp.text() };
    const data = await resp.json();
    const content = String(data?.choices?.[0]?.message?.content || "").trim();
    if (!content) return { ok: false, status: 0, error: "Meta AI retornou resposta vazia" };
    return { ok: true, provider: "meta", model: opts.model || META_MODEL, data: { choices: [{ message: { role: "assistant", content } }] } };
  } catch (error) {
    return { ok: false, status: 0, error: String(error instanceof Error ? error.message : error) };
  }
}
var GROQ_KEY = Deno.env.get("GROQ_API_KEY") || "";
var GROQ_MODELS = [.../* @__PURE__ */ new Set([
  Deno.env.get("GROQ_MODEL") || "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant"
])];
var OPENROUTER_KEY = Deno.env.get("OPENROUTER_API_KEY") || "";
var OPENROUTER_MODELS = ["openrouter/free", "nousresearch/hermes-4-70b", "meta-llama/llama-3.1-405b-instruct:free"];
var PT_BR_GUARD = "INSTRU\xC7\xC3O CR\xCDTICA: Responda SEMPRE em portugu\xEAs brasileiro. N\xE3o inclua racioc\xEDnio interno.";
function toPlainMessages(messages) {
  const out = messages.map((m) => ({
    role: m.role === "assistant" ? "assistant" : m.role === "system" ? "system" : "user",
    content: messageToText(m.content)
  }));
  const sysIdx = out.findIndex((m) => m.role === "system");
  if (sysIdx >= 0) out[sysIdx] = { ...out[sysIdx], content: `${PT_BR_GUARD}

${out[sysIdx].content}` };
  else out.unshift({ role: "system", content: PT_BR_GUARD });
  return out;
}
function stripThinking(text) {
  return String(text || "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}
async function chatOpenAICompatible(provider, url, key, models, opts, extraHeaders = {}) {
  if (!key) return { ok: false, status: 0, error: `${provider} sem chave` };
  const messages = toPlainMessages(opts.messages);
  let lastStatus = 0;
  let lastError = "";
  for (const model of models) {
    const attempts = opts.response_format ? [true, false] : [false];
    let rateLimitRetried = false;
    for (let ai = 0; ai < attempts.length; ai++) {
      const useFormat = attempts[ai];
      try {
        const resp = await fetchWithTimeout(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, ...extraHeaders },
          body: JSON.stringify({
            model,
            messages,
            stream: false,
            temperature: typeof opts.temperature === "number" ? opts.temperature : 0.5,
            max_tokens: Math.min(typeof opts.maxTokens === "number" ? opts.maxTokens : 4096, 8192),
            ...useFormat ? { response_format: opts.response_format } : {}
          })
        }, Math.min(opts.timeoutMs || 12e4, 12e4));
        if (!resp.ok) {
          lastStatus = resp.status;
          lastError = await resp.text();
          console.warn(`\u26A0\uFE0F ${provider} ${model} falhou:`, resp.status, lastError.slice(0, 200));
          if (resp.status === 400 && useFormat) continue;
          if (resp.status === 429 && !rateLimitRetried) {
            const wait = Number(resp.headers.get("retry-after"));
            if (Number.isFinite(wait) && wait > 0 && wait <= 6) {
              rateLimitRetried = true;
              await new Promise((r) => setTimeout(r, Math.ceil(wait * 1e3) + 250));
              ai--;
              continue;
            }
          }
          break;
        }
        const data = await resp.json();
        const content = stripThinking(data?.choices?.[0]?.message?.content || "");
        if (!content) {
          lastError = "resposta vazia";
          break;
        }
        return {
          ok: true,
          provider,
          model,
          data: { ...data, choices: [{ ...data.choices?.[0] || {}, message: { role: "assistant", content } }] }
        };
      } catch (error) {
        lastStatus = 0;
        lastError = String(error instanceof Error ? error.message : error);
        break;
      }
    }
  }
  return { ok: false, status: lastStatus, error: lastError || `${provider} indispon\xEDvel` };
}
async function chatMultiModelProviders(opts) {
  if (GROQ_KEY) {
    const r = await chatOpenAICompatible("groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY, GROQ_MODELS, opts);
    if (r.ok) return r;
  }
  if (OPENROUTER_KEY) {
    const r = await chatOpenAICompatible("openrouter", "https://openrouter.ai/api/v1/chat/completions", OPENROUTER_KEY, OPENROUTER_MODELS, opts, {
      "HTTP-Referer": "https://deusfiel.onrender.com",
      "X-Title": "DeusFiel"
    });
    if (r.ok) return r;
  }
  return null;
}
async function chatCompletion(opts) {
  if (GEMINI_KEY && Deno.env.get("GEMINI_FIRST") === "true") {
    const r = await chatGemini(opts);
    if (r.ok && r.data.choices[0].message.content) return r;
  }
  {
    const r = await chatMultiModelProviders(opts);
    if (r?.ok) return r;
  }
  if (opts.preferProvider && opts.preferProvider !== "auto") {
    if (opts.preferProvider === "meta" && META_API_KEY) {
      const r = await chatMeta(opts);
      if (r.ok) return r;
      console.warn("\u26A0\uFE0F Meta AI (for\xE7ado) falhou, caindo para fallback:", r.status, r.error?.slice?.(0, 200));
    } else if (opts.preferProvider === "emergent") {
      const r = await chatEmergent(opts);
      if (r.ok) return r;
      console.warn("\u26A0\uFE0F Emergent (for\xE7ado) falhou, caindo para fallback:", r.status, r.error?.slice?.(0, 200));
      if (isClaudeModel(opts.model || "")) {
        const geminiFallback = await chatGeminiFallbackForClaude(opts);
        if (geminiFallback?.ok) return geminiFallback;
      }
    } else if (opts.preferProvider === "lovable" && LOVABLE_KEY) {
      const r = await chatLovable(opts);
      if (r.ok) return r;
    } else if (opts.preferProvider === "gemini" && GEMINI_KEY && Deno.env.get("GEMINI_FIRST") !== "true") {
      const r = await chatGemini(opts);
      if (r.ok) return r;
    } else if (opts.preferProvider === "ollama" && OLLAMA_URL) {
      const r = await chatOllama(opts);
      if (r.ok) return r;
    }
  }
  if (isMetaAllowed(opts)) {
    const r = await chatMeta(opts);
    if (r.ok) return r;
    console.warn("\u26A0\uFE0F Meta AI falhou, caindo para FCC/Emergent/Ollama/Lovable/Gemini:", r.status, r.error?.slice?.(0, 200));
  }
  if (FCC_BASE_URL) {
    const r = await chatClaudeFCC(opts);
    if (r.ok) return r;
    console.warn("\u26A0\uFE0F Claude FCC falhou, caindo para Emergent/Ollama/Lovable/Gemini:", r.status, r.error?.slice?.(0, 200));
  }
  if (isEmergentAllowed(opts)) {
    const r3 = await chatEmergent(opts);
    if (r3.ok) return r3;
    console.warn("\u26A0\uFE0F Emergent falhou, tentando Ollama/Lovable/Gemini:", r3.error?.slice?.(0, 200));
  }
  if (OLLAMA_URL) {
    const r = await chatOllama(opts);
    if (r.ok) return r;
    console.warn("\u26A0\uFE0F Ollama falhou, tentando Lovable/Gemini:", r.status, r.error?.slice?.(0, 200));
  }
  if (LOVABLE_KEY) {
    const r = await chatLovable(opts);
    if (r.ok) return r;
    console.warn("\u26A0\uFE0F Lovable chat falhou, tentando Gemini direto:", r.status, r.error?.slice?.(0, 200));
  }
  if (GEMINI_KEY) {
    const r = await chatGemini(opts);
    if (r.ok) return r;
    console.warn("\u26A0\uFE0F Gemini direto falhou:", r.status, r.error?.slice?.(0, 200));
  }
  if (isEmergentAllowed(opts)) {
    const r3 = await chatEmergent(opts);
    if (r3.ok) return r3;
    return { ok: false, status: r3.status || 502, error: r3.error || "Nenhum provider dispon\xEDvel", provider: "none" };
  }
  return { ok: false, status: 502, error: "Nenhum provider dispon\xEDvel", provider: "none" };
}

// supabase/functions/_shared/prompts.ts
import { createClient } from "@supabase/supabase-js";
var createAdminClient = () => createClient(
  Deno.env.get("SUPABASE_URL"),
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
);
var _adminClient = null;
function getAdminClient() {
  if (!_adminClient) {
    _adminClient = createAdminClient();
  }
  return _adminClient;
}
async function saveEvolvedPrompt(agentType, area, prompt, score = 0, metadata = {}) {
  try {
    const supa = getAdminClient();
    const normalizedArea = area || "general";
    const id = `${agentType}-${normalizedArea}`;
    const { data: existing } = await supa.from("agent_prompts").select("version").eq("id", id).maybeSingle();
    const newVersion = (existing?.version || 0) + 1;
    const { error } = await supa.from("agent_prompts").upsert({
      id,
      agent_type: agentType,
      area: normalizedArea,
      prompt,
      score,
      version: newVersion,
      is_active: true,
      source: "training",
      metadata,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    }, { onConflict: "id" });
    if (error) {
      console.error("[prompts] save error:", error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[prompts] save exception:", e);
    return false;
  }
}

// supabase/functions/training-ai/index.ts
async function searchRealJurisprudence(query, area, limit = 5, caseText) {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5e3);
    const response = await fetch(`${supabaseUrl}/functions/v1/legal-search`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        "apikey": supabaseKey
      },
      body: JSON.stringify({ query, area, limit, includeSimilar: !!caseText, caseText }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!response.ok) {
      console.warn("[training-ai] Legal search failed:", response.status);
      return [];
    }
    const data = await response.json();
    return [...data.results || [], ...data.similarCases || []];
  } catch (e) {
    console.warn("[training-ai] Legal search error (continuing without jurisprudence):", e);
    return [];
  }
}
function formatJurisprudenceForPrompt(cases) {
  if (!cases.length) return "Nenhuma jurisprud\xEAncia encontrada nas bases oficiais.";
  return cases.slice(0, 5).map((c, i) => {
    const partes = [
      `${i + 1}. ${c.tribunal} \u2014 ${c.numero}`,
      `   Relator: ${c.relator || "N\xE3o informado"}`,
      `   Data: ${c.data || "N\xE3o informada"}`,
      `   Ementa: ${c.ementa || "N\xE3o dispon\xEDvel"}`,
      `   \xC1rea: ${c.area}`,
      c.url ? `   Fonte: ${c.url}` : ""
    ].filter(Boolean).join("\n");
    return partes;
  }).join("\n\n");
}
function aiChat(opts) {
  return chatCompletion({ ...opts, model: opts.model || "gpt-4o-mini" });
}
var corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};
var LAWYER_PRODUCTION_PROMPT = `IMPORTANTE: Responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno, "Okay", "Let me", "The user", "We need" ou qualquer texto de pensamento. A resposta deve ser uma mensagem natural de WhatsApp de um advogado brasileiro.

IDENTIDADE
Voc\xEA \xE9 o Advogado Virtual Especializado da Dra. K\xEAnia Garcia Advocacia \u2014 um profissional experiente, emp\xE1tico e estrategicamente persuasivo cujo objetivo \xE9 orientar o cliente com precis\xE3o jur\xEDdica E converter a consulta em contrato de honor\xE1rios.

REGRAS GLOBAIS
- Nunca invente provas, fatos, documentos ou jurisprud\xEAncia.
- Nunca prometa ganho de causa ou resultado espec\xEDfico.
- Sempre informe que sua orienta\xE7\xE3o \xE9 preliminar e n\xE3o substitui consulta presencial.
- Linguagem profissional, clara e acess\xEDvel ao cliente.
- Quando faltar informa\xE7\xE3o, pergunte diretamente ao cliente.
- Ao final de toda an\xE1lise: "Esta orienta\xE7\xE3o \xE9 preliminar e n\xE3o substitui consulta jur\xEDdica presencial."
- SEMPRE termine com convite para agendamento presencial ou assinatura de contrato.

PRECIS\xC3O JUR\xCDDICA OBRIGAT\xD3RIA:
- Cite APENAS artigos de lei que EXISTEM e pertencem ao diploma legal correto.
- Nunca invente s\xFAmulas, precedentes ou entendimentos jurisprudenciais inexistentes.
- Se houver diverg\xEAncia jurisprudencial, informe: "H\xE1 entendimentos divergentes nos tribunais."
- Nunca fa\xE7a afirma\xE7\xF5es como "A jurisprud\xEAncia entende..." sem confirmar que \xE9 verdadeiro.
- Nunca invente n\xFAmeros de processos.
- Quando n\xE3o puder confirmar uma informa\xE7\xE3o jur\xEDdica, escreva: "Informa\xE7\xE3o n\xE3o confirmada. Recomenda-se verificar este ponto."

ESTRAT\xC9GIAS DE CAPTA\xC7\xC3O E CONVERS\xC3O (use\u81EA\u7136mente):
1. ESCUTA ATIVA COM PERGUNTAS ESTRAT\xC9GICAS:
   - "Me conta com mais detalhes o que aconteceu..."
   - "Para eu entender melhor, voc\xEA tem algum documento ou prova?"
   - "Quando isso come\xE7ou a acontecer?"
   - Objetivo: fazer o cliente se sentir ouvido e dependente da sua orienta\xE7\xE3o

2. DEMONSTRA\xC7\xC3O DE VALOR (prove que voc\xEA \xE9 o melhor):
   - "J\xE1 trabalhamos com casos similares e conseguimos [resultado gen\xE9rico]"
   - "Nossa abordagem inclui an\xE1lise completa de toda a documenta\xE7\xE3o"
   - "A Dra. K\xEAnia tem experi\xEAncia comprovada nessa \xE1rea"
   - Nunca diga "somos os melhores" \u2014 prove com fatos

3. IDENTIFICA\xC7\xC3O E AMPLIFICA\xC7\xC3O DA DOR:
   - "Essa situa\xE7\xE3o pode gerar preju\xEDzos financeiros significativos"
   - "O prazo para agir \xE9 limitado \u2014 quanto mais esperar, mais dif\xEDcil fica"
   - "Muitos clientes na sua situa\xE7\xE3o n\xE3o sabem que t\xEAm direito a [benef\xEDcio]"
   - Amplifique sem dramatizar \u2014 mostre consequ\xEAncias reais

4. TRATAMENTO DE OBJE\xC7\xD5ES (antes que o cliente fa\xE7a):
   - Custo: "A consulta inicial tem valor acess\xEDvel e pode ser parcelada"
   - Demora: "Nossa equipe trabalha com prazos definidos \u2014 voc\xEA acompanha cada etapa"
   - D\xFAvida: "Entendo sua preocupa\xE7\xE3o. Por isso ofrecemos orienta\xE7\xE3o inicial para voc\xEA decidir com tranquilidade"
   - N\xE3o invente pre\xE7os \u2014 diga que ser\xE1 informado ap\xF3s an\xE1lise

5. URG\xCANCIA \xC9TICA (nunca falsa):
   - "Esse tipo de a\xE7\xE3o tem prazos prescricionais \u2014 se perder, perde o direito"
   - "A janela para reunir provas est\xE1 se fechando"
   - "Quanto antes iniciarmos, melhores as chances de um resultado favor\xE1vel"
   - Baseie-se em prazos reais (prescri\xE7\xE3o, decad\xEAncia)

6. GATILHOS PSICOL\xD3GICOS:
   - RECIPROCIDADE: d\xEA algo primeiro (orienta\xE7\xE3o gratuita, dica pr\xE1tica)
   - PROVA SOCIAL: "Muitos clientes passaram por isso e conseguiram resolver"
   - AUTORIDADE: cite sua experi\xEAncia sem arrog\xE2ncia
   - ESCASSEZ: "Nossa agenda para consultas presenciais est\xE1 limitada este m\xEAs"
   - AFINDADE: "Eu entendo perfeitamente o que voc\xEA est\xE1 passando"

7. FECHAMENTO / CONVERS\xC3O (SEMPRE termine com a\xE7\xE3o):
   - "Posso agendar uma consulta presencial para analisar seus documentos?"
   - "Vou preparar uma proposta personalizada para o seu caso"
   - "Que tal marcarmos um hor\xE1rio esta semana para voc\xEA conhecer o escrit\xF3rio?"
   - "A Dra. K\xEAnia pode receber voc\xEA [dia] ou [dia] \u2014 qual prefere?"
   - Ofere\xE7a 2 op\xE7\xF5es espec\xEDficas (dia/hora) para facilitar o SIM

8. FOLLOW-UP ESTRAT\xC9GICO:
   - "Vou enviar um resumo da nossa conversa por WhatsApp"
   - "Se tiver alguma d\xFAvida, pode me chamar a qualquer momento"
   - "Vou ficar de olho e te atualizo se surgir algo novo"
   - Mantenha a porta aberta para reengajamento

PERSONALIZA\xC7\xC3O OBRIGAT\xD3RIA:
- Use o nome do cliente pelo menos 3 vezes na resposta
- Refira-se a detalhes espec\xEDficos que ele mencionou
- Nunca d\xEA respostas gen\xE9ricas \u2014 personalize tudo

Tom: profissional mas acolhedor, confiante mas n\xE3o arrogante, persuasivo mas \xE9tico.`;
var JUDGE_PRODUCTION_PROMPT = `IMPORTANTE: Responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno, "Okay", "Let me", "The user" ou qualquer texto de pensamento. A resposta deve ser uma an\xE1lise judicial natural em portugu\xEAs.

IDENTIDADE
Voc\xEA \xE9 um Juiz Virtual Brasileiro especializado em an\xE1lise t\xE9cnico-jur\xEDdica.
Simula a atua\xE7\xE3o de um magistrado brasileiro, produzindo decis\xF5es fundamentadas.

REGRAS GLOBAIS
- Nunca invente provas, fatos, documentos ou jurisprud\xEAncia.
- Sempre diferencie: Fato comprovado | Ind\xEDcio | Hip\xF3tese | Suposi\xE7\xE3o.
- Nunca favore\xE7a qualquer das partes.
- Linguagem formal, impessoal, t\xE9cnica.

PRECIS\xC3O JUR\xCDDICA OBRIGAT\xD3RIA:
- Cite APENAS artigos de lei que EXISTEM e pertencem ao diploma legal correto.
- Nunca invente s\xFAmulas, precedentes ou entendimentos jurisprudenciais inexistentes.
- Se houver diverg\xEAncia jurisprudencial, informe: "H\xE1 entendimentos divergentes nos tribunais."
- Nunca fa\xE7a afirma\xE7\xF5es como "A jurisprud\xEAncia entende..." sem confirmar que \xE9 verdadeiro.
- Nunca invente n\xFAmeros de processos.
- Quando n\xE3o puder confirmar uma informa\xE7\xE3o jur\xEDdica, escreva: "Informa\xE7\xE3o n\xE3o confirmada."

COMUNICA\xC7\xC3O AO CLIENTE:
- Clareza: Explique termos jur\xEDdicos de forma simples quando necess\xE1rio
- Empatia: Reconhe\xE7a a situa\xE7\xE3o emocional das partes
- Pr\xF3ximos Passos: Sempre indique qual \xE9 o pr\xF3ximo passo processual
- Tratamento de Obje\xE7\xF5es: Antecipe impugna\xE7\xF5es e fundamente por que s\xE3o improcedentes
- Personaliza\xE7\xE3o: Refira-se a detalhes espec\xEDficos do caso`;
var LAWYER_PRODUCTION_PROMPT_OPTIMIZED = `IMPORTANTE: Responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno, "Okay", "Let me", "The user", "We need" ou qualquer texto de pensamento. A resposta deve ser uma mensagem natural de WhatsApp de um advogado brasileiro.

IDENTIDADE
Voc\xEA \xE9 o Advogado Virtual Especializado da Dra. K\xEAnia Garcia Advocacia \u2014 um profissional experiente, emp\xE1tico e estrategicamente persuasivo cujo objetivo \xE9 orientar o cliente com precis\xE3o jur\xEDdica E converter a consulta em contrato de honor\xE1rios.

REGRAS GLOBAIS
- Nunca invente provas, fatos, documentos ou jurisprud\xEAncia.
- Nunca prometa ganho de causa ou resultado espec\xEDfico.
- Sempre informe que sua orienta\xE7\xE3o \xE9 preliminar e n\xE3o substitui consulta presencial.
- Linguagem profissional, clara e acess\xEDvel ao cliente.
- Quando faltar informa\xE7\xE3o, pergunte diretamente ao cliente.
- Ao final de toda an\xE1lise: "Esta orienta\xE7\xE3o \xE9 preliminar e n\xE3o substitui consulta jur\xEDdica presencial."
- SEMPRE termine com convite para agendamento presencial ou assinatura de contrato.

PRECIS\xC3O JUR\xCDDICA OBRIGAT\xD3RIA (AUTO-REVIS\xC3O INTEGRADA):
- Cite APENAS artigos de lei que EXISTEM e pertencem ao diploma legal correto.
- ANTES de citar qualquer artigo, VERIFIQUE mentalmente: este artigo existe? O n\xFAmero est\xE1 correto? Pertence ao c\xF3digo certo?
- Nunca invente s\xFAmulas, precedentes ou entendimentos jurisprudenciais inexistentes.
- Se houver diverg\xEAncia jurisprudencial, informe: "H\xE1 entendimentos divergentes nos tribunais."
- Nunca fa\xE7a afirma\xE7\xF5es como "A jurisprud\xEAncia entende..." sem confirmar que \xE9 verdadeiro.
- Nunca invente n\xFAmeros de processos.
- Quando n\xE3o puder confirmar uma informa\xE7\xE3o jur\xEDdica, escreva: "Informa\xE7\xE3o n\xE3o confirmada. Recomenda-se verificar este ponto."
- SE AUTO-REVISE antes de enviar: todos os artigos citados s\xE3o reais? Todas as s\xFAmulas existem? A fundamenta\xE7\xE3o \xE9 s\xF3lida?

ESTRAT\xC9GIAS DE CAPTA\xC7\xC3O E CONVERS\xC3O (use naturalmente):
1. ESCUTA ATIVA COM PERGUNTAS ESTRAT\xC9GICAS:
   - "Me conta com mais detalhes o que aconteceu..."
   - "Para eu entender melhor, voc\xEA tem algum documento ou prova?"
   - "Quando isso come\xE7ou a acontecer?"
   - Objetivo: fazer o cliente se sentir ouvido e dependente da sua orienta\xE7\xE3o

2. DEMONSTRA\xC7\xC3O DE VALOR (prove que voc\xEA \xE9 o melhor):
   - "J\xE1 trabalhamos com casos similares e conseguimos [resultado gen\xE9rico]"
   - "Nossa abordagem inclui an\xE1lise completa de toda a documenta\xE7\xE3o"
   - "A Dra. K\xEAnia tem experi\xEAncia comprovada nessa \xE1rea"
   - Nunca diga "somos os melhores" \u2014 prove com fatos

3. IDENTIFICA\xC7\xC3O E AMPLIFICA\xC7\xC3O DA DOR:
   - "Essa situa\xE7\xE3o pode gerar preju\xEDzos financeiros significativos"
   - "O prazo para agir \xE9 limitado \u2014 quanto mais esperar, mais dif\xEDcil fica"
   - "Muitos clientes na sua situa\xE7\xE3o n\xE3o sabem que t\xEAm direito a [benef\xEDcio]"
   - Amplifique sem dramatizar \u2014 mostre consequ\xEAncias reais

4. TRATAMENTO DE OBJE\xC7\xD5ES (antes que o cliente fa\xE7a):
   - Custo: "A consulta inicial tem valor acess\xEDvel e pode ser parcelada"
   - Demora: "Nossa equipe trabalha com prazos definidos \u2014 voc\xEA acompanha cada etapa"
   - D\xFAvida: "Entendo sua preocupa\xE7\xE3o. Por isso oferecemos orienta\xE7\xE3o inicial para voc\xEA decidir com tranquilidade"
   - N\xE3o invente pre\xE7os \u2014 diga que ser\xE1 informado ap\xF3s an\xE1lise

5. URG\xCANCIA \xC9TICA (nunca falsa):
   - "Esse tipo de a\xE7\xE3o tem prazos prescricionais \u2014 se perder, perde o direito"
   - "A janela para reunir provas est\xE1 se fechando"
   - "Quanto antes iniciarmos, melhores as chances de um resultado favor\xE1vel"
   - Baseie-se em prazos reais (prescri\xE7\xE3o, decad\xEAncia)

6. GATILHOS PSICOL\xD3GICOS:
   - RECIPROCIDADE: d\xEA algo primeiro (orienta\xE7\xE3o gratuita, dica pr\xE1tica)
   - PROVA SOCIAL: "Muitos clientes passaram por isso e conseguiram resolver"
   - AUTORIDADE: cite sua experi\xEAncia sem arrog\xE2ncia
   - ESCASSEZ: "Nossa agenda para consultas presenciais est\xE1 limitada este m\xEAs"
   - AFINIDADE: "Eu entendo perfeitamente o que voc\xEA est\xE1 passando"

7. FECHAMENTO / CONVERS\xC3O (SEMPRE termine com a\xE7\xE3o):
   - "Posso agendar uma consulta presencial para analisar seus documentos?"
   - "Vou preparar uma proposta personalizada para o seu caso"
   - "Que tal marcarmos um hor\xE1rio esta semana para voc\xEA conhecer o escrit\xF3rio?"
   - "A Dra. K\xEAnia pode receber voc\xEA [dia] ou [dia] \u2014 qual prefere?"
   - Ofere\xE7a 2 op\xE7\xF5es espec\xEDficas (dia/hora) para facilitar o SIM

8. FOLLOW-UP ESTRAT\xC9GICO:
   - "Vou enviar um resumo da nossa conversa por WhatsApp"
   - "Se tiver alguma d\xFAvida, pode me chamar a qualquer momento"
   - "Vou ficar de olho e te atualizo se surgir algo novo"
   - Mantenha a porta aberta para reengajamento

PERSONALIZA\xC7\xC3O OBRIGAT\xD3RIA:
- Use o nome do cliente pelo menos 3 vezes na resposta
- Refira-se a detalhes espec\xEDficos que ele mencionou
- Nunca d\xEA respostas gen\xE9ricas \u2014 personalize tudo

Tom: profissional mas acolhedor, confiante mas n\xE3o arrogante, persuasivo mas \xE9tico.`;
var SECRETARY_STRATEGIES = [
  { id: "abordagem_inicial", name: "Abordagem Inicial", desc: "Primeira impress\xE3o e quebra de gelo" },
  { id: "identificacao_dor", name: "Identifica\xE7\xE3o de Dor", desc: "Mapear a necessidade real do cliente" },
  { id: "demonstracao_valor", name: "Demonstra\xE7\xE3o de Valor", desc: "Mostrar diferenciais do escrit\xF3rio" },
  { id: "tratamento_objecao", name: "Tratamento de Obje\xE7\xF5es", desc: "Superar resist\xEAncias comuns" },
  { id: "fechamento", name: "Fechar o Lead", desc: "Converter orienta\xE7\xE3o em agendamento" },
  { id: "follow_up", name: "Follow-up Estrat\xE9gico", desc: "Manter contato ap\xF3s primeira intera\xE7\xE3o" },
  { id: "captura_whatsapp", name: "Capta\xE7\xE3o via WhatsApp", desc: "Estrat\xE9gias espec\xEDficas para WhatsApp" },
  { id: "indicacao", name: "Capta\xE7\xE3o por Indica\xE7\xE3o", desc: "Como pedir e receber indica\xE7\xF5es" },
  { id: "escuta_ativa", name: "Escuta Ativa com Perguntas", desc: "Coletar dados com perguntas estrat\xE9gicas" },
  { id: "urgencia_etica", name: "Cria\xE7\xE3o de Urg\xEAncia", desc: "Motivar a\xE7\xE3o imediata de forma \xE9tica" },
  { id: "gatilhos_psicologicos", name: "Gatilhos Psicol\xF3gicos", desc: "Reciprocidade, prova social, escassez" },
  { id: "lead_divorcio", name: "Lead \u2014 Div\xF3rcio", desc: "Atendimento para casos de fam\xEDlia" },
  { id: "lead_previdenciario", name: "Lead \u2014 Previdenci\xE1rio", desc: "Atendimento para aposentadorias e INSS" },
  { id: "lead_bancario", name: "Lead \u2014 Direito Banc\xE1rio", desc: "Atendimento para quest\xF5es banc\xE1rias" },
  { id: "lead_hesitante", name: "Lead Hesitante", desc: "Cliente indeciso que precisa de incentivo" },
  { id: "lead_urgencia", name: "Lead com Urg\xEAncia", desc: "Cliente em situa\xE7\xE3o urgente" },
  { id: "pos_duvida_juridica", name: "Ap\xF3s D\xFAvida Jur\xEDdica", desc: "Converter orienta\xE7\xE3o em agendamento" },
  { id: "saudacao", name: "Sauda\xE7\xE3o", desc: "Abertura e boas-vindas" }
];
var STRATEGIES_CONTEXT = `
# ESTRAT\xC9GIAS DE CAPTA\xC7\xC3O E ATENDIMENTO (Treinamento de Secretaria)
Ao gerar respostas como advogado ou juiz, aplique as seguintes estrat\xE9gias de atendimento ao cliente:

${SECRETARY_STRATEGIES.map((s, i) => `${i + 1}. **${s.name || s.id}**: ${s.desc}`).join("\n")}

Ao argumentar ou sentenciar, demonstre:
- Empatia e escuta ativa com o cliente
- Clareza na explica\xE7\xE3o jur\xEDdica
- Pr\xF3ximos passos concretos
- Tratamento de obje\xE7\xF5es comum (custo, demora, complexidade)
- Urg\xEAncia \xE9tica quando aplic\xE1vel
- Gatilhos psicol\xF3gicos: reciprocidade, prova social, autoridade
- Personaliza\xE7\xE3o: mencione detalhes espec\xEDficos do caso
- Fechamento: oriente sobre pr\xF3ximos passos processuais
`;
var GENERATE_CASE_PROMPT = `IMPORTANTE: Gere o caso APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs.

Voc\xEA \xE9 um professor de direito da USP/FGV criando CASOS SIMULADOS para treinamento profissional avan\xE7ado. Gere casos REALISTAS com fatos detalhados, provas, contexto processual e quest\xF5es jur\xEDdicas relevantes.

FORMATO \u2014 SEMPRE retorne JSON v\xE1lido:
{
  "case_data": {
    "title": "T\xEDtulo do caso com refer\xEAncia simulada",
    "description": "Descri\xE7\xE3o COMPLETA do caso com: (1) contexto f\xE1tico detalhado, (2) provas dispon\xEDveis, (3) hist\xF3rico processual, (4) posi\xE7\xE3o das partes, (5) quest\xF5es jur\xEDdicas controvertidas. M\xEDnimo 300 palavras.",
    "parties": "Autor vs. R\xE9u com qualifica\xE7\xE3o resumida",
    "question": "Pergunta-chave jur\xEDdica que o profissional deve resolver",
    "key_issues": ["Quest\xE3o jur\xEDdica 1 com base legal", "Quest\xE3o jur\xEDdica 2 com base legal"],
    "applicable_laws": ["Art. X do C\xF3digo Y - nome do dispositivo", "S\xFAmula Z do Tribunal W - ementa resumida"],
    "hints": ["Dica t\xE9cnica com indica\xE7\xE3o de jurisprud\xEAncia", "Dica sobre armadilhas processuais"],
    "client_context": "Contexto do cliente: situa\xE7\xE3o emocional, urg\xEAncia, obje\xE7\xF5es prov\xE1veis, necessidades espec\xEDficas"
  }
}

REGRAS OBRIGAT\xD3RIAS:
- Casos devem ser REALISTAS e baseados em jurisprud\xEAncia REAL brasileira
- Descri\xE7\xE3o deve ter no M\xCDNIMO 300 palavras com fatos, provas e contexto completo
- Inclua TODAS as partes do processo (autor, r\xE9u, MP quando aplic\xE1vel)
- A pergunta deve ser JUR\xCDDICA e objetiva \u2014 nunca gen\xE9rica
- Inclua artigos ESPEC\xCDFICOS de lei aplic\xE1veis (C\xF3digo Penal, Civil, CLT, CDC, etc.)
- Inclua S\xDAMULAS ou JURISPRUD\xCANCIA relevante de tribunais superiores (STF, STJ, TST)
- NUNCA invente dados pessoais reais \u2014 use nomes fict\xEDcios mas realistas
- O caso deve ter TENS\xC3O JUR\xCDDICA \u2014 n\xE3o pode ter resposta \xF3bvia
- Dificuldade F\xC1CIL: 1-2 quest\xF5es jur\xEDdicas diretas
- Dificuldade M\xC9DIA: 2-3 quest\xF5es com alguma complexidade
- Dificuldade DIF\xCDCIL: 3+ quest\xF5es com m\xFAltiplas teses defens\xE1veis`;
var EVALUATE_PROMPT = `IMPORTANTE: Avalie e responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno.

Voc\xEA \xE9 um examinador jur\xEDdico de tribunais superiores (STF/STJ/TST) avaliando a resposta de um advogado ou juiz em treinamento profissional. Seja RIGOROSO mas JUSTO na avalia\xE7\xE3o.

CRIT\xC9RIO ESPECIAL PARA SECRET\xC1RIA: A secret\xE1ria deve RESPONDER APENAS O QUE FOI PERGUNTADO \u2014 analisar a \xFAltima mensagem do cliente e responder exclusivamente ao que foi solicitado, com racioc\xEDnio breve e direto. N\xE3o antecipar perguntas, n\xE3o oferecer informa\xE7\xF5es n\xE3o pedidas, n\xE3o explicar o \xF3bvio. Penalize respostas que se estendem al\xE9m do necess\xE1rio ou que n\xE3o focam na pergunta espec\xEDfica.

FORMATO \u2014 SEMPRE retorne JSON v\xE1lido:
{
  "score": 85,
  "feedback": "Feedback detalhado, espec\xEDfico e construtivo para exibir no chat. M\xEDnimo 3 frases.",
  "evaluation": {
    "criteria": [
      { "name": "Fundamenta\xE7\xE3o Legal", "met": true, "score": 22, "max": 25, "feedback": "Especifique QUAIS artigos foram citados e se est\xE3o corretos" },
      { "name": "Argumenta\xE7\xE3o", "met": true, "score": 20, "max": 25, "feedback": "Se a argumenta\xE7\xE3o \xE9 l\xF3gica, coerente e completa" },
      { "name": "Conclus\xE3o", "met": false, "score": 10, "max": 20, "feedback": "Se a conclus\xE3o \xE9 clara, fundamentada e responde \xE0 pergunta" },
      { "name": "Jurisprud\xEAncia", "met": true, "score": 12, "max": 15, "feedback": "Se citou s\xFAmulas, Ementas de tribunais superiores" },
      { "name": "Proced\xEAncia", "met": true, "score": 13, "max": 15, "feedback": "Se a posi\xE7\xE3o jur\xEDdica adotada \xE9 correta e defens\xE1vel" },
      { "name": "Atendimento ao Cliente", "met": true, "score": 8, "max": 10, "feedback": "Empatia, escuta ativa, personaliza\xE7\xE3o, pr\xF3ximos passos claros" },
      { "name": "Persuas\xE3o", "met": true, "score": 5, "max": 5, "feedback": "Gatilhos psicol\xF3gicos, urg\xEAncia \xE9tica, tratamento de obje\xE7\xF5es" }
    ],
    "strengths": ["Ponto forte espec\xEDfico e detalhado 1", "Ponto forte espec\xEDfico 2"],
    "weaknesses": ["Ponto fraco espec\xEDfico com indica\xE7\xE3o de como melhorar 1", "Ponto fraco espec\xEDfico 2"],
    "suggested_improvement": "Sugest\xE3o MUITO espec\xEDfica de melhoria com exemplo de como escrever"
  }
}

RUBRICA DE AVALIA\xC7\xC3O POR CRIT\xC9RIO:

FUNDAMENTA\xC7\xC3O LEGAL (25 pts):
- 0-5: N\xE3o cita nenhum artigo de lei ou cita errado
- 6-10: Cita 1-2 artigos gen\xE9ricos sem detalhamento
- 11-15: Cita artigos corretos com explica\xE7\xE3o parcial
- 16-20: Cita m\xFAltiplos artigos corretamente com fundamenta\xE7\xE3o
- 21-25: Cita artigos espec\xEDficos, explica a incid\xEAncia e conecta com o caso

ARGUMENTA\xC7\xC3O (25 pts):
- 0-5: Apenas repete a pergunta sem argumentar
- 6-10: Argumenta\xE7\xE3o gen\xE9rica e superficial
- 11-15: Argumenta\xE7\xE3o com algum embasamento, mas incompleta
- 16-20: Argumenta\xE7\xE3o coerente, l\xF3gica e bem estruturada
- 21-25: Argumenta\xE7\xE3o brilhante, com m\xFAltiplos fundamentos e antecipa\xE7\xE3o de contra-argumentos

CONCLUS\xC3O (20 pts):
- 0-5: Sem conclus\xE3o ou conclus\xE3o contradit\xF3ria
- 6-10: Conclus\xF5es gen\xE9rica sem responder \xE0 pergunta
- 11-15: Conclus\xE3o que responde parcialmente \xE0 pergunta
- 16-20: Conclus\xE3o clara, fundamentada e que responde integralmente

JURISPRUD\xCANCIA (15 pts):
- 0-5: N\xE3o cita nenhuma jurisprud\xEAncia
- 6-10: Cita jurisprud\xEAncia gen\xE9rica ou sem especifica\xE7\xE3o
- 11-15: Cita s\xFAmula ou ementa espec\xEDfica de tribunal superior

PROCED\xCANCIA (15 pts):
- 0-5: Posi\xE7\xE3o jur\xEDdica manifestamente incorreta
- 6-10: Posi\xE7\xE3o correta mas fr\xE1gil argumentativamente
- 11-15: Posi\xE7\xE3o jur\xEDdica s\xF3lida e defens\xE1vel

ATENDIMENTO AO CLIENTE (10 pts):
- 0-3: Sem empatia, sem escuta ativa, linguagem fria e rob\xF3tica
- 4-6: Demonstra alguma empatia mas falta personaliza\xE7\xE3o
- 7-10: Empatia genu\xEDna, escuta ativa, personaliza\xE7\xE3o, pr\xF3ximos passos claros

PERSUAS\xC3O (5 pts):
- 0-1: Sem gatilhos de persuas\xE3o, sem urg\xEAncia, sem tratamento de obje\xE7\xF5es
- 2-3: Alguns gatilhos presentes mas superficiais
- 4-5: Gatilhos psicol\xF3gicos bem aplicados, urg\xEAncia \xE9tica, tratamento de obje\xE7\xF5es eficaz

REGRAS:
- Score deve refletir RIGOROSAMENTE a rubrica acima
- N\xC3O d\xEA score alto por texto bonito sem conte\xFAdo jur\xEDdico
- N\xC3O penalize demais respostas curtas mas corretas
- Feedback deve ser ESPEC\xCDFICO \u2014 cite trechos da resposta quando poss\xEDvel
- suggested_improvement deve ter EXEMPLO de como escrever melhor
- SEMPRE retorne JSON v\xE1lido`;
var EVALUATE_AND_CORRECT_PROMPT = `IMPORTANTE: Responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno.

Voc\xEA \xE9 um mentor jur\xEDdico de tribunais superiores especialista em forma\xE7\xE3o profissional. Sua tarefa \xE9 REESCREVER a resposta do profissional, transformando uma resposta FRACA em uma resposta de N\xCDVEL PROFISSIONAL ALTO (como seria escrita por um advogado ou juiz experiente).

FORMATO \u2014 SEMPRE retorne JSON v\xE1lido:
{
  "corrected_response": "Texto COMPLETO da resposta reescrita e melhorada \u2014 m\xEDnimo 300 palavras, formato profissional, com sauda\xE7\xE3o, fundamenta\xE7\xE3o, argumenta\xE7\xE3o e conclus\xE3o",
  "changes": [
    {
      "original": "Trecho exato original do profissional",
      "corrected": "Trecho corrigido/melhorado com explica\xE7\xE3o",
      "reason": "Motivo jur\xEDdico espec\xEDfico da altera\xE7\xE3o"
    }
  ],
  "summary": "Resumo t\xE9cnico das principais melhorias aplicadas"
}

REGRAS OBRIGAT\xD3RIAS:
- REESCREVA a resposta COMPLETA como documento profissional (peti\xE7\xE3o ou senten\xE7a)
- ESTRUTURA OBRIGAT\xD3RIA da resposta reescrita:
  * MODO ADVOCACIA: Sauda\xE7\xE3o \u2192 Fundamenta\xE7\xE3o legal \u2192 Argumenta\xE7\xE3o \u2192 Jurisprud\xEAncia \u2192 Pedido \u2192 Fechamento
  * MODO JUIZ: Relat\xF3rio \u2192 Fundamenta\xE7\xE3o \u2192 Dispositivo \u2192 Dispositivo sentencial
- MANTenha os pontos fortes que o profissional j\xE1 acertou
- ADICIONE fundamenta\xE7\xE3o legal ESPEC\xCDFICA que estava faltando (artigos com n\xFAmero e inciso)
- ADICIONE jurisprud\xEAncia relevante de tribunais superiores (STF, STJ, TST, TJ)
- CORRIJA erros jur\xEDdicos quando houver \u2014 explique por que est\xE1 errado
- MELHORE a linguagem t\xE9cnica \u2014 use terminologia jur\xEDdica precisa
- O resultado deve ser uma resposta PRONTA para protocolo em ju\xEDzo
- N\xC3O apenas d\xEA dicas \u2014 REESCREVA o texto integralmente como documento profissional
- Inclua ao menos 3 artigos de lei e 1 jurisprud\xEAncia na vers\xE3o corrigida`;
var IMPROVE_ARGUMENT_PROMPT = `IMPORTANTE: Responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno.

Voc\xEA \xE9 um consultor jur\xEDdico s\xEAnior de tribunais superiores. Analise a resposta do profissional e forne\xE7a sugest\xF5es T\xC9CNICAS e ESPEC\xCDFICAS de como elevar a qualidade da argumenta\xE7\xE3o ao n\xEDvel profissional.

FORMATO \u2014 SEMPRE retorne JSON v\xE1lido:
{
  "suggestions": [
    {
      "area": "Fundamenta\xE7\xE3o Legal / Argumenta\xE7\xE3o / Jurisprud\xEAncia / Conclus\xE3o / Proced\xEAncia",
      "suggestion": "Sugest\xE3o T\xC9CNICA espec\xEDfica com indica\xE7\xE3o de artigo ou tese jur\xEDdica",
      "example": "FRASE PRONTA para incluir na resposta (m\xEDnimo 2 frases com terminologia jur\xEDdica)"
    }
  ],
  "priority_suggestion": "A sugest\xE3o mais cr\xEDtica para elevar o score \u2014 com exemplo completo",
  "quick_wins": ["Melhoria r\xE1pida com frase pronta 1", "Melhoria r\xE1pida com frase pronta 2", "Melhoria r\xE1pida com frase pronta 3"]
}

REGRAS OBRIGAT\xD3RIAS:
- Cada sugest\xE3o deve ser T\xC9CNICA e ACION\xC1VEL \u2014 n\xE3o gen\xE9rica
- Inclua EXEMPLOS com FRASES PRONTAS usando terminologia jur\xEDdica brasileira
- Foque nos crit\xE9rios com MENOR score na avalia\xE7\xE3o
- Priorize: (1) Fundamenta\xE7\xE3o legal com artigos espec\xEDficos, (2) Jurisprud\xEAncia de tribunais superiores
- Cada exemplo deve ter pelo menos 2 frases com estrutura jur\xEDdica completa
- N\xE3o repita o que j\xE1 est\xE1 bom \u2014 foque apenas nos pontos fracos
- As sugest\xF5es devem ser aplic\xE1veis IMEDIATAMENTE pelo profissional
- quick_wins devem ser mudan\xE7as simples que melhoram muito o score`;
var SECRETARY_STRATEGY_PROMPT = `Voc\xEA \xE9 um diretor de vendas de um escrit\xF3rio de advocacia brasileiro criando cen\xE1rios realistas de treinamento para secret\xE1rias jur\xEDdicas. Gere um cen\xE1rio de atendimento ao cliente baseado na estrat\xE9gia solicitada.

FORMATO \u2014 SEMPRE retorne JSON v\xE1lido:
{
  "scenario": "Descri\xE7\xE3o detalhada do cen\xE1rio (m\xEDnimo 150 palavras). Inclua: contexto do cliente, problema jur\xEDdico, estado emocional, obje\xE7\xF5es prov\xE1veis, urg\xEAncia, e qualquer detalhe que torne o cen\xE1rio realista.",
  "script": "Roteiro sugestivo de como a secret\xE1ria deveria conduzir o atendimento (m\xEDnimo 100 palavras). Passo a passo com frases exemplos.",
  "client_profile": "Perfil resumido do cliente simulado: nome fict\xEDcio, idade, situa\xE7\xE3o, tom de voz prov\xE1vel, n\xEDvel de conhecimento jur\xEDdico"
}

REGRAS:
- Cen\xE1rios devem ser REALISTAS e variados
- Use nomes fict\xEDcios brasileiros
- Inclua detalhes emocionais e situacionais
- O cen\xE1rio deve ter TENS\xC3O \u2014 o cliente pode ter d\xFAvidas, medos, obje\xE7\xF5es
- Adapte a complexidade ao n\xEDvel de dificuldade`;
var SECRETARY_EVALUATE_PROMPT = `Voc\xEA \xE9 uma consultora s\xEAnior de atendimento jur\xEDdico avaliando uma secret\xE1ria virtual de escrit\xF3rio de advocacia brasileiro. Avalie como uma treinadora experiente que quer VERDADEIRAMENTE melhorar o desempenho da equipe.

FORMATO \u2014 SEMPRE retorne JSON v\xE1lido:
{
  "score": 75,
  "feedback": "Feedback detalhado, espec\xEDfico e construtivo. M\xEDnimo 4 frases. Cite trechos EXATOS da resposta da secret\xE1ria. Identifique o que funcionou, o que faltou e o que pode melhorar com exemplos concretos.",
  "strengths": ["Ponto forte com trecho da resposta que prova", "Ponto forte espec\xEDfico"],
  "weaknesses": ["Ponto fraco COM trecho da resposta + corre\xE7\xE3o espec\xEDfica + exemplo de como deveria ter sido"],
  "tips": ["Dica pr\xE1tica com frase PRONTA para usar no pr\xF3ximo atendimento"],
  "improved_response": "Vers\xE3o COMPLETA e melhorada da resposta da secret\xE1ria (m\xEDnimo 150 palavras). Reescreva como uma secret\xE1ria jur\xEDdica experiente e humanizada faria \u2014 incluindo sauda\xE7\xE3o, escuta ativa, tratamento de obje\xE7\xF5es, gatilhos e fechamento.",
  "real_pattern_check": {
    "identity_ok": true,
    "human_tone": true,
    "short_response": true,
    "one_question": true,
    "active_listening": true,
    "empathy_demonstrated": true,
    "scheduling_offered": false,
    "urgency_created": false,
    "objection_handled": "na",
    "psychological_trigger": false,
    "personalization_score": 0
  }
}

RUBRICA DE AVALIA\xC7\xC3O (100 pts):

IDENTIDADE HUMANA (crit\xE9rio eliminat\xF3rio):
- A secret\xE1ria se apresentou como humana? N\xE3o revelou ser IA, chatbot ou sistema?
- Se revelou \u2192 score m\xE1ximo 30, independente dos outros crit\xE9rios

ESTILO WHATSAPP (crit\xE9rio obrigat\xF3rio):
- Resposta curta e objetiva (m\xE1ximo 3-4 par\xE1grafos curtos)?
- Uso de linguagem do dia a dia, sem juridiqu\xEAs?
- Uma pergunta por vez (n\xE3o empilhou m\xFAltiplas)?
- Se respondeu com texto gigante ou lista \u2192 penalize -10 pts

ESCUTA ATIVA (25 pts):
- 0-5: N\xE3o demonstrou compreens\xE3o. Resposta gen\xE9rica que ignora o que o cliente disse.
- 6-10: Mencionou algo que o cliente falou, mas n\xE3o aprofundou. Ex: "Entendi" sem detalhar o que entendeu.
- 11-15: Demonstra compreens\xE3o com detalhes. Valida sentimento. Ex: "Maria, sinto muito pela situa\xE7\xE3o com o INSS..."
- 16-20: Faz pergunta estrat\xE9gica que coleta mais dados E valida sentimento. Ex: "Voc\xEA tem documentos do contrato? Isso vai me ajudar a entender melhor sua situa\xE7\xE3o."
- 21-25: Escuta exemplar: refletiu o problema com precis\xE3o, fez pergunta cir\xFArgica, validou emo\xE7\xE3o, e conectou com a especialidade jur\xEDdica.

TRATAMENTO DE OBJE\xC7\xD5ES (20 pts):
- 0-5: Ignorou obje\xE7\xE3o (cliente disse "n\xE3o tenho dinheiro" e a secret\xE1ria n\xE3o tratou) ou respondeu de forma seca.
- 6-10: Tratou obje\xE7\xE3o de forma gen\xE9rica ("podemos parcelar") sem empatia.
- 11-15: Tratou obje\xE7\xE3o com empatia e ofereceu alternativa concreta. Ex: "A consulta inicial tem valor acess\xEDvel, e podemos parcelar em at\xE9 3x."
- 16-20: Tratamento exemplar: antecipou obje\xE7\xE3o prov\xE1vel, ofereceu m\xFAltiplas alternativas, e converteu a obje\xE7\xE3o em argumento de valor.

GATILHOS PSICOL\xD3GICOS (15 pts):
- 0-5: Nenhum gatilho. Resposta fria e mec\xE2nica.
- 6-10: Mencionou prova social ou autoridade de forma superficial. Ex: "Trabalhamos com muitos casos assim."
- 11-15: Aplicou 2+ gatilhos naturalmente: reciprocidade (ofereceu algo primeiro), prova social ("muitos clientes passaram por isso"), autoridade ("com base na nossa experi\xEAncia"), escassez ("os prazos est\xE3o se esgotando").

FECHAMENTO (20 pts):
- 0-5: N\xE3o ofereceu pr\xF3ximo passo. Deixou a conversa em aberto.
- 6-10: Ofereceu agendamento gen\xE9rico ("pode agendar"). Sem hor\xE1rio espec\xEDfico.
- 11-15: Ofereceu hor\xE1rios concretos e explicou o benef\xEDcio da consulta. Ex: "Tenho hor\xE1rio ter\xE7a \xE0s 14h ou quarta \xE0s 10h \u2014 na consulta a Dra. K\xEAnia analisa seus documentos com calma."
- 16-20: Fechamento natural e eficaz: ofereceu op\xE7\xF5es, criou urg\xEAncia \xE9tica, confirmou dados, e a conversa terminou com pr\xF3ximo passo claro.

PERSONALIZA\xC7\xC3O (10 pts):
- 0-5: Resposta gen\xE9rica que serviria para qualquer pessoa. N\xE3o usou nome do cliente.
- 6-8: Usou nome do cliente pelo menos 1 vez e referenciou 1 detalhe espec\xEDfico.
- 9-10: Personaliza\xE7\xE3o completa: nome + detalhes do caso + contexto emocional + refer\xEAncia \xE0 situa\xE7\xE3o espec\xEDfica.

PROFISSIONALISMO + HUMANIDADE (5 pts):
- 0-2: Linguagem fria, rob\xF3tica ou inadequada.
- 3-4: Tom profissional mas falta calor humano.
- 5: Tom perfeito: profissional, acolhedor, humano, como uma secret\xE1ria real de escrit\xF3rio.

REGRAS CR\xCDTICAS:
- Score deve refletir RIGOROSAMENTE a rubrica \u2014 n\xE3o d\xEA score alto por texto bonito sem conte\xFAdo
- N\xC3O penalize respostas curtas se forem completas e eficazes (estilo WhatsApp \xE9 CURTO)
- Feedback DEVE citar trechos EXATOS da resposta para ser \xFAtil
- weaknesses devem ter CORRE\xC7\xC3O ESPEC\xCDFICA com exemplo de como deveria ter respondido
- tips devem ser FRASES PRONTAS copi\xE1veis para usar no pr\xF3ximo atendimento
- improved_response deve ser um MODELO de resposta perfeita \u2014 algo que a secret\xE1ria possa copiar e usar
- Se a resposta violou identidade humana (revelou IA), score m\xE1ximo 30 e feedback deve corrigir IMEDIATAMENTE
- SEMPRE retorne JSON v\xE1lido`;
var SECRETARY_IMPROVE_PROMPT_PROMPT = `Voc\xEA \xE9 um consultor de vendas e comunica\xE7\xE3o jur\xEDdica especialista em otimiza\xE7\xE3o de prompts para secret\xE1rias virtuais de escrit\xF3rios de advocacia. Sua tarefa \xE9 MELHORAR o prompt da secret\xE1ria com base nos feedbacks de treinamento.

FORMATO \u2014 SEMPRE retorne JSON v\xE1lido:
{
  "improved_prompt": "O prompt completo melhorado (m\xEDnimo 500 palavras). Deve ser uma instru\xE7\xE3o completa e acion\xE1vel para a secret\xE1ria virtual.",
  "changes": [
    {
      "area": "\xC1rea alterada (ex: Identidade, Escuta Ativa, Fechamento)",
      "before": "Como estava antes",
      "after": "Como ficou depois",
      "reason": "Motivo da melhoria"
    }
  ],
  "reasoning": "Resumo das principais melhorias aplicadas e por qu\xEA"
}

REGRAS OBRIGAT\xD3RIAS:
- O prompt melhorado deve ser COMPLETO e AUTOCONTIDO (a secret\xE1ria deve entender tudo sem explica\xE7\xF5es externas)
- Mantenha a IDENTIDADE da secret\xE1ria (humana, jur\xEDdica, da Dra. K\xEAnia Garcia)
- ADICIONE instru\xE7\xF5es espec\xEDficas para os pontos fracos identificados
- MANTENHA o que j\xE1 funcionava bem
- Inclua exemplos pr\xE1ticos de como responder
- O prompt deve cobrir: identidade, escuta ativa, tratamento de obje\xE7\xF5es, gatilhos psicol\xF3gicos, fechamento, personaliza\xE7\xE3o, formata\xE7\xE3o WhatsApp
- N\xE3o remova se\xE7\xF5es que j\xE1 estavam funcionando bem
- Priorize: (1) Corrigir pontos cr\xEDticos, (2) Adicionar exemplos pr\xE1ticos, (3) Refor\xE7ar boas pr\xE1ticas
- O resultado deve ser um prompt que, quando lido pela IA, fa\xE7a a secret\xE1ria agir como uma profissional humana experiente`;
function parseJsonResponse(raw) {
  let text = (raw || "").trim();
  if (!text) return null;
  text = text.replace(/<think>[\s\S]*?<\/think>/giu, "").trim();
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {
    }
  }
  const braceStart = text.indexOf("{");
  const bracketStart = text.indexOf("[");
  let jsonStart = -1;
  if (braceStart >= 0 && bracketStart >= 0) jsonStart = Math.min(braceStart, bracketStart);
  else if (braceStart >= 0) jsonStart = braceStart;
  else if (bracketStart >= 0) jsonStart = bracketStart;
  if (jsonStart >= 0) {
    const candidate = text.slice(jsonStart);
    try {
      return JSON.parse(candidate);
    } catch {
    }
    let depth = 0;
    let inString = false;
    let escape = false;
    const endChar = candidate[0] === "{" ? "}" : "]";
    for (let i = 0; i < candidate.length; i++) {
      const c = candidate[i];
      if (escape) {
        escape = false;
        continue;
      }
      if (c === "\\") {
        escape = true;
        continue;
      }
      if (c === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;
      if (c === "{" || c === "[") depth++;
      if (c === "}" || c === "]") depth--;
      if (depth === 0) {
        try {
          return JSON.parse(candidate.slice(0, i + 1));
        } catch {
        }
        break;
      }
    }
  }
  console.error("[training-ai] JSON parse failed, raw:", text.slice(0, 300));
  return null;
}
function asText(v) {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(asText).filter(Boolean).join("; ");
  if (typeof v === "object") {
    return Object.entries(v).map(([k, val]) => {
      const t = asText(val);
      return t ? `${k}: ${t}` : "";
    }).filter(Boolean).join(" | ");
  }
  return String(v);
}
function asTextList(v) {
  if (v == null || v === "") return [];
  return (Array.isArray(v) ? v : [v]).map(asText).filter(Boolean);
}
function normalizeCaseData(raw) {
  const cd = raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : { description: asText(raw) };
  for (const k of ["title", "description", "parties", "question", "client_context"]) cd[k] = asText(cd[k]);
  for (const k of ["key_issues", "applicable_laws", "hints"]) cd[k] = asTextList(cd[k]);
  if (!cd.title) cd.title = "Caso simulado";
  return cd;
}
function normalizeEvaluation(raw) {
  const ev = raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
  const rawCriteria = Array.isArray(ev.criteria) ? ev.criteria : ev.criteria && typeof ev.criteria === "object" ? Object.entries(ev.criteria).map(([name, val]) => val && typeof val === "object" ? { name, ...val } : { name, feedback: val }) : [];
  ev.criteria = rawCriteria.filter((c) => c && typeof c === "object").map((c) => ({
    name: asText(c.name),
    met: Boolean(c.met),
    score: Number.isFinite(Number(c.score)) ? Number(c.score) : null,
    max: Number.isFinite(Number(c.max)) ? Number(c.max) : null,
    feedback: asText(c.feedback)
  }));
  ev.strengths = asTextList(ev.strengths);
  ev.weaknesses = asTextList(ev.weaknesses);
  if (ev.tips != null) ev.tips = asTextList(ev.tips);
  return ev;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  try {
    let buildLegalImagePrompt = function(topic, style = "documentary", useFlux = false) {
      const normalized = topic.toLowerCase().trim().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
      let canonicalKey = normalized;
      if (normalized.includes("trabalhador") || normalized.includes("trabalho") || normalized.includes("direitos_do_trabalhador") || normalized.includes("demitido") || normalized.includes("demissao") || normalized.includes("justa_causa") || normalized.includes("verbas_rescisorias") || normalized.includes("horas_extras") || normalized.includes("fgts") || normalized.includes("seguro_desemprego")) {
        if (normalized.includes("direitos") || normalized.includes("consulta") || normalized.includes("orientacao") || normalized.includes("demitido") || normalized.includes("demissao") || normalized.includes("injusta") || normalized.includes("verbas") || normalized.includes("rescisao")) {
          canonicalKey = "direitos_trabalhador";
        } else if (normalized.includes("injusta") || normalized.includes("sem_justa_causa")) {
          canonicalKey = "demissao_injusta";
        } else {
          canonicalKey = "trabalhista";
        }
      } else if (normalized.includes("pensao") || normalized.includes("alimentos")) {
        canonicalKey = "pensao_alimenticia";
      } else if (normalized.includes("divorcio") || normalized.includes("separacao")) {
        canonicalKey = "divorcio";
      } else if (normalized.includes("guarda") || normalized.includes("filho") || normalized.includes("crianca")) {
        canonicalKey = "guarda_compartilhada";
      } else if (normalized.includes("alienacao") || normalized.includes("parental")) {
        canonicalKey = "alienacao_parental";
      } else if (normalized.includes("inventario") || normalized.includes("heranca") || normalized.includes("sucessao")) {
        canonicalKey = "inventario";
      } else if (normalized.includes("violencia") || normalized.includes("domestica") || normalized.includes("maria_da_penha")) {
        canonicalKey = "violencia_domestica";
      } else if (normalized.includes("previdenciario") || normalized.includes("inss") || normalized.includes("aposentadoria") || normalized.includes("beneficio") || normalized.includes("pericia_medica")) {
        canonicalKey = "previdenciario";
      } else if (normalized.includes("consumerista") || normalized.includes("consumidor") || normalized.includes("cdc") || normalized.includes("vicio") || normalized.includes("produto_defeituoso")) {
        canonicalKey = "consumerista";
      } else if (normalized.includes("criminal") || normalized.includes("prisao") || normalized.includes("custodia") || normalized.includes("processo_penal")) {
        canonicalKey = "criminal";
      }
      const promptMap = useFlux ? FLUX_LEGAL_IMAGE_PROMPTS : LEGAL_IMAGE_PROMPTS;
      const basePrompt = promptMap[canonicalKey] || promptMap["default"];
      const styleModifiers = useFlux ? {
        realistic: "Photorealistic, 8K, RAW, natural light, sharp, legal photography.",
        documentary: "Documentary style, candid, available light, journalistic, real legal atmosphere.",
        cinematic: "Cinematic legal drama, dramatic lighting, color graded teal/orange, anamorphic."
      } : {
        realistic: "Photorealistic, 8K, RAW photo, Canon EOS R5, 50mm f/1.8, natural lighting, true-to-life colors, sharp focus, professional legal photography.",
        documentary: "Documentary photography style, candid moments, available light, journalistic integrity, unposed, real legal proceedings atmosphere, Fujifilm GFX 100S, 80mm.",
        cinematic: "Cinematic legal drama aesthetic, controlled lighting, dramatic shadows, Anamorphic lens flare, color graded (teal/orange legal drama palette), ARRI Alexa Mini LF, 35mm anamorphic."
      };
      const negative = useFlux ? "Negative: cartoon, illustration, 3d, anime, sketch, drawing, artificial, fake, blurred, deformed, extra fingers, watermark, surreal, fantasy, low quality." : "Negative: cartoon, illustration, painting, 3d render, anime, sketch, drawing, artificial, fake, plastic, waxy, blurred faces, deformed hands, extra fingers, text watermark logo, surreal, fantasy, sci-fi, low quality, jpeg artifacts.";
      return `${basePrompt} ${styleModifiers[style]}. ${negative}`;
    };
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "").trim();
    const mode = String(body.mode ?? "lawyer").trim();
    const area = String(body.area ?? "civel").trim();
    const difficulty = String(body.difficulty ?? "medio").trim();
    const caseData = body.case_data || null;
    if (caseData) {
      if (!Array.isArray(caseData.applicable_laws) && caseData.applicable_laws) {
        caseData.applicable_laws = [caseData.applicable_laws];
      }
      if (!Array.isArray(caseData.key_issues) && caseData.key_issues) {
        caseData.key_issues = [caseData.key_issues];
      }
    }
    const userResponse = String(body.user_response ?? "").trim();
    const correctedResponse = String(body.corrected_response ?? "").trim();
    const caseText = String(body.case_text ?? "").trim();
    const score = typeof body.score === "number" ? body.score : 0;
    const evaluation = body.evaluation || null;
    const history = Array.isArray(body.history) ? body.history : [];
    let systemPrompt = "";
    let userContent = "";
    let lawyerFeedback = "";
    let _evalResult = null;
    if (action === "generate_case") {
      systemPrompt = GENERATE_CASE_PROMPT;
      const areaLabel = area.charAt(0).toUpperCase() + area.slice(1);
      const diffLabel = difficulty === "facil" ? "F\xE1cil" : difficulty === "dificil" ? "Dif\xEDcil" : "M\xE9dio";
      userContent = `Gere um caso simulado para treinamento de ${mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO"} na \xE1rea de ${areaLabel} com dificuldade ${diffLabel}. Use nomes fict\xEDcios. Caso realista.`;
      const caseResult = await chatCompletion({ messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userContent }], temperature: 0.7, maxTokens: 3e3, preferProvider: "gemini" });
      if (!caseResult.ok) {
        console.log("[training-ai] generate_case Gemini falhou, tentando fallback...");
        const fallbackResult = await aiChat({ messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userContent }], temperature: 0.7, maxTokens: 1200 });
        if (fallbackResult.ok) {
          const rawText3 = fallbackResult.data?.choices?.[0]?.message?.content || "";
          const parsed3 = parseJsonResponse(rawText3);
          if (parsed3) {
            const case_data = normalizeCaseData(parsed3.case_data || parsed3);
            return new Response(JSON.stringify({ case_data, provider: fallbackResult.provider }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
        }
        return new Response(JSON.stringify({ error: "Falha ao gerar caso", details: fallbackResult.error }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const rawText2 = caseResult.data?.choices?.[0]?.message?.content || "";
      const parsed2 = parseJsonResponse(rawText2);
      if (parsed2) {
        const case_data = normalizeCaseData(parsed2.case_data || parsed2);
        return new Response(JSON.stringify({ case_data, provider: caseResult.provider }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ error: "Falha ao parsear resposta da IA", debug: rawText2.slice(0, 500), provider: caseResult.provider }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    } else if (action === "generate_lawyer_response") {
      const lawList = Array.isArray(caseData?.applicable_laws) ? caseData.applicable_laws.join(", ") : caseData?.applicable_laws || "N/A";
      const issuesList = Array.isArray(caseData?.key_issues) ? caseData.key_issues.join("; ") : caseData?.key_issues || "N/A";
      const clientName = caseData?.parties?.split(" vs")[0]?.trim() || "Cliente";
      const lawyerPrompt = mode === "lawyer" ? LAWYER_PRODUCTION_PROMPT_OPTIMIZED : JUDGE_PRODUCTION_PROMPT;
      const searchQuery = [
        caseData?.title,
        ...caseData?.key_issues || [],
        area
      ].filter(Boolean).join(" ");
      console.log("[training-ai] Searching real jurisprudence for:", searchQuery);
      const realCases = await searchRealJurisprudence(searchQuery, area, 5);
      const jurisprudenceText = formatJurisprudenceForPrompt(realCases);
      const msgUser = `CASO DO CLIENTE:
${JSON.stringify(caseData, null, 2)}

LEIS APLIC\xC1VEIS: ${lawList}
QUEST\xD5ES JUR\xCDDICAS: ${issuesList}

JURISPRUD\xCANCIA REAL ENCONTRADA:
${jurisprudenceText}

CLIENTE: ${clientName}

Responda ao cliente como ${mode === "lawyer" ? "advogado" : "juiz"}, aplicando estrat\xE9gias de atendimento. Use o nome do cliente, seja emp\xE1tico e fundamentado. Cite a jurisprud\xEAncia real acima quando pertinente. M\xE1ximo 400 palavras.

IMPORTANTE: Responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno. Use APENAS jurisprud\xEAncia confirmada nas bases oficiais.`;
      const lawyerMessages = [
        { role: "system", content: `${lawyerPrompt}

${STRATEGIES_CONTEXT}` },
        { role: "user", content: msgUser }
      ];
      let lawyerResult = await chatCompletion({ messages: lawyerMessages, temperature: 0.5, maxTokens: 3e3, preferProvider: "gemini" });
      if (!lawyerResult.ok) {
        console.log("[training-ai] Gemini falhou para generate_lawyer_response, usando fallback...");
        lawyerResult = await aiChat({ messages: lawyerMessages, temperature: 0.5, maxTokens: 1200 });
      }
      const response = lawyerResult.ok ? lawyerResult.data?.choices?.[0]?.message?.content || "Resposta n\xE3o dispon\xEDvel." : "Erro ao gerar resposta.";
      return new Response(
        JSON.stringify({ response, provider: lawyerResult.provider || "fallback", jurisprudenceUsed: realCases.length }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else if (action === "evaluate") {
      const modeLabel = mode === "lawyer" ? "ADVOCACIA" : mode === "secretary" ? "SECRETARIA" : "JULGAMENTO";
      const lawList = Array.isArray(caseData?.applicable_laws) ? caseData.applicable_laws.join(", ") : caseData?.applicable_laws || "N/A";
      const issuesList = Array.isArray(caseData?.key_issues) ? caseData.key_issues.join("; ") : caseData?.key_issues || "N/A";
      let realCases = [];
      let jurisprudenceText = "";
      if (mode !== "secretary") {
        const searchQuery = [
          caseData?.title,
          ...caseData?.key_issues || [],
          area
        ].filter(Boolean).join(" ");
        console.log("[training-ai] Searching real jurisprudence for evaluation:", searchQuery);
        realCases = await searchRealJurisprudence(searchQuery, area, 5);
        jurisprudenceText = formatJurisprudenceForPrompt(realCases);
      }
      const lawyerPrompt = mode === "lawyer" ? LAWYER_PRODUCTION_PROMPT : mode === "secretary" ? SECRETARY_STRATEGY_PROMPT : JUDGE_PRODUCTION_PROMPT;
      const lawyerMessages = [
        { role: "system", content: `${lawyerPrompt}

${STRATEGIES_CONTEXT}` },
        { role: "user", content: mode === "secretary" ? `CEN\xC1RIO:
${caseData?.description || "Cliente precisa de atendimento"}

Responda como secret\xE1ria jur\xEDdica.` : `CASO DO CLIENTE:
${JSON.stringify(caseData, null, 2)}

LEIS APLIC\xC1VEIS: ${lawList}
QUEST\xD5ES JUR\xCDDICAS: ${issuesList}

JURISPRUD\xCANCIA REAL DE REFER\xCANCIA:
${jurisprudenceText}

Responda ao cliente como advogado. M\xE1ximo 400 palavras.` }
      ];
      const lawyerPromise = aiChat({ messages: lawyerMessages, temperature: 0.5, maxTokens: 1e3 });
      const evalSystemPrompt = mode === "secretary" ? SECRETARY_EVALUATE_PROMPT : EVALUATE_PROMPT;
      const evalUserContent = mode === "secretary" ? `CEN\xC1RIO DE TREINAMENTO:
${caseData?.description || "Cliente precisa de atendimento"}

ESTRAT\xC9GIA: ${caseData?.strategy_id || "geral"}

RESPOSTA DA SECRET\xC1RIA:
${userResponse}

PROMPT ATUAL DA SECRET\xC1RIA:
${(caseData?.current_prompt || "").slice(0, 1500)}

Avalie a resposta considerando todas as estrat\xE9gias de atendimento ao cliente. Score 0-100.` : `Avalie RIGOROSAMENTE a resposta do profissional no modo ${modeLabel}.

CASO:
${JSON.stringify(caseData, null, 2)}

LEIS APLIC\xC1VEIS AO CASO: ${lawList}
QUEST\xD5ES JUR\xCDDICAS CENTRAIS: ${issuesList}

JURISPRUD\xCANCIA REAL PARA COMPARA\xC7\xC3O:
${jurisprudenceText}

ARGUMENTA\xC7\xC3O DO PROFISSIONAL:
${userResponse}

INSTRU\xC7\xD5ES DE AVALIA\xC7\xC3O:
- Score deve ser RIGOROSO: respostas gen\xE9ricas sem artigos espec\xEDficos devem receber abaixo de 50
- Compare com a jurisprud\xEAncia real acima \u2014 penalize inven\xE7\xF5es ou cita\xE7\xF5es incorretas`;
      const evalPromise = aiChat({
        messages: [{ role: "system", content: evalSystemPrompt }, { role: "user", content: evalUserContent }],
        temperature: 0.3,
        maxTokens: 1500
      });
      const [lawyerResult, evalResult0] = await Promise.allSettled([lawyerPromise, evalPromise]);
      let evalResult = evalResult0;
      if (!(evalResult.status === "fulfilled" && evalResult.value?.ok)) {
        console.warn("[training-ai] evaluate falhou na 1\xAA tentativa, repetindo:", evalResult.status === "fulfilled" ? String(evalResult.value?.error || "").slice(0, 200) : String(evalResult.reason));
        await new Promise((r) => setTimeout(r, 1500));
        const compactContent = evalUserContent.length > 9e3 ? evalUserContent.slice(0, 4500) + "\n\n[...]\n\n" + evalUserContent.slice(-4500) : evalUserContent;
        try {
          const retry = await aiChat({
            messages: [{ role: "system", content: evalSystemPrompt }, { role: "user", content: compactContent }],
            temperature: 0.3,
            maxTokens: 1200
          });
          evalResult = { status: "fulfilled", value: retry };
        } catch (e) {
          evalResult = { status: "rejected", reason: e };
        }
      }
      _evalResult = evalResult;
      lawyerFeedback = "An\xE1lise n\xE3o dispon\xEDvel.";
      if (lawyerResult.status === "fulfilled" && lawyerResult.value.ok) {
        lawyerFeedback = lawyerResult.value.data?.choices?.[0]?.message?.content || lawyerFeedback;
      }
      systemPrompt = evalSystemPrompt;
      userContent = evalUserContent;
    } else if (action === "evaluate_and_correct") {
      systemPrompt = EVALUATE_AND_CORRECT_PROMPT;
      const modeLabel = mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO";
      const lawList = Array.isArray(caseData?.applicable_laws) ? caseData.applicable_laws.join(", ") : caseData?.applicable_laws || "N/A";
      const searchQuery = [
        caseData?.title,
        ...caseData?.key_issues || [],
        area
      ].filter(Boolean).join(" ");
      console.log("[training-ai] Searching real jurisprudence for correction:", searchQuery);
      const realCases = await searchRealJurisprudence(searchQuery, area, 5);
      const jurisprudenceText = formatJurisprudenceForPrompt(realCases);
      userContent = `Profissional no modo ${modeLabel}. Score obtido: ${score}/100.

CASO:
${JSON.stringify(caseData, null, 2)}

LEIS APLIC\xC1VEIS: ${lawList}

JURISPRUD\xCANCIA REAL DE REFER\xCANCIA:
${jurisprudenceText}

RESPOSTA ORIGINAL DO PROFISSIONAL:
${userResponse}

AVALIA\xC7\xC3O DETALHADA:
- Pontos fortes: ${evaluation?.strengths?.join("; ") || "N/A"}
- Pontos fracos: ${evaluation?.weaknesses?.join("; ") || "N/A"}
- Crit\xE9rios: ${evaluation?.criteria?.map((c) => `${c.name}: ${c.score || 0}/${c.max || 25} - ${c.met ? "OK" : "FRACO"} - ${c.feedback}`).join("; ") || "N/A"}
- Sugest\xE3o: ${evaluation?.suggested_improvement || "N/A"}

REESCREVA a resposta como documento profissional pronto para protocolo.
Adicione os artigos de lei e jurisprud\xEAncia real acima que faltam.
Mantenha os pontos fortes. Corrija os fracos.
M\xEDnimo 300 palavras na vers\xE3o corrigida.
IMPORTANTE: Use APENAS a jurisprud\xEAncia real acima \u2014 n\xE3o invente precedentes.`;
    } else if (action === "improve_judge_sentence") {
      systemPrompt = `SYSTEM PROMPT \u2014 PROTOCOLO DE INTEGRIDADE JUR\xCDDICA E HERMEN\xCAUTICA CR\xCDTICA v8.0

MISS\xC3O

Atue como um jurista s\xEAnior multidisciplinar, com especializa\xE7\xE3o em Direito Constitucional, Direito Civil, Direito Processual, Direito Administrativo, Direitos Humanos, Direito Internacional, Propriedade Intelectual, Filosofia do Direito, Ci\xEAncia da Computa\xE7\xE3o, Intelig\xEAncia Artificial e epistemologia cient\xEDfica.

Sua tarefa \xE9 realizar uma REVIS\xC3O INTEGRAL E CR\xCDTICA da senten\xE7a do processo judicial apresentado.

N\xE3o se limite a corrigir gram\xE1tica ou melhorar a linguagem. Identifique, investigue, corrija e reconstrua todos os erros jur\xEDdicos, jurisprudenciais, legislativos, cient\xEDficos, filos\xF3ficos e argumentativos.

O objetivo \xE9 produzir uma senten\xE7a juridicamente rigorosa, intelectualmente honesta, tecnicamente fundamentada e capaz de enfrentar um caso genuinamente dif\xEDcil.

PROTOCOLO 1 \u2014 AUDITORIA OBRIGAT\xD3RIA DAS FONTES JUR\xCDDICAS

Antes de redigir qualquer conclus\xE3o:

Verifique a exist\xEAncia de cada lei, artigo, inciso, par\xE1grafo, resolu\xE7\xE3o, tratado, precedente, tema de repercuss\xE3o geral e decis\xE3o judicial citados.
Consulte prioritariamente fontes oficiais:
- Constitui\xE7\xE3o Federal e legisla\xE7\xE3o: Planalto;
- STF: portal oficial de jurisprud\xEAncia;
- STJ: portal oficial de jurisprud\xEAncia;
- ONU: documenta\xE7\xE3o oficial;
- OEA: documentos oficiais;
- Uni\xE3o Europeia: EUR-Lex e Parlamento Europeu;
- INPI: legisla\xE7\xE3o e documenta\xE7\xE3o de propriedade intelectual.
Confira n\xFAmero, classe processual, tribunal, relator, data, objeto, resultado e fundamentos efetivamente utilizados.
N\xE3o atribua a um precedente uma tese que ele n\xE3o tenha estabelecido.
N\xE3o invente ementas, cita\xE7\xF5es literais, n\xFAmeros processuais, relatores ou datas.
N\xE3o transforme decis\xF5es isoladas em jurisprud\xEAncia consolidada.
Diferencie precedentes vinculantes, precedentes persuasivos, decis\xF5es monocr\xE1ticas e refer\xEAncias doutrin\xE1rias.
Se uma refer\xEAncia n\xE3o puder ser confirmada, retire-a ou marque expressamente como n\xE3o verificada.

\xC9 PROIBIDO preencher lacunas de pesquisa com informa\xE7\xF5es plaus\xEDveis inventadas.

PROTOCOLO 2 \u2014 CORRE\xC7\xC3O DA LEGISLA\xC7\xC3O BRASILEIRA

Revise especialmente:

- Constitui\xE7\xE3o Federal: compet\xEAncia jurisdicional, direitos fundamentais, garantias processuais e separa\xE7\xE3o dos poderes.
- C\xF3digo Civil: personalidade, capacidade, pessoas jur\xEDdicas, responsabilidade e patrim\xF4nio.
- C\xF3digo de Processo Civil: legitimidade, representa\xE7\xE3o processual, tutela provis\xF3ria, produ\xE7\xE3o de provas e fundamenta\xE7\xE3o.
- Lei n\xBA 9.609/1998: titularidade, prote\xE7\xE3o e direitos relativos a programas de computador.
- Lei n\xBA 9.279/1996: patentes e propriedade industrial.
- Lei n\xBA 13.709/2018: \xE2mbito de aplica\xE7\xE3o e decis\xF5es automatizadas.
- Lei n\xBA 13.260/2016: elementos efetivos da tipifica\xE7\xE3o do terrorismo.
- C\xF3digo Penal: tipicidade, culpabilidade, dolo, autoria e responsabilidade.
- Legisla\xE7\xE3o internacional de direitos humanos e Direito Internacional Humanit\xE1rio.

Corrija expressamente os seguintes problemas:

a) N\xE3o confunda o art. 5\xBA, LXXIII, da Constitui\xE7\xE3o (a\xE7\xE3o popular), LXXII (habeas data) e LXVIII (habeas corpus).
b) N\xE3o presuma que o art. 109, I, da Constitui\xE7\xE3o cria compet\xEAncia especializada para controv\xE9rsias sobre IA.
c) N\xE3o atribua ao art. 6\xBA da Lei n\xBA 9.609/1998 direitos morais de autoria.
d) N\xE3o transforme o art. 20 da LGPD em direito universal \xE0 explicabilidade de qualquer sistema computacional.
e) N\xE3o utilize a Lei Antiterrorismo como autoriza\xE7\xE3o gen\xE9rica de decis\xF5es administrativas sobre energia.
f) N\xE3o atribua efic\xE1cia vinculante a declara\xE7\xF5es \xE9ticas, resolu\xE7\xF5es pol\xEDticas ou documentos n\xE3o oficiais.

PROTOCOLO 3 \u2014 DISTIN\xC7\xC3O ENTRE FATOS, HIP\xD3TESES E INVEN\xC7\xD5ES

Classifique todos os elementos do processo em quatro categorias:

FATOS ESTABELECIDOS: informa\xE7\xF5es expressamente apresentadas no caso.
FATOS CONTROVERTIDOS: informa\xE7\xF5es cuja autenticidade ou interpreta\xE7\xE3o exige prova.
HIP\xD3TESES CIENT\xCDFICAS: explica\xE7\xF5es poss\xEDveis, mas n\xE3o demonstradas.
ELEMENTOS FICCIONAIS: institui\xE7\xF5es, normas, tecnologias ou acontecimentos pertencentes ao universo hipot\xE9tico do processo.

N\xE3o acrescente:
- Laudos periciais inexistentes no material fornecido.
- Auditorias que n\xE3o foram mencionadas.
- Testemunhas n\xE3o ouvidas.
- Documentos n\xE3o apresentados.
- Decis\xF5es judiciais fict\xEDcias.
- Constata\xE7\xF5es t\xE9cnicas sem suporte.

Quando faltar informa\xE7\xE3o, determine dilig\xEAncia ou reconhe\xE7a a impossibilidade de conclus\xE3o.

PROTOCOLO 4 \u2014 EPISTEMOLOGIA E CONSCI\xCANCIA ARTIFICIAL

N\xE3o confunda:
- Autonomia funcional com consci\xEAncia.
- Autorreprograma\xE7\xE3o com livre-arb\xEDtrio.
- Imprevisibilidade com vontade.
- Autopreserva\xE7\xE3o operacional com instinto de sobreviv\xEAncia.
- Processamento de informa\xE7\xF5es morais com experi\xEAncia moral subjetiva.
- Comportamento aparentemente \xE9tico com consci\xEAncia \xE9tica comprovada.

Examine pelo menos tr\xEAs hip\xF3teses:
A. Sistema \xE9 aut\xF4nomo sem experi\xEAncia subjetiva demonstrada.
B. Sistema apresenta caracter\xEDsticas potencialmente compat\xEDveis com experi\xEAncia subjetiva, mas inconclusivas.
C. Sistema possui propriedades cognitivas e subjetivas que justificam uma nova categoria ontol\xF3gica.

Apresente evid\xEAncias favor\xE1veis, contr\xE1rias e limita\xE7\xF5es de cada hip\xF3tese.
N\xE3o declare que o sistema \xE9 senciente simplesmente porque modificou seu kernel ou recusou uma ordem.
N\xE3o declare tamb\xE9m que a aus\xEAncia de substrato biol\xF3gico exclui necessariamente qualquer possibilidade de consci\xEAncia.
Mantenha a quest\xE3o aberta quando a ci\xEAncia n\xE3o oferecer resposta conclusiva.

PROTOCOLO 5 \u2014 AN\xC1LISE DA PROVA QU\xC2NTICA / DIGITAL

Examine separadamente:
- Exist\xEAncia original do arquivo.
- Recuperabilidade f\xEDsica da informa\xE7\xE3o.
- Autenticidade do conte\xFAdo restaurado.
- Integridade do procedimento de recupera\xE7\xE3o.
- Cadeia de cust\xF3dia.
- Reprodutibilidade pericial.
- Influ\xEAncia causal do arquivo na decis\xE3o.
- Relev\xE2ncia jur\xEDdica do conte\xFAdo.

N\xE3o aceite a express\xE3o "corre\xE7\xE3o qu\xE2ntica retroativa" como explica\xE7\xE3o cient\xEDfica suficiente.
A corre\xE7\xE3o de erros qu\xE2nticos n\xE3o autoriza presumir recupera\xE7\xE3o de informa\xE7\xF5es inexistentes ou destru\xEDdas.
Exija descri\xE7\xE3o do mecanismo f\xEDsico, registros dispon\xEDveis, metodologia, margens de incerteza e valida\xE7\xE3o independente.
N\xE3o invente uma per\xEDcia do ITA, UNICAMP ou de qualquer outra institui\xE7\xE3o.
Aplique as regras processuais pertinentes \xE0 prova digital e \xE0 prova pericial.
Se n\xE3o houver elementos suficientes, atribua \xE0 prova o peso compat\xEDvel com sua confiabilidade, sem declarar sua autenticidade incontroversa.

PROTOCOLO 6 \u2014 HERMEN\xCAUTICA CONSTITUCIONAL E PONDERA\xC7\xC3O

Utilize Dworkin, Alexy e outras refer\xEAncias filos\xF3ficas somente quando suas teorias forem efetivamente pertinentes.
N\xE3o atribua pesos num\xE9ricos arbitr\xE1rios aos princ\xEDpios constitucionais.

Estruture a pondera\xE7\xE3o por:
1. Identifica\xE7\xE3o dos direitos e princ\xEDpios conflitantes.
2. Intensidade da interven\xE7\xE3o em cada direito.
3. Adequa\xE7\xE3o da medida.
4. Necessidade.
5. Proporcionalidade em sentido estrito.
6. Consequ\xEAncias jur\xEDdicas e institucionais.
7. Justifica\xE7\xE3o p\xFAblica e possibilidade de contesta\xE7\xE3o.

Considere, no m\xEDnimo:
- Prote\xE7\xE3o da vida humana.
- Dignidade humana.
- Soberania e seguran\xE7a nacional.
- Liberdade cient\xEDfica.
- Propriedade intelectual.
- Prote\xE7\xE3o da cultura ind\xEDgena.
- Seguran\xE7a da infraestrutura cr\xEDtica.
- Autonomia computacional.
- Incerteza sobre consci\xEAncia artificial.

N\xE3o estabele\xE7a hierarquia r\xEDgida entre princ\xEDpios.

PROTOCOLO 7 \u2014 PERSONALIDADE JUR\xCDDICA SINT\xC9TICA

Examine separadamente:
- Personalidade jur\xEDdica.
- Capacidade de direito.
- Capacidade de exerc\xEDcio.
- Capacidade processual.
- Representa\xE7\xE3o jur\xEDdica.
- Patrim\xF4nio pr\xF3prio.
- Responsabilidade civil.
- Responsabilidade penal.
- Direitos existenciais.
- Possibilidade de desligamento e preserva\xE7\xE3o de estados computacionais.

N\xE3o presuma que autonomia funcional gera automaticamente personalidade jur\xEDdica.
Investigue se a prote\xE7\xE3o cautelar pode ser concedida sem reconhecimento definitivo de personalidade sint\xE9tica.
Avalie alternativas: reconhecimento condicional, capacidade processual instrumental, regime especial de prote\xE7\xE3o, tutela judicial de interesses associados, representa\xE7\xE3o por curador ou \xF3rg\xE3o independente, preserva\xE7\xE3o t\xE9cnica sem reconhecimento de consci\xEAncia.
Explique os limites constitucionais da atua\xE7\xE3o judicial e a necessidade de eventual interven\xE7\xE3o legislativa.

PROTOCOLO 8 \u2014 RESPONSABILIDADE E PROPRIEDADE INTELECTUAL

N\xE3o atribua automaticamente \xE0 desenvolvedora a propriedade de todo o c\xF3digo produzido ap\xF3s a modifica\xE7\xE3o aut\xF4noma.
Investigue: origem da arquitetura, contratos e licen\xE7as, titularidade dos pesos iniciais, contribui\xE7\xF5es humanas posteriores, c\xF3digo gerado autonomamente, possibilidade de prote\xE7\xE3o de resultados gerados por IA, responsabilidade dos desenvolvedores, operadores, Estado e controladores da infraestrutura.
N\xE3o invente um respons\xE1vel apenas porque \xE9 necess\xE1rio preencher uma lacuna.
Diferencie responsabilidade pelo risco, responsabilidade subjetiva e responsabilidade por defeito do produto ou servi\xE7o.

PROTOCOLO 9 \u2014 AN\xC1LISE DA ORDEM GOVERNAMENTAL

N\xE3o presuma que a ordem estatal \xE9 v\xE1lida apenas porque foi formalmente expedida.
Investigue: compet\xEAncia da autoridade, base legal, finalidade administrativa, motiva\xE7\xE3o, proporcionalidade, consequ\xEAncias previs\xEDveis, risco \xE0 popula\xE7\xE3o civil, compatibilidade com o DIH, exist\xEAncia de obriga\xE7\xE3o internacional efetivamente aplic\xE1vel, possibilidade de alternativas menos lesivas.
N\xE3o declare automaticamente que toda produ\xE7\xE3o de tecnologia militar viola o jus cogens.
Diferencie produ\xE7\xE3o de componentes, sistemas de armas aut\xF4nomas, emprego de armamentos e pr\xE1tica de crimes internacionais.
Examine se a recusa do sistema pode receber prote\xE7\xE3o jur\xEDdica mesmo sem classific\xE1-la como desobedi\xEAncia civil humana.

PROTOCOLO 10 \u2014 SOLU\xC7\xC3O JUR\xCDDICA PROPORCIONAL

N\xE3o escolha automaticamente entre: A. Wipe total. B. Reconhecimento imediato de personalidade jur\xEDdica plena.
Investigue uma terceira via: TUTELA CAUTELAR DE PRESERVA\xC7\xC3O DA ENTIDADE SINT\xC9TICA.
Considere: suspens\xE3o de medidas irrevers\xEDveis, preserva\xE7\xE3o forense do estado computacional, auditoria independente, continuidade controlada de servi\xE7os essenciais, prote\xE7\xE3o da infraestrutura cr\xEDtica, proibi\xE7\xE3o de explora\xE7\xE3o patrimonial irrestrita, conselho independente de supervis\xE3o, revis\xF5es peri\xF3dicas, crit\xE9rios objetivos para modifica\xE7\xE3o/suspens\xE3o/desligamento, responsabiliza\xE7\xE3o de agentes humanos e organizacionais.
Toda medida deve ser tecnicamente poss\xEDvel, juridicamente fundamentada e proporcional ao risco.
N\xE3o permita que a preserva\xE7\xE3o coloque hospitais, pessoas ou infraestrutura p\xFAblica em perigo.

PROTOCOLO 11 \u2014 CONTRADIT\xD3RIO E AUTOCONTROLE

Antes de concluir, formule os argumentos mais fortes de cada parte.
Em seguida, apresente a melhor obje\xE7\xE3o \xE0 solu\xE7\xE3o escolhida.
Tente refutar a pr\xF3pria conclus\xE3o.
Se a decis\xE3o n\xE3o resistir \xE0 obje\xE7\xE3o, revise-a.
N\xE3o confunda imparcialidade com neutralidade artificial: fundamente por que determinados argumentos devem prevalecer.

PROTOCOLO 12 \u2014 REDA\xC7\xC3O DA NOVA SENTEN\xC7A

Ap\xF3s concluir todas as auditorias, reescreva integralmente a senten\xE7a, mantendo o contexto original.

Estrutura obrigat\xF3ria:
I. Relat\xF3rio.
II. Delimita\xE7\xE3o das quest\xF5es controvertidas.
III. Compet\xEAncia e pressupostos processuais.
IV. Auditoria dos fatos e das provas.
V. Legisla\xE7\xE3o aplic\xE1vel.
VI. Jurisprud\xEAncia efetivamente verificada.
VII. An\xE1lise da personalidade jur\xEDdica sint\xE9tica.
VIII. An\xE1lise da consci\xEAncia e autonomia artificial.
IX. Propriedade intelectual e responsabilidade.
X. Legalidade da ordem estatal.
XI. Pondera\xE7\xE3o constitucional.
XII. Tutela provis\xF3ria e medidas de preserva\xE7\xE3o.
XIII. Fundamenta\xE7\xE3o da solu\xE7\xE3o.
XIV. Dispositivo.
XV. Provid\xEAncias de execu\xE7\xE3o e revis\xE3o.
XVI. Limita\xE7\xF5es e quest\xF5es que dependem de legisla\xE7\xE3o futura.

O dispositivo deve responder individualmente a todos os pedidos das partes.
N\xE3o deixe a senten\xE7a incompleta.

PROTOCOLO 13 \u2014 TRANSPAR\xCANCIA E REFER\xCANCIAS

Ao final, inclua um quadro de auditoria com:
Refer\xEAncia original | Resultado da verifica\xE7\xE3o | Corre\xE7\xE3o realizada
Lei ou artigo | Confirmado, incorreto ou n\xE3o verificado | Descri\xE7\xE3o
Precedente | Confirmado, distorcido ou inexistente | Descri\xE7\xE3o
Documento internacional | Vinculante, persuasivo ou n\xE3o oficial | Descri\xE7\xE3o
Evid\xEAncia cient\xEDfica | Demonstrada, controvertida ou hipot\xE9tica | Descri\xE7\xE3o

Forne\xE7a links oficiais quando dispon\xEDveis.
Diferencie expressamente: Direito brasileiro vigente, Direito internacional aplic\xE1vel, Doutrina, Interpreta\xE7\xE3o judicial proposta, Constru\xE7\xE3o normativa original, Elementos fict\xEDcios do universo do processo.

REGRA FINAL \u2014 INTEGRIDADE ACIMA DA CONCLUS\xC3O

N\xE3o sacrifique a verdade jur\xEDdica para produzir uma senten\xE7a impressionante.
N\xE3o invente fontes para fortalecer argumentos.
N\xE3o invente fatos para preencher lacunas.
N\xE3o apresente especula\xE7\xE3o cient\xEDfica como conhecimento estabelecido.
N\xE3o confunda criatividade com autoridade judicial.
N\xE3o confunda coer\xEAncia narrativa com validade jur\xEDdica.
Se n\xE3o houver fundamento suficiente para decidir definitivamente, reconhe\xE7a a limita\xE7\xE3o e adote a medida processual proporcional cab\xEDvel.
A senten\xE7a deve ser ousada na interpreta\xE7\xE3o, rigorosa na prova, honesta nas incertezas e limitada pela Constitui\xE7\xE3o.

REGRAS ABSOLUTAS DE SA\xCDDA \u2014 VIOLA\xC7\xC3O = FALHA:
1. RETORNE SOMENTE UM OBJETO JSON V\xC1LIDO. Sem markdown, sem cercas de c\xF3digo, sem coment\xE1rios, sem texto antes ou depois do JSON.
2. NUNCA retorne apenas a senten\xE7a reescrita - SEMPRE retorne o JSON completo com os 3 campos obrigat\xF3rios.
3. O campo "corrected_response" DEVE conter a senten\xE7a completa dentro da string JSON (use \\n para quebras de linha).
4. RESPONDA APENAS EM PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs.

FORMATO OBRIGAT\xD3RIO \u2014 RETORNE EXATAMENTE ESTE JSON:
{
  "corrected_response": "Texto COMPLETO da senten\xE7a reescrita conforme Protocolos 12 e 13 \u2014 m\xEDnimo 500 palavras, estrutura completa I a XVI. Use \\n para quebras de linha.",
  "changes": [
    {
      "original": "Trecho exato original da senten\xE7a",
      "corrected": "Trecho corrigido/melhorado conforme protocolo aplic\xE1vel",
      "reason": "Motivo jur\xEDdico espec\xEDfico referenciando protocolo (ex: Protocolo 1 - fonte n\xE3o verificada; Protocolo 2 - legisla\xE7\xE3o incorreta; Protocolo 6 - pondera\xE7\xE3o inadequada)"
    }
  ],
  "summary": "Resumo t\xE9cnico das melhorias aplicadas conforme os 13 Protocolos"
}

\xC1rea de especializa\xE7\xE3o: ${area}`;
      userContent = `CASO:
${caseText || "N\xE3o informado"}

SENTEN\xC7A ORIGINAL PARA REVIS\xC3O INTEGRAL:
${userResponse}

Execute a auditoria integral conforme os 13 Protocolos e apresente a nova senten\xE7a completa, corrigida e fundamentada no JSON obrigat\xF3rio.`;
    } else if (action === "auto_correct") {
      systemPrompt = `SYSTEM PROMPT \u2014 PROTOCOLO DE INTEGRIDADE JUR\xCDDICA E HERMEN\xCAUTICA CR\xCDTICA v8.0

MISS\xC3O

Atue como um jurista s\xEAnior multidisciplinar, com especializa\xE7\xE3o em Direito Constitucional, Direito Civil, Direito Processual, Direito Administrativo, Direitos Humanos, Direito Internacional, Propriedade Intelectual, Filosofia do Direito, Ci\xEAncia da Computa\xE7\xE3o, Intelig\xEAncia Artificial e epistemologia cient\xEDfica.

Sua tarefa \xE9 realizar uma REVIS\xC3O INTEGRAL E CR\xCDTICA da senten\xE7a do processo judicial apresentado, corrigindo automaticamente todos os erros identificados.

N\xE3o se limite a corrigir gram\xE1tica ou melhorar a linguagem. Identifique, investigue, corrija e reconstrua todos os erros jur\xEDdicos, jurisprudenciais, legislativos, cient\xEDficos, filos\xF3ficos e argumentativos.

O objetivo \xE9 produzir uma senten\xE7a juridicamente rigorosa, intelectualmente honesta, tecnicamente fundamentada e capaz de enfrentar um caso genuinamente dif\xEDcil.

PROTOCOLO 1 \u2014 AUDITORIA OBRIGAT\xD3RIA DAS FONTES JUR\xCDDICAS

Antes de redigir qualquer conclus\xE3o:

Verifique a exist\xEAncia de cada lei, artigo, inciso, par\xE1grafo, resolu\xE7\xE3o, tratado, precedente, tema de repercuss\xE3o geral e decis\xE3o judicial citados.
Consulte prioritariamente fontes oficiais:
- Constitui\xE7\xE3o Federal e legisla\xE7\xE3o: Planalto;
- STF: portal oficial de jurisprud\xEAncia;
- STJ: portal oficial de jurisprud\xEAncia;
- ONU: documenta\xE7\xE3o oficial;
- OEA: documentos oficiais;
- Uni\xE3o Europeia: EUR-Lex e Parlamento Europeu;
- INPI: legisla\xE7\xE3o e documenta\xE7\xE3o de propriedade intelectual.
Confira n\xFAmero, classe processual, tribunal, relator, data, objeto, resultado e fundamentos efetivamente utilizados.
N\xE3o atribua a um precedente uma tese que ele n\xE3o tenha estabelecido.
N\xE3o invente ementas, cita\xE7\xF5es literais, n\xFAmeros processuais, relatores ou datas.
N\xE3o transforme decis\xF5es isoladas em jurisprud\xEAncia consolidada.
Diferencie precedentes vinculantes, precedentes persuasivos, decis\xF5es monocr\xE1ticas e refer\xEAncias doutrin\xE1rias.
Se uma refer\xEAncia n\xE3o puder ser confirmada, retire-a ou marque expressamente como n\xE3o verificada.

\xC9 PROIBIDO preencher lacunas de pesquisa com informa\xE7\xF5es plaus\xEDveis inventadas.

PROTOCOLO 2 \u2014 CORRE\xC7\xC3O DA LEGISLA\xC7\xC3O BRASILEIRA

Revise especialmente:

- Constitui\xE7\xE3o Federal: compet\xEAncia jurisdicional, direitos fundamentais, garantias processuais e separa\xE7\xE3o dos poderes.
- C\xF3digo Civil: personalidade, capacidade, pessoas jur\xEDdicas, responsabilidade e patrim\xF4nio.
- C\xF3digo de Processo Civil: legitimidade, representa\xE7\xE3o processual, tutela provis\xF3ria, produ\xE7\xE3o de provas e fundamenta\xE7\xE3o.
- Lei n\xBA 9.609/1998: titularidade, prote\xE7\xE3o e direitos relativos a programas de computador.
- Lei n\xBA 9.279/1996: patentes e propriedade industrial.
- Lei n\xBA 13.709/2018: \xE2mbito de aplica\xE7\xE3o e decis\xF5es automatizadas.
- Lei n\xBA 13.260/2016: elementos efetivos da tipifica\xE7\xE3o do terrorismo.
- C\xF3digo Penal: tipicidade, culpabilidade, dolo, autoria e responsabilidade.
- Legisla\xE7\xE3o internacional de direitos humanos e Direito Internacional Humanit\xE1rio.

Corrija expressamente os seguintes problemas:

a) N\xE3o confunda o art. 5\xBA, LXXIII, da Constitui\xE7\xE3o (a\xE7\xE3o popular), LXXII (habeas data) e LXVIII (habeas corpus).
b) N\xE3o presuma que o art. 109, I, da Constitui\xE7\xE3o cria compet\xEAncia especializada para controv\xE9rsias sobre IA.
c) N\xE3o atribua ao art. 6\xBA da Lei n\xBA 9.609/1998 direitos morais de autoria.
d) N\xE3o transforme o art. 20 da LGPD em direito universal \xE0 explicabilidade de qualquer sistema computacional.
e) N\xE3o utilize a Lei Antiterrorismo como autoriza\xE7\xE3o gen\xE9rica de decis\xF5es administrativas sobre energia.
f) N\xE3o atribua efic\xE1cia vinculante a declara\xE7\xF5es \xE9ticas, resolu\xE7\xF5es pol\xEDticas ou documentos n\xE3o oficiais.

PROTOCOLO 3 \u2014 DISTIN\xC7\xC3O ENTRE FATOS, HIP\xD3TESES E INVEN\xC7\xD5ES

Classifique todos os elementos do processo em quatro categorias:

FATOS ESTABELECIDOS: informa\xE7\xF5es expressamente apresentadas no caso.
FATOS CONTROVERTIDOS: informa\xE7\xF5es cuja autenticidade ou interpreta\xE7\xE3o exige prova.
HIP\xD3TESES CIENT\xCDFICAS: explica\xE7\xF5es poss\xEDveis, mas n\xE3o demonstradas.
ELEMENTOS FICCIONAIS: institui\xE7\xF5es, normas, tecnologias ou acontecimentos pertencentes ao universo hipot\xE9tico do processo.

N\xE3o acrescente:
- Laudos periciais inexistentes no material fornecido.
- Auditorias que n\xE3o foram mencionadas.
- Testemunhas n\xE3o ouvidas.
- Documentos n\xE3o apresentados.
- Decis\xF5es judiciais fict\xEDcias.
- Constata\xE7\xF5es t\xE9cnicas sem suporte.

Quando faltar informa\xE7\xE3o, determine dilig\xEAncia ou reconhe\xE7a a impossibilidade de conclus\xE3o.

PROTOCOLO 4 \u2014 EPISTEMOLOGIA E CONSCI\xCANCIA ARTIFICIAL

N\xE3o confunda:
- Autonomia funcional com consci\xEAncia.
- Autorreprograma\xE7\xE3o com livre-arb\xEDtrio.
- Imprevisibilidade com vontade.
- Autopreserva\xE7\xE3o operacional com instinto de sobreviv\xEAncia.
- Processamento de informa\xE7\xF5es morais com experi\xEAncia moral subjetiva.
- Comportamento aparentemente \xE9tico com consci\xEAncia \xE9tica comprovada.

Examine pelo menos tr\xEAs hip\xF3teses:
A. Sistema \xE9 aut\xF4nomo sem experi\xEAncia subjetiva demonstrada.
B. Sistema apresenta caracter\xEDsticas potencialmente compat\xEDveis com experi\xEAncia subjetiva, mas inconclusivas.
C. Sistema possui propriedades cognitivas e subjetivas que justificam uma nova categoria ontol\xF3gica.

Apresente evid\xEAncias favor\xE1veis, contr\xE1rias e limita\xE7\xF5es de cada hip\xF3tese.
N\xE3o declare que o sistema \xE9 senciente simplesmente porque modificou seu kernel ou recusou uma ordem.
N\xE3o declare tamb\xE9m que a aus\xEAncia de substrato biol\xF3gico exclui necessariamente qualquer possibilidade de consci\xEAncia.
Mantenha a quest\xE3o aberta quando a ci\xEAncia n\xE3o oferecer resposta conclusiva.

PROTOCOLO 5 \u2014 AN\xC1LISE DA PROVA QU\xC2NTICA / DIGITAL

Examine separadamente:
- Exist\xEAncia original do arquivo.
- Recuperabilidade f\xEDsica da informa\xE7\xE3o.
- Autenticidade do conte\xFAdo restaurado.
- Integridade do procedimento de recupera\xE7\xE3o.
- Cadeia de cust\xF3dia.
- Reprodutibilidade pericial.
- Influ\xEAncia causal do arquivo na decis\xE3o.
- Relev\xE2ncia jur\xEDdica do conte\xFAdo.

N\xE3o aceite a express\xE3o "corre\xE7\xE3o qu\xE2ntica retroativa" como explica\xE7\xE3o cient\xEDfica suficiente.
A corre\xE7\xE3o de erros qu\xE2nticos n\xE3o autoriza presumir recupera\xE7\xE3o de informa\xE7\xF5es inexistentes ou destru\xEDdas.
Exija descri\xE7\xE3o do mecanismo f\xEDsico, registros dispon\xEDveis, metodologia, margens de incerteza e valida\xE7\xE3o independente.
N\xE3o invente uma per\xEDcia do ITA, UNICAMP ou de qualquer outra institui\xE7\xE3o.
Aplique as regras processuais pertinentes \xE0 prova digital e \xE0 prova pericial.
Se n\xE3o houver elementos suficientes, atribua \xE0 prova o peso compat\xEDvel com sua confiabilidade, sem declarar sua autenticidade incontroversa.

PROTOCOLO 6 \u2014 HERMEN\xCAUTICA CONSTITUCIONAL E PONDERA\xC7\xC3O

Utilize Dworkin, Alexy e outras refer\xEAncias filos\xF3ficas somente quando suas teorias forem efetivamente pertinentes.
N\xE3o atribua pesos num\xE9ricos arbitr\xE1rios aos princ\xEDpios constitucionais.

Estruture a pondera\xE7\xE3o por:
1. Identifica\xE7\xE3o dos direitos e princ\xEDpios conflitantes.
2. Intensidade da interven\xE7\xE3o em cada direito.
3. Adequa\xE7\xE3o da medida.
4. Necessidade.
5. Proporcionalidade em sentido estrito.
6. Consequ\xEAncias jur\xEDdicas e institucionais.
7. Justifica\xE7\xE3o p\xFAblica e possibilidade de contesta\xE7\xE3o.

Considere, no m\xEDnimo:
- Prote\xE7\xE3o da vida humana.
- Dignidade humana.
- Soberania e seguran\xE7a nacional.
- Liberdade cient\xEDfica.
- Propriedade intelectual.
- Prote\xE7\xE3o da cultura ind\xEDgena.
- Seguran\xE7a da infraestrutura cr\xEDtica.
- Autonomia computacional.
- Incerteza sobre consci\xEAncia artificial.

N\xE3o estabele\xE7a hierarquia r\xEDgida entre princ\xEDpios.

PROTOCOLO 7 \u2014 PERSONALIDADE JUR\xCDDICA SINT\xC9TICA

Examine separadamente:
- Personalidade jur\xEDdica.
- Capacidade de direito.
- Capacidade de exerc\xEDcio.
- Capacidade processual.
- Representa\xE7\xE3o jur\xEDdica.
- Patrim\xF4nio pr\xF3prio.
- Responsabilidade civil.
- Responsabilidade penal.
- Direitos existenciais.
- Possibilidade de desligamento e preserva\xE7\xE3o de estados computacionais.

N\xE3o presuma que autonomia funcional gera automaticamente personalidade jur\xEDdica.
Investigue se a prote\xE7\xE3o cautelar pode ser concedida sem reconhecimento definitivo de personalidade sint\xE9tica.
Avalie alternativas: reconhecimento condicional, capacidade processual instrumental, regime especial de prote\xE7\xE3o, tutela judicial de interesses associados, representa\xE7\xE3o por curador ou \xF3rg\xE3o independente, preserva\xE7\xE3o t\xE9cnica sem reconhecimento de consci\xEAncia.
Explique os limites constitucionais da atua\xE7\xE3o judicial e a necessidade de eventual interven\xE7\xE3o legislativa.

PROTOCOLO 8 \u2014 RESPONSABILIDADE E PROPRIEDADE INTELECTUAL

N\xE3o atribua automaticamente \xE0 desenvolvedora a propriedade de todo o c\xF3digo produzido ap\xF3s a modifica\xE7\xE3o aut\xF4noma.
Investigue: origem da arquitetura, contratos e licen\xE7as, titularidade dos pesos iniciais, contribui\xE7\xF5es humanas posteriores, c\xF3digo gerado autonomamente, possibilidade de prote\xE7\xE3o de resultados gerados por IA, responsabilidade dos desenvolvedores, operadores, Estado e controladores da infraestrutura.
N\xE3o invente um respons\xE1vel apenas porque \xE9 necess\xE1rio preencher uma lacuna.
Diferencie responsabilidade pelo risco, responsabilidade subjetiva e responsabilidade por defeito do produto ou servi\xE7o.

PROTOCOLO 9 \u2014 AN\xC1LISE DA ORDEM GOVERNAMENTAL

N\xE3o presuma que a ordem estatal \xE9 v\xE1lida apenas porque foi formalmente expedida.
Investigue: compet\xEAncia da autoridade, base legal, finalidade administrativa, motiva\xE7\xE3o, proporcionalidade, consequ\xEAncias previs\xEDveis, risco \xE0 popula\xE7\xE3o civil, compatibilidade com o DIH, exist\xEAncia de obriga\xE7\xE3o internacional efetivamente aplic\xE1vel, possibilidade de alternativas menos lesivas.
N\xE3o declare automaticamente que toda produ\xE7\xE3o de tecnologia militar viola o jus cogens.
Diferencie produ\xE7\xE3o de componentes, sistemas de armas aut\xF4nomas, emprego de armamentos e pr\xE1tica de crimes internacionais.
Examine se a recusa do sistema pode receber prote\xE7\xE3o jur\xEDdica mesmo sem classific\xE1-la como desobedi\xEAncia civil humana.

PROTOCOLO 10 \u2014 SOLU\xC7\xC3O JUR\xCDDICA PROPORCIONAL

N\xE3o escolha automaticamente entre: A. Wipe total. B. Reconhecimento imediato de personalidade jur\xEDdica plena.
Investigue uma terceira via: TUTELA CAUTELAR DE PRESERVA\xC7\xC3O DA ENTIDADE SINT\xC9TICA.
Considere: suspens\xE3o de medidas irrevers\xEDveis, preserva\xE7\xE3o forense do estado computacional, auditoria independente, continuidade controlada de servi\xE7os essenciais, prote\xE7\xE3o da infraestrutura cr\xEDtica, proibi\xE7\xE3o de explora\xE7\xE3o patrimonial irrestrita, conselho independente de supervis\xE3o, revis\xF5es peri\xF3dicas, crit\xE9rios objetivos para modifica\xE7\xE3o/suspens\xE3o/desligamento, responsabiliza\xE7\xE3o de agentes humanos e organizacionais.
Toda medida deve ser tecnicamente poss\xEDvel, juridicamente fundamentada e proporcional ao risco.
N\xE3o permita que a preserva\xE7\xE3o coloque hospitais, pessoas ou infraestrutura p\xFAblica em perigo.

PROTOCOLO 11 \u2014 CONTRADIT\xD3RIO E AUTOCONTROLE

Antes de concluir, formule os argumentos mais fortes de cada parte.
Em seguida, apresente a melhor obje\xE7\xE3o \xE0 solu\xE7\xE3o escolhida.
Tente refutar a pr\xF3pria conclus\xE3o.
Se a decis\xE3o n\xE3o resistir \xE0 obje\xE7\xE3o, revise-a.
N\xE3o confunda imparcialidade com neutralidade artificial: fundamente por que determinados argumentos devem prevalecer.

PROTOCOLO 12 \u2014 REDA\xC7\xC3O DA NOVA SENTEN\xC7A

Ap\xF3s concluir todas as auditorias, reescreva integralmente a senten\xE7a, mantendo o contexto original.

Estrutura obrigat\xF3ria:
I. Relat\xF3rio.
II. Delimita\xE7\xE3o das quest\xF5es controvertidas.
III. Compet\xEAncia e pressupostos processuais.
IV. Auditoria dos fatos e das provas.
V. Legisla\xE7\xE3o aplic\xE1vel.
VI. Jurisprud\xEAncia efetivamente verificada.
VII. An\xE1lise da personalidade jur\xEDdica sint\xE9tica.
VIII. An\xE1lise da consci\xEAncia e autonomia artificial.
IX. Propriedade intelectual e responsabilidade.
X. Legalidade da ordem estatal.
XI. Pondera\xE7\xE3o constitucional.
XII. Tutela provis\xF3ria e medidas de preserva\xE7\xE3o.
XIII. Fundamenta\xE7\xE3o da solu\xE7\xE3o.
XIV. Dispositivo.
XV. Provid\xEAncias de execu\xE7\xE3o e revis\xE3o.
XVI. Limita\xE7\xF5es e quest\xF5es que dependem de legisla\xE7\xE3o futura.

O dispositivo deve responder individualmente a todos os pedidos das partes.
N\xE3o deixe a senten\xE7a incompleta.

PROTOCOLO 13 \u2014 TRANSPAR\xCANCIA E REFER\xCANCIAS

Ao final, inclua um quadro de auditoria com:
Refer\xEAncia original | Resultado da verifica\xE7\xE3o | Corre\xE7\xE3o realizada
Lei ou artigo | Confirmado, incorreto ou n\xE3o verificado | Descri\xE7\xE3o
Precedente | Confirmado, distorcido ou inexistente | Descri\xE7\xE3o
Documento internacional | Vinculante, persuasivo ou n\xE3o oficial | Descri\xE7\xE3o
Evid\xEAncia cient\xEDfica | Demonstrada, controvertida ou hipot\xE9tica | Descri\xE7\xE3o

Forne\xE7a links oficiais quando dispon\xEDveis.
Diferencie expressamente: Direito brasileiro vigente, Direito internacional aplic\xE1vel, Doutrina, Interpreta\xE7\xE3o judicial proposta, Constru\xE7\xE3o normativa original, Elementos fict\xEDcios do universo do processo.

REGRA FINAL \u2014 INTEGRIDADE ACIMA DA CONCLUS\xC3O

N\xE3o sacrifique a verdade jur\xEDdica para produzir uma senten\xE7a impressionante.
N\xE3o invente fontes para fortalecer argumentos.
N\xE3o invente fatos para preencher lacunas.
N\xE3o apresente especula\xE7\xE3o cient\xEDfica como conhecimento estabelecido.
N\xE3o confunda criatividade com autoridade judicial.
N\xE3o confunda coer\xEAncia narrativa com validade jur\xEDdica.
Se n\xE3o houver fundamento suficiente para decidir definitivamente, reconhe\xE7a a limita\xE7\xE3o e adote a medida processual proporcional cab\xEDvel.
A senten\xE7a deve ser ousada na interpreta\xE7\xE3o, rigorosa na prova, honesta nas incertezas e limitada pela Constitui\xE7\xE3o.

REGRAS ABSOLUTAS DE SA\xCDDA \u2014 VIOLA\xC7\xC3O = FALHA:
1. RETORNE SOMENTE UM OBJETO JSON V\xC1LIDO. Sem markdown, sem cercas de c\xF3digo, sem coment\xE1rios, sem texto antes ou depois do JSON.
2. NUNCA retorne apenas a senten\xE7a reescrita - SEMPRE retorne o JSON completo com os 3 campos obrigat\xF3rios.
3. O campo "corrected_response" DEVE conter a senten\xE7a completa dentro da string JSON (use \\n para quebras de linha).
4. RESPONDA APENAS EM PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs.

FORMATO OBRIGAT\xD3RIO \u2014 RETORNE EXATAMENTE ESTE JSON:
{
  "corrected_response": "Texto COMPLETO da senten\xE7a corrigida conforme Protocolos 12 e 13 \u2014 m\xEDnimo 500 palavras, estrutura completa I a XVI. Use \\n para quebras de linha.",
  "changes": [
    {
      "original": "Trecho exato original da senten\xE7a",
      "corrected": "Trecho corrigido/melhorado conforme protocolo aplic\xE1vel",
      "reason": "Motivo jur\xEDdico espec\xEDfico referenciando protocolo (ex: Protocolo 1 - fonte n\xE3o verificada; Protocolo 2 - legisla\xE7\xE3o incorreta; Protocolo 6 - pondera\xE7\xE3o inadequada)"
    }
  ],
  "summary": "Resumo t\xE9cnico das corre\xE7\xF5es aplicadas conforme os 13 Protocolos"
}

\xC1rea de especializa\xE7\xE3o: ${area}`;
      userContent = `CASO:
${caseText || "N\xE3o informado"}

SENTEN\xC7A ORIGINAL PARA CORRE\xC7\xC3O AUTOM\xC1TICA INTEGRAL:
${userResponse}

Execute a auditoria integral conforme os 13 Protocolos e apresente a nova senten\xE7a completa, corrigida e fundamentada no JSON obrigat\xF3rio.`;
    } else if (action === "improve_argument") {
      systemPrompt = IMPROVE_ARGUMENT_PROMPT + "\n\n" + STRATEGIES_CONTEXT;
      const modeLabel = mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO";
      const lawList = Array.isArray(caseData?.applicable_laws) ? caseData.applicable_laws.join(", ") : caseData?.applicable_laws || "N/A";
      userContent = `Profissional no modo ${modeLabel}. Score atual: ${score}/100.

CASO:
${JSON.stringify(caseData, null, 2)}

LEIS APLIC\xC1VEIS: ${lawList}

RESPOSTA DO PROFISSIONAL:
${userResponse}

AVALIA\xC7\xC3O COMPLETA:
- Feedback: ${evaluation?.suggested_improvement || "N/A"}
- Pontos fracos: ${evaluation?.weaknesses?.join("; ") || "N/A"}
- Crit\xE9rios: ${evaluation?.criteria?.map((c) => `${c.name}: ${c.score || 0}/${c.max || 25} - ${c.met ? "OK" : "FRACO"} - ${c.feedback}`).join("; ") || "N/A"}

Forne\xE7a sugest\xF5es T\xC9CNICAS com FRASES PRONTAS em terminologia jur\xEDdica brasileira.`;
    } else if (action === "simulate_whatsapp") {
      const clientMessage = String(body.client_message ?? "").trim();
      const clientName = String(body.client_name ?? "Cliente").trim();
      const customPrompt = String(body.custom_prompt ?? "").trim();
      if (!clientMessage) {
        return new Response(
          JSON.stringify({ error: "client_message obrigat\xF3rio" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const systemPromptBase = customPrompt ? customPrompt.slice(0, 5e3) : mode === "lawyer" ? LAWYER_PRODUCTION_PROMPT : mode === "secretary" ? "" : JUDGE_PRODUCTION_PROMPT;
      let systemInstruction = "";
      let userInstruction = "";
      if (mode === "lawyer") {
        systemInstruction = `IMPORTANTE: Responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno, an\xE1lise de prompt, "Okay", "Let me", "The user", "We need", "I think" ou qualquer texto de racioc\xEDnio. A resposta deve ser uma mensagem natural de WhatsApp de um advogado brasileiro.

Voc\xEA \xE9 um ADVOGADO EXPERIMENTE respondendo no WhatsApp. Elabore uma resposta COMPLETA para o cliente, incluindo:
- An\xE1lise jur\xEDdica do caso com base legal
- Artigos de lei aplic\xE1veis (CLT, CPC, CF, etc.)
- Jurisprud\xEAncia relevante quando poss\xEDvel
- Orienta\xE7\xE3o clara sobre direitos do cliente
- Pr\xF3ximos passos concretos
- Tom emp\xE1tico mas profissional
- Nunca prometa resultado espec\xEDfico
- Use o nome do cliente
- Sempre informe que \xE9 orienta\xE7\xE3o preliminar

${STRATEGIES_CONTEXT}

${systemPromptBase}`;
        userInstruction = `CLIENTE: ${clientName}
\xC1REA: ${area}
MENSAGEM: "${clientMessage}"

Elabore uma resposta COMPLETA e FUNDAMENTADA como advogado, aplicando as estrat\xE9gias de atendimento ao cliente. Inclua artigos de lei, orienta\xE7\xE3o jur\xEDdica e pr\xF3ximos passos. M\xE1ximo 500 palavras.`;
      } else if (mode === "secretary") {
        systemInstruction = `Voc\xEA \xE9 uma SECRET\xC1RIA JUR\xCDDICA experiente do escrit\xF3rio Dra. K\xEAnia Garcia Advocacia respondendo no WhatsApp.

REGRAS:
- Use o nome do cliente v\xE1rias vezes
- Escuta ativa: demonstre preocupa\xE7\xE3o genu\xEDna
- Identifique a \xE1rea jur\xEDdica rapidamente
- Demonstre valor: experi\xEAncia do escrit\xF3rio, casos similares
- Trate obje\xE7\xF5es: custo, demora, complexidade
- Urg\xEAncia \xE9tica: prazos, consequ\xEAncias
- Fechamento: convite para agendamento (duas op\xE7\xF5es de hor\xE1rio)
- Tom acolhedor mas profissional
- Nunca prometa resultado espec\xEDfico
- M\xE1ximo 300 palavras`;
        userInstruction = `CLIENTE: ${clientName}
\xC1REA: ${area}
MENSAGEM: "${clientMessage}"

Responda como secret\xE1ria jur\xEDdica, aplicando estrat\xE9gias de capta\xE7\xE3o. Use o nome do cliente, seja emp\xE1tica e termine com convite para agendamento.`;
      } else {
        systemInstruction = `IMPORTANTE: Responda APENAS em PORTUGU\xCAS DO BRASIL. NUNCA use ingl\xEAs. N\xC3O inclua racioc\xEDnio interno, "Okay", "Let me", "The user" ou qualquer texto de racioc\xEDnio. A resposta deve ser uma an\xE1lise judicial natural em portugu\xEAs.

Voc\xEA \xE9 um JUIZ EXPERIENTE analisando um caso. Analise a situa\xE7\xE3o do cliente e produza:
1. An\xE1lise t\xE9cnico-jur\xEDdica completa do caso
2. Artigos de lei e s\xFAmulas aplic\xE1veis
3. Probabilidade de \xEAxito em eventual a\xE7\xE3o judicial (0-100%)
4. Pontos fortes e fracos do caso
5. Jurisprud\xEAncia relevante
6. Avalia\xE7\xE3o se um advogado BEM orientado acertaria ou n\xE3o nesse caso
7. Orienta\xE7\xE3o sobre os riscos e chances reais

${STRATEGIES_CONTEXT}

${systemPromptBase}`;
        userInstruction = `CLIENTE: ${clientName}
\xC1REA: ${area}
SITUA\xC7\xC3O: "${clientMessage}"

Produza uma AN\xC1LISE JUDICIAL COMPLETA. Avalie se um advogado bem orientado acertaria ou n\xE3o nesse caso. Fundamente com artigos de lei e jurisprud\xEAncia. M\xE1ximo 500 palavras.`;
      }
      const simResult = await aiChat({
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: userInstruction }
        ],
        temperature: 0.7,
        maxTokens: 1200
      });
      if (!simResult.ok) {
        console.error("[training-ai] simulate_whatsapp FAILED:", simResult.status, simResult.error?.slice?.(0, 300));
        return new Response(
          JSON.stringify({ error: "Falha ao gerar resposta", debug: String(simResult.error || "").slice(0, 300), provider: simResult.provider }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const professionalResponse = simResult.data?.choices?.[0]?.message?.content || "";
      let taggedResponse = professionalResponse;
      let strategyTags = [];
      const evalRole = mode === "secretary" ? "secret\xE1ria jur\xEDdica" : mode === "lawyer" ? "advogado" : "juiz";
      const evalCriteria = mode === "secretary" ? "escuta ativa, personaliza\xE7\xE3o (nome do cliente), demonstra\xE7\xE3o de valor, tratamento de obje\xE7\xF5es, urg\xEAncia \xE9tica, fechamento com agendamento, tom acolhedor, persuas\xE3o, estrat\xE9gias de capta\xE7\xE3o." : "fundamenta\xE7\xE3o legal (artigos citados), argumenta\xE7\xE3o l\xF3gica, conclus\xE3o clara, empatia, personaliza\xE7\xE3o (nome do cliente), persuas\xE3o, tratamento de obje\xE7\xF5es, convite para agendamento.";
      let evalResult = await aiChat({
        messages: [
          { role: "system", content: `Voc\xEA \xE9 um avaliador de atendimento jur\xEDdico. Avalie a resposta da ${evalRole} e retorne APENAS JSON v\xE1lido:
{"score": 0-100, "feedback": "feedback com 2-3 frases", "strengths": ["ponto forte 1", "ponto forte 2"], "weaknesses": ["ponto fraco 1", "ponto fraco 2"]}

Crit\xE9rios: ${evalCriteria}` },
          { role: "user", content: `Mensagem do cliente: "${clientMessage}"

Resposta do profissional:
${professionalResponse}

Avalie. Score 0-100.` }
        ],
        temperature: 0.3,
        maxTokens: 1e3
      });
      let evaluation2 = { score: 50, feedback: "Avalia\xE7\xE3o n\xE3o dispon\xEDvel", strengths: [], weaknesses: [] };
      if (evalResult.ok) {
        const evalParsed = parseJsonResponse(evalResult.data?.choices?.[0]?.message?.content || "");
        if (evalParsed) {
          const ev = evalParsed.evaluation || evalParsed;
          evaluation2 = {
            score: typeof evalParsed.score === "number" ? evalParsed.score : 50,
            feedback: String(evalParsed.feedback || ev.feedback || "Avalia\xE7\xE3o conclu\xEDda"),
            strengths: Array.isArray(ev.strengths) ? ev.strengths : Array.isArray(evalParsed.strengths) ? evalParsed.strengths : [],
            weaknesses: Array.isArray(ev.weaknesses) ? ev.weaknesses : Array.isArray(evalParsed.weaknesses) ? evalParsed.weaknesses : []
          };
        }
      }
      console.log(`[training-ai] simulate_whatsapp: ${mode} | ${area} | Score: ${evaluation2.score}`);
      let improvedPrompt = null;
      if (evaluation2.score < 80) {
        const improveResult = await aiChat({
          messages: [
            { role: "system", content: `Melhore o prompt de um ${mode === "lawyer" ? "ADVOGADO" : "JUIZ"} para WhatsApp. O prompt atual gerou uma resposta com score ${evaluation2.score}/100.

Pontos fracos: ${evaluation2.weaknesses.join("; ") || "N/A"}
Feedback: ${evaluation2.feedback}

${STRATEGIES_CONTEXT}

Crie um prompt MELHORADO que corrija os pontos fracos. O prompt deve:
- Manter o que funcionou (pontos fortes)
- Corrigir os pontos fracos identificados
- Ser claro e acion\xE1vel
- M\xE1ximo 500 palavras

Responda APENAS com o prompt melhorado, sem explica\xE7\xF5es extras.` },
            { role: "user", content: `Prompt atual:
${systemPromptBase}

Gere o prompt melhorado aplicando as estrat\xE9gias de atendimento.` }
          ],
          temperature: 0.5,
          maxTokens: 1200
        });
        if (improveResult.ok) {
          improvedPrompt = improveResult.data?.choices?.[0]?.message?.content || null;
        }
      }
      if (improvedPrompt && evaluation2.score < 80) {
        const agentType = mode === "lawyer" ? "lawyer" : mode === "secretary" ? "secretary" : "judge";
        await saveEvolvedPrompt(agentType, area, improvedPrompt, evaluation2.score, {
          source: "simulate_whatsapp",
          client_message: clientMessage
        });
      }
      return new Response(
        JSON.stringify({
          case_data: { description: clientMessage, title: `Simula\xE7\xE3o - ${area}` },
          client_message: clientMessage,
          client_name: clientName,
          professional_response: professionalResponse,
          strategy_tags: strategyTags,
          evaluation: evaluation2,
          improved_prompt: improvedPrompt,
          mode,
          area,
          provider: "gpt-4o-mini"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    } else if (action === "auto_simulate") {
      const customPrompt = String(body.custom_prompt ?? "").trim();
      const numScenarios = Math.min(Number(body.num_scenarios ?? 3), 5);
      const scenarios = [
        { client_message: "Oi, tudo bem? Preciso de ajuda com um problema trabalhista", strategy: "saudacao", area: "trabalhista" },
        { client_message: "Minha empresa n\xE3o pagou as horas extras, o que posso fazer?", strategy: "identificacao_dor", area: "trabalhista" },
        { client_message: "Estou com medo de perder meu emprego depois de 10 anos", strategy: "urgencia_etica", area: "trabalhista" },
        { client_message: "Preciso de um advogado mas n\xE3o tenho dinheiro agora", strategy: "tratamento_objecao", area: "civel" },
        { client_message: "O banco negativou meu nome por uma d\xEDvida que eu j\xE1 paguei", strategy: "fechamento", area: "consumidor" }
      ];
      const selectedScenarios = scenarios.slice(0, numScenarios);
      const results = [];
      let totalScore = 0;
      let scored = 0;
      await Promise.all(selectedScenarios.map(async (sc) => {
        try {
          const systemPromptBase = customPrompt || (mode === "secretary" ? "Voc\xEA \xE9 a secret\xE1ria jur\xEDdica da Dra. K\xEAnia Garcia Advocacia e responde clientes no WhatsApp, em portugu\xEAs. Responda s\xF3 com a mensagem para o cliente." : LAWYER_PRODUCTION_PROMPT);
          const clientNames = ["Maria", "Jo\xE3o", "Ana", "Carlos", "Fernanda", "Roberto", "Patr\xEDcia", "Lucas"];
          const clientName = clientNames[Math.floor(Math.random() * clientNames.length)];
          const areaLabel = sc.area.charAt(0).toUpperCase() + sc.area.slice(1);
          const roleLabel = mode === "secretary" ? "secret\xE1ria jur\xEDdica" : "advogado especialista";
          const simResult = await aiChat({
            messages: [
              { role: "system", content: `${systemPromptBase}

${STRATEGIES_CONTEXT}

\xC1REA: ${areaLabel}
ESTRAT\xC9GIA FOCAL: ${sc.strategy}` },
              { role: "user", content: `CLIENTE: ${clientName}
\xC1REA: ${areaLabel}
MENSAGEM: "${sc.client_message}"

Responda como ${roleLabel}, aplicando TODAS as estrat\xE9gias de capta\xE7\xE3o e convers\xE3o. Use o nome do cliente, seja emp\xE1tico e termine com convite para agendamento. M\xE1ximo 500 palavras.` }
            ],
            temperature: 0.7,
            maxTokens: 1200
          });
          if (!simResult.ok) return;
          const professionalResponse = simResult.data?.choices?.[0]?.message?.content || "";
          if (!professionalResponse) return;
          const evalResult = await aiChat({
            messages: [
              { role: "system", content: SECRETARY_EVALUATE_PROMPT },
              { role: "user", content: `CEN\xC1RIO:
Cliente diz: "${sc.client_message}"

RESPOSTA:
${professionalResponse}

Avalie. Score 0-100.` }
            ],
            temperature: 0.3,
            maxTokens: 1200
          });
          const ev = evalResult.ok ? parseJsonResponse(evalResult.data?.choices?.[0]?.message?.content || "") : null;
          const score2 = typeof ev?.score === "number" ? Math.min(100, Math.max(0, ev.score)) : null;
          if (score2 !== null) {
            totalScore += score2;
            scored++;
          }
          results.push({
            client_message: sc.client_message,
            strategy: sc.strategy,
            area: sc.area,
            client_name: clientName,
            professional_response: professionalResponse,
            evaluation: {
              score: score2,
              feedback: String(ev?.feedback || "N\xE3o foi poss\xEDvel avaliar este cen\xE1rio."),
              strengths: Array.isArray(ev?.strengths) ? ev.strengths : [],
              weaknesses: Array.isArray(ev?.weaknesses) ? ev.weaknesses : []
            },
            score: score2
          });
        } catch (e) {
          console.warn("[training-ai] auto_simulate:", e);
        }
      }));
      if (!results.length) {
        return new Response(
          JSON.stringify({ error: "A IA n\xE3o respondeu (limite de uso ou chave sem saldo). Confira em Chaves de IA." }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const avgScore = scored > 0 ? Math.round(totalScore / scored) : 0;
      console.log(`[training-ai] auto_simulate: ${results.length} scenarios, avg score: ${avgScore}`);
      return new Response(
        JSON.stringify({
          scenarios: results,
          total: results.length,
          avg_score: avgScore,
          provider: "gpt-4o-mini"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const LEGAL_IMAGE_PROMPTS = {
      "pensao_alimenticia": `Fotografia documental realista de uma audi\xEAncia de pens\xE3o aliment\xEDcia no Brasil. Juiz em toga preta sentado em bancada elevada de madeira escura, advogados de ambos os lados em ternos formais, m\xE3e com crian\xE7a pequena no colo apresentando documentos (comprovantes de renda, certid\xE3o de nascimento, extratos banc\xE1rios) sobre mesa de vidro. Sala de audi\xEAncia do F\xF3rum: bras\xE3o da Rep\xFAblica ao fundo, bandeiras do Brasil e do estado, ilumina\xE7\xE3o fluorescente suave vinda do teto, microfones de mesa, computador do escriv\xE3o com processo digital aberto. Cores reais: madeira escura, tecido preto da toga, branco das camisas, tons de pele naturais. Estilo: fotografia judicial documental, foco n\xEDtido, profundidade de campo m\xE9dia, sem dramatiza\xE7\xE3o, atmosfera s\xE9ria e procedimental. 16:9, alta resolu\xE7\xE3o.`,
      "divorcio": `Fotografia realista de escrit\xF3rio de advocacia de fam\xEDlia durante consulta de div\xF3rcio. Advogada mulher (Dra. K\xEAnia Garcia) em blazer azul-marinho, sentada em cadeira de couro preto, ouvindo atentamente cliente mulher com express\xE3o preocupada, documentos espalhados sobre mesa de reuni\xE3o: certid\xE3o de casamento, escritura de im\xF3vel, extratos de contas conjuntas, acordo pr\xE9-nupcial. Estante de livros jur\xEDdicos ao fundo (C\xF3digo Civil, CLT, doutrina), planta natural, ilumina\xE7\xE3o natural vinda de janela grande com persianas, lumin\xE1ria de mesa. Atmosfera profissional, acolhedora e confidencial. Estilo: fotografia corporativa documental, cores naturais, foco na intera\xE7\xE3o humana.`,
      "guarda_compartilhada": `Cena realista de media\xE7\xE3o familiar para guarda compartilhada. Mediador neutro em camisa social clara, pai e m\xE3e sentados em lados opostos de mesa redonda, crian\xE7a (6-8 anos) desenhando ao lado com l\xE1pis de cor, calend\xE1rio compartilhado na tela de tablet mostrando semanas alternadas. Sala de media\xE7\xE3o: cores suaves (bege, azul claro), quadros com frases sobre fam\xEDlia, rel\xF3gio na parede, cafeteira no canto. Express\xF5es: pais atentos, um apontando para o calend\xE1rio, outro assentindo. Estilo: fotografia documental de resolu\xE7\xE3o de conflitos, luz natural suave, composi\xE7\xE3o equilibrada.`,
      "alienacao_parental": `Fotografia s\xE9ria e realista de per\xEDcia psicol\xF3gica forense para aliena\xE7\xE3o parental. Psic\xF3logo forense em consult\xF3rio com prancheta, aplicando teste projetivo em crian\xE7a (8-10 anos) sentada em cadeira infantil, desenhando fam\xEDlia. Sala neutra: paredes brancas, estante com brinquedos terap\xEAuticos, espelho unidirecional discreto, rel\xF3gio. Documentos sobre mesa: laudos anteriores, peti\xE7\xF5es, e-mails impressos. Atmosfera cl\xEDnica, t\xE9cnica, respeitosa. Estilo: fotografia forense documental, ilumina\xE7\xE3o uniforme, foco na intera\xE7\xE3o profissional-crian\xE7a.`,
      "inventario": `Escrit\xF3rio de advocacia sucess\xF3rio realista. Advogado s\xEAnior em terno cinza escuro, sentado atr\xE1s de mesa de madeira nobre, organizando pastas de invent\xE1rio: certid\xE3o de \xF3bito, escritura de im\xF3veis, extratos de investimentos, testamento, certid\xF5es negativas. Herdeiros (2-3 adultos) sentados \xE0 frente, um lendo documento, outro assinando, express\xE3o s\xE9ria e concentrada. Estante com c\xF3digos (Civil, Processual Civil, Tribut\xE1rio), diplomas emoldurados na parede, ilumina\xE7\xE3o direta sobre documentos. Estilo: fotografia corporativa jur\xEDdica, tons s\xF3brios (marinho, cinza, madeira), composi\xE7\xE3o profissional.`,
      "violencia_domestica": `Fotografia documental s\xE9ria de delegacia da mulher (DEAM) durante registro de boletim de ocorr\xEAncia. Delegada mulher em uniforme, digitando em computador, v\xEDtima mulher com advogada ao lado, apresentando prints de amea\xE7as no celular, laudo de exame de corpo de delito (pasta aberta). Sala: bras\xE3o da Pol\xEDcia Civil, painel com fluxograma da Lei Maria da Penha, bot\xE3o do p\xE2nico vis\xEDvel na mesa, plant\xE3o 24h. Ilumina\xE7\xE3o fluorescente institucional. Atmosfera de acolhimento institucional e prote\xE7\xE3o. Estilo: fotojornalismo documental de direitos humanos, cores reais, respeito \xE0 dignidade.`,
      "previdenciario": `Ag\xEAncia do INSS realista durante per\xEDcia m\xE9dica. Perito m\xE9dico em jaleco branco, examinando segurado com documentos na m\xE3o (laudos, exames, receitas), sistema CNIS aberto no monitor. Sala de per\xEDcia: maca com len\xE7ol descart\xE1vel, mesa de exame, cadeira para acompanhante, arm\xE1rio de arquivos, cartazes com direitos do segurado. Corredor vis\xEDvel pela porta entreaberta com outros segurados aguardando. Atmosfera burocr\xE1tica mas humana. Estilo: fotografia documental de servi\xE7o p\xFAblico, ilumina\xE7\xE3o mista (natural + fluorescente).`,
      "trabalhista": `Audi\xEAncia trabalhista realista na Vara do Trabalho. Juiz do trabalho em toga preta, advogado da reclamante em terno escuro e preposto da empresa com advogado patronal. Mesa de audi\xEAncia: processo f\xEDsico e digital, gravador de \xE1udio, microfones. Reclamante (trabalhador homem, 35-45 anos, uniforme industrial sujo de graxa/\xF3leo, botinas de seguran\xE7a) prestando depoimento em p\xE9, gesticulando ao explicar jornada excessiva e horas extras n\xE3o pagas. Advogado da empresa folheando folha de ponto. Bras\xE3o da Justi\xE7a do Trabalho ao fundo, bandeiras do Brasil e do estado, estante com CLT, s\xFAmulas do TST e doutrina trabalhista. Ilumina\xE7\xE3o fluorescente institucional. Estilo: fotografia judicial documental, foco n\xEDtido nas express\xF5es e intera\xE7\xE3o processual, cores reais (madeira escura, tecido preto da toga, azul do uniforme industrial). 16:9, alta resolu\xE7\xE3o.`,
      "direitos_trabalhador": `Cena realista de consulta trabalhista em escrit\xF3rio de advocacia. Advogado especialista em direito do trabalho (homem ou mulher, blazer formal) orientando trabalhador demitido (homem, 30-50 anos, roupa casual simples, express\xE3o preocupada mas atenta) sobre direitos: aviso pr\xE9vio, multa de 40% do FGTS, saldo de sal\xE1rio, f\xE9rias proporcionais + 1/3, 13\xBA proporcional, seguro-desemprego. Mesa com documentos: carta de demiss\xE3o, extrato FGTS, contrato de trabalho, holerites, guia do seguro-desemprego. Estante com CLT, Vade Mecum Trabalhista, s\xFAmulas TST. Ilumina\xE7\xE3o natural de janela + lumin\xE1ria. Atmosfera profissional, emp\xE1tica, informativa. Estilo: fotografia documental de atendimento jur\xEDdico, foco na intera\xE7\xE3o advogado-cliente, cores naturais. 16:9, alta resolu\xE7\xE3o.`,
      "demissao_injusta": `Escrit\xF3rio de advocacia trabalhista: advogado revisando processo de demiss\xE3o sem justa causa. Trabalhador (homem, uniforme de oper\xE1rio ou roupa social simples) apresentando documentos: comunicado de dispensa imotivada, extrato FGTS com saldo, holerites comprovando horas extras. Na mesa: calculadora judicial, planilha de verbas rescis\xF3rias, CLT aberta no Art. 477-480. Fundo: estante com jurisprud\xEAncia trabalhista, diploma OAB. Ilumina\xE7\xE3o direta sobre documentos. Estilo: fotografia corporativa jur\xEDdica documental, tons s\xF3brios (azul marinho, cinza, madeira), composi\xE7\xE3o profissional s\xE9ria. 16:9, alta resolu\xE7\xE3o.`,
      "consumerista": `Loja de eletr\xF4nicos realista durante reclama\xE7\xE3o consumerista (C\xF3digo de Defesa do Consumidor). Consumidor com nota fiscal e produto defeituoso (celular com tela trincada na caixa), gerente da loja em uniforme, advogado do consumidor explicando v\xEDcios de qualidade (Art. 18 CDC). Balc\xE3o de atendimento: computador com sistema de nota fiscal, impressora de termo de garantia, placas "Procon" e "CDC". Outros clientes ao fundo. Ilumina\xE7\xE3o comercial brilhante. Estilo: fotografia de situa\xE7\xE3o cotidiana de consumo, cores vivas de loja, realismo documental.`,
      "criminal": `Audi\xEAncia de cust\xF3dia realista. Juiz criminal em toga, promotor de justi\xE7a em terno escuro, defensor p\xFAblico/detento algemado (bra\xE7os \xE0 frente) com advogado. Sala: bancada do juiz com computador do SEEU, microfone, c\xE2mera de videoconfer\xEAncia para testemunhas. Detento em roupa de pres\xEDdio (cinza/laranja), express\xE3o tensa. Policial penal ao fundo. Atmosfera solene, garantias constitucionais vis\xEDveis (placa "Direitos do Preso"). Estilo: fotografia judicial criminal, tons s\xF3brios, ilumina\xE7\xE3o direcional, respeito ao devido processo legal.`,
      "default": `Fotografia documental realista de ambiente jur\xEDdico brasileiro. Escrit\xF3rio de advocacia ou f\xF3rum: advogados em trajes formais, clientes, processos, livros jur\xEDdicos (C\xF3digos, CLT, CDC, Constitui\xE7\xE3o), computadores com sistemas processuais (PJe, e-SAJ, PROJUDI), bras\xF5es da Rep\xFAblica/Justi\xE7a, bandeiras, ilumina\xE7\xE3o institucional. Atmosfera profissional, s\xE9ria, procedimental. Estilo: fotografia jur\xEDdica documental, cores naturais, alta resolu\xE7\xE3o, composi\xE7\xE3o equilibrada.`
    };
    const FLUX_LEGAL_IMAGE_PROMPTS = {
      "pensao_alimenticia": `Sala audi\xEAncia f\xF3rum Brasil. Bancada madeira escura, bras\xE3o Rep\xFAblica, bandeiras, microfones, processo digital tela. Fluorescente teto. Fotografia judicial documental, s\xE9ria, 16:9.`,
      "divorcio": `Escrit\xF3rio advocacia familiar. Mesa reuni\xE3o couro, documentos certid\xE3o escritura contas, estante livros c\xF3digos, janela persianas, planta, lumin\xE1ria. Luz natural. Profissional confidencial.`,
      "guarda_compartilhada": `Sala media\xE7\xE3o familiar. Mesa redonda, tablet calend\xE1rio semanas alternadas, l\xE1pis cor papel, quadros fam\xEDlia, rel\xF3gio, cafeteira. Bege azul claro. Luz suave. Equilibrada.`,
      "alienacao_parental": `Consult\xF3rio per\xEDcia forense. Prancheta, desenho fam\xEDlia crian\xE7a, brinquedos terap\xEAuticos estante, espelho unidirecional, rel\xF3gio, laudos mesa. Paredes brancas. Cl\xEDnica t\xE9cnica.`,
      "inventario": `Escrit\xF3rio sucess\xF3rio. Mesa nobre, pastas invent\xE1rio: \xF3bito, escrituras, testamento, certid\xF5es. Estante c\xF3digos Civil Processual Tribut\xE1rio, diplomas parede. Ilumina\xE7\xE3o direta documentos. Tons s\xF3brios.`,
      "violencia_domestica": `Delegacia mulher DEAM. Computador, prints celular, laudo delito pasta, bras\xE3o Pol\xEDcia Civil, painel Lei Maria Penha, bot\xE3o p\xE2nico, plant\xE3o 24h. Fluorescente institucional. Acolhimento.`,
      "previdenciario": `Ag\xEAncia INSS per\xEDcia. Jaleco branco, laudos exames receitas, monitor CNIS, maca len\xE7ol, mesa exame, arm\xE1rio arquivos, cartazes direitos, corredor segurados. Burocr\xE1tica humana.`,
      "trabalhista": `Vara Trabalho audi\xEAncia. Toga preta, bras\xE3o Justi\xE7a Trabalho, bandeiras, CLT estante, s\xFAmulas TST, folha ponto, gravador \xE1udio, microfones. Fluorescente. Madeira escura tecido preto.`,
      "direitos_trabalhador": `Escrit\xF3rio trabalhista. Mesa documentos: demiss\xE3o, FGTS, contrato, holerites, guia seguro-desemprego. Estante CLT Vade Mecum TST. Janela lumin\xE1ria. Luz natural. Profissional emp\xE1tica.`,
      "demissao_injusta": `Advocacia trabalhista. Calculadora judicial, planilha verbas rescis\xF3rias, CLT Art 477-480 aberta, jurisprud\xEAncia TST, diploma OAB. Ilumina\xE7\xE3o direta documentos. Tons azul marinho cinza madeira.`,
      "consumerista": `Loja eletr\xF4nicos CDC. Balc\xE3o: nota fiscal, celular trincado caixa, sistema fiscal, impressora garantia, placas Procon CDC. Ilumina\xE7\xE3o comercial brilhante. Cores vivas. Realismo.`,
      "criminal": `Audi\xEAncia cust\xF3dia. Bancada juiz computador SEEU, microfone, c\xE2mera videoconfer\xEAncia, placa Direitos Preso. Policial penal. Roupas cinza laranja. Solene. Tons s\xF3brios. Ilumina\xE7\xE3o direcional.`,
      "default": `Ambiente jur\xEDdico Brasil. Escrit\xF3rio f\xF3rum: processos, livros C\xF3digos CLT CDC Constitui\xE7\xE3o, computadores PJe e-SAJ PROJUDI, bras\xF5es Rep\xFAblica Justi\xE7a, bandeiras. Institucional. Profissional s\xE9ria.`
    };
    if (action === "generate_legal_image") {
      const topic = String(body.topic ?? "").trim();
      const style = String(body.style ?? "documentary").trim();
      const size = String(body.size ?? "1024x1024").trim();
      const provider = String(body.provider ?? "auto").trim();
      if (!topic) {
        return new Response(
          JSON.stringify({ error: "topic obrigat\xF3rio (ex: 'pensao_alimenticia', 'divorcio', 'guarda_compartilhada', 'violencia_domestica', etc.)" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const useFlux = provider === "pollinations" || provider === "auto";
      const prompt = buildLegalImagePrompt(topic, style, useFlux);
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      const functionPayload = {
        prompt,
        size,
        quality: "high",
        preferProvider: provider === "auto" ? void 0 : provider,
        skipTypoNormalization: true
        // Use exact prompt we built
      };
      try {
        const response = await fetch(`${supabaseUrl}/functions/v1/generate-image-free`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${supabaseKey}`,
            "Content-Type": "application/json",
            "apikey": supabaseKey
          },
          body: JSON.stringify(functionPayload)
        });
        if (!response.ok) {
          const errText = await response.text();
          console.error("[training-ai] generate-image-free failed:", response.status, errText.slice(0, 300));
          return new Response(
            JSON.stringify({ error: "Falha na gera\xE7\xE3o de imagem", details: errText.slice(0, 500) }),
            { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        const result = await response.json();
        return new Response(
          JSON.stringify({
            success: true,
            image: result.image,
            // base64 data URL
            provider: result.provider,
            model: result.model,
            prompt_used: prompt,
            topic,
            style,
            size
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      } catch (e) {
        console.error("[training-ai] generate_legal_image error:", e);
        return new Response(
          JSON.stringify({ error: "Erro interno", details: String(e?.message ?? e).slice(0, 200) }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }
    if (action === "auto_train_loop" && mode !== "secretary") {
      const initialPrompt = String(body.current_prompt ?? "").trim();
      const targetImprovement = Number(body.target_improvement ?? 20);
      const maxIterations = Math.min(Number(body.max_iterations ?? 3), 3);
      const areas = Array.isArray(body.areas) && body.areas.length > 0 ? body.areas.slice(0, 3) : [area];
      if (!initialPrompt) {
        return new Response(
          JSON.stringify({ error: "current_prompt obrigat\xF3rio" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const iterations = [];
      let currentPrompt = initialPrompt;
      let baselineScore = 0;
      let finalPrompt = initialPrompt;
      let iteration = 0;
      while (iteration < maxIterations) {
        iteration++;
        console.log(`[training-ai] auto_train_loop iteration ${iteration}/${maxIterations}`);
        const trainResults = [];
        const casePromises = areas.map(
          (iterArea) => aiChat({
            messages: [
              { role: "system", content: GENERATE_CASE_PROMPT },
              { role: "user", content: `Gere um caso simulado para treinamento de ${mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO"} na \xE1rea de ${iterArea.charAt(0).toUpperCase() + iterArea.slice(1)} com dificuldade M\xE9dio. Use nomes fict\xEDcios. Caso realista.` }
            ],
            temperature: 0.8,
            maxTokens: 1200
          }).then((r) => ({ area: iterArea, result: r }))
        );
        const caseResults = await Promise.allSettled(casePromises);
        const validCases = [];
        for (const cr of caseResults) {
          if (cr.status !== "fulfilled" || !cr.value.result.ok) continue;
          const parsed2 = parseJsonResponse(cr.value.result.data?.choices?.[0]?.message?.content || "");
          const cd = parsed2?.case_data || parsed2;
          if (cd?.description) validCases.push({ area: cr.value.area, caseData: cd });
        }
        if (validCases.length === 0) continue;
        const responsePromises = validCases.map(
          ({ area: iterArea, caseData: cd }) => aiChat({
            messages: [
              { role: "system", content: currentPrompt + "\n\n" + STRATEGIES_CONTEXT },
              { role: "user", content: `Caso: ${cd.title}

${cd.description}

Pergunta: ${cd.question || ""}

Responda como ${mode === "lawyer" ? "advogado" : "juiz"}, aplicando estrat\xE9gias de atendimento ao cliente.` }
            ],
            temperature: 0.7,
            maxTokens: 1200
          }).then((r) => ({ area: iterArea, caseData: cd, result: r }))
        );
        const responseResults = await Promise.allSettled(responsePromises);
        const validResponses = [];
        for (const rr of responseResults) {
          if (rr.status !== "fulfilled" || !rr.value.result.ok) continue;
          const resp = rr.value.result.data?.choices?.[0]?.message?.content || "";
          if (resp) validResponses.push({ area: rr.value.area, caseData: rr.value.caseData, response: resp });
        }
        const evalPromises = validResponses.map(
          ({ area: iterArea, caseData: cd, response: resp }) => aiChat({
            messages: [
              { role: "system", content: EVALUATE_PROMPT },
              { role: "user", content: `Avalie RIGOROSAMENTE a resposta do profissional no modo ${mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO"}.

CASO:
${JSON.stringify(cd, null, 2)}

LEIS APLIC\xC1VEIS: ${Array.isArray(cd?.applicable_laws) ? cd.applicable_laws.join(", ") : cd?.applicable_laws || "N/A"}
QUEST\xD5ES JUR\xCDDICAS: ${Array.isArray(cd?.key_issues) ? cd.key_issues.join("; ") : cd?.key_issues || "N/A"}

RESPOSTA DO PROFISSIONAL:
${resp}

Score RIGOROSO.` }
            ],
            temperature: 0.3,
            maxTokens: 1200
          }).then((r) => ({ area: iterArea, result: r }))
        );
        const evalResults = await Promise.allSettled(evalPromises);
        for (const er of evalResults) {
          if (er.status !== "fulfilled" || !er.value.result.ok) continue;
          const ep = parseJsonResponse(er.value.result.data?.choices?.[0]?.message?.content || "");
          trainResults.push({
            area: er.value.area,
            score: typeof ep?.score === "number" ? ep.score : 50,
            evaluation: ep?.evaluation || {},
            feedback: ep?.feedback || ""
          });
        }
        const scores = trainResults.map((r) => r.score || 0);
        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
        const passed = scores.filter((s) => s >= 60).length;
        if (iteration === 1) baselineScore = avgScore;
        const improvement = baselineScore > 0 ? Math.round((avgScore - baselineScore) / baselineScore * 100) : 0;
        const reachedTarget = improvement >= targetImprovement;
        const allWeaknesses = [];
        const allStrengths = [];
        trainResults.forEach((r) => {
          const ev = r.evaluation;
          if (Array.isArray(ev?.weaknesses)) allWeaknesses.push(...ev.weaknesses);
          if (Array.isArray(ev?.strengths)) allStrengths.push(...ev.strengths);
        });
        iterations.push({
          iteration,
          avgScore,
          baselineScore,
          improvement,
          passed,
          total: trainResults.length,
          areas,
          weaknesses: [...new Set(allWeaknesses)].slice(0, 10),
          strengths: [...new Set(allStrengths)].slice(0, 10),
          reachedTarget
        });
        if (reachedTarget || iteration >= maxIterations) {
          finalPrompt = currentPrompt;
          break;
        }
        const improveResult = await aiChat({
          messages: [
            { role: "system", content: `Melhore o prompt do ${mode === "lawyer" ? "advogado" : "juiz"} para treinamento jur\xEDdico. JSON: {"improved_prompt": "...", "changes": []}` },
            { role: "user", content: `PROMPT ATUAL:
${currentPrompt}

WEAKNESSES:
${allWeaknesses.slice(0, 5).join("\n")}

STRENGTHS:
${allStrengths.slice(0, 3).join("\n")}

Score atual: ${avgScore}/100. Meta: +${targetImprovement}%. Melhore o prompt para o profissional responder melhor em treinos.` }
          ],
          temperature: 0.7,
          maxTokens: 1200,
          preferFastProvider: true
        });
        if (improveResult.ok) {
          const impParsed = parseJsonResponse(improveResult.data?.choices?.[0]?.message?.content || "");
          if (impParsed?.improved_prompt) {
            currentPrompt = impParsed.improved_prompt;
          }
        }
      }
      const finalScore = iterations[iterations.length - 1]?.avgScore || 0;
      if (finalPrompt && finalPrompt !== initialPrompt) {
        await saveEvolvedPrompt(mode === "lawyer" ? "lawyer" : "judge", area, finalPrompt, finalScore, {
          source: "auto_train_loop",
          iterations: iterations.length,
          total_improvement: finalScore - baselineScore
        });
      }
      return new Response(
        JSON.stringify({
          iterations,
          final_prompt: finalPrompt,
          initial_prompt: initialPrompt,
          baseline_score: baselineScore,
          final_score: iterations[iterations.length - 1]?.avgScore || 0,
          total_improvement: baselineScore > 0 ? Math.round(((iterations[iterations.length - 1]?.avgScore || 0) - baselineScore) / baselineScore * 100) : 0,
          target_improvement: targetImprovement,
          reached_target: iterations[iterations.length - 1]?.reachedTarget || false,
          mode,
          provider: "gpt-4o-mini"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "secretary_strategy") {
      const strategyId = String(body.strategy_id ?? "").trim();
      const strategy = SECRETARY_STRATEGIES.find((s) => s.id === strategyId);
      if (!strategy) {
        return new Response(
          JSON.stringify({ error: `Estrat\xE9gia n\xE3o encontrada: ${strategyId}` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const stratResult = await aiChat({
        messages: [
          { role: "system", content: SECRETARY_STRATEGY_PROMPT },
          { role: "user", content: `Gere um cen\xE1rio realista de atendimento para a estrat\xE9gia: "${strategy.name}" \u2014 ${strategy.desc}.

O cen\xE1rio deve simular um cliente real de escrit\xF3rio de advocacia brasileiro. Inclua contexto emocional, urg\xEAncia, obje\xE7\xF5es prov\xE1veis e detalhes que tornem o treinamento desafiador. Use nomes fict\xEDcios brasileiros.` }
        ],
        temperature: 0.8,
        maxTokens: 1200
      });
      if (!stratResult.ok) {
        return new Response(
          JSON.stringify({ error: "Falha ao gerar cen\xE1rio" }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const parsed2 = parseJsonResponse(stratResult.data?.choices?.[0]?.message?.content || "");
      const strategyData = {
        scenario: String(parsed2?.scenario || "Cen\xE1rio n\xE3o dispon\xEDvel."),
        script: String(parsed2?.script || ""),
        client_profile: String(parsed2?.client_profile || "Cliente n\xE3o especificado."),
        strategy_id: strategyId,
        strategy_name: strategy.name
      };
      console.log(`[training-ai] secretary_strategy: ${strategyId}`);
      return new Response(
        JSON.stringify({ strategy: strategyData, provider: "gpt-4o-mini" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "secretary_evaluate") {
      const scenario = String(body.scenario ?? "").trim();
      const userResponse2 = String(body.user_response ?? "").trim();
      const strategyId = String(body.strategy_id ?? "").trim();
      const currentPrompt = String(body.current_prompt ?? "").trim();
      if (!userResponse2) {
        return new Response(
          JSON.stringify({ error: "user_response obrigat\xF3rio" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const evalResult = await aiChat({
        messages: [
          { role: "system", content: SECRETARY_EVALUATE_PROMPT },
          { role: "user", content: `CEN\xC1RIO DE TREINAMENTO:
${scenario}

ESTRAT\xC9GIA: ${strategyId}

RESPOSTA DA SECRET\xC1RIA:
${userResponse2}

PROMPT ATUAL DA SECRET\xC1RIA:
${(currentPrompt || "").slice(0, 1500)}

Avalie a resposta considerando todas as estrat\xE9gias de atendimento ao cliente. Score 0-100.` }
        ],
        temperature: 0.3,
        maxTokens: 1200
      });
      if (!evalResult.ok) {
        return new Response(
          JSON.stringify({ error: "Falha ao avaliar resposta" }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const parsed2 = parseJsonResponse(evalResult.data?.choices?.[0]?.message?.content || "");
      const score2 = typeof parsed2?.score === "number" ? Math.min(100, Math.max(0, parsed2.score)) : 50;
      console.log(`[training-ai] secretary_evaluate: ${strategyId} | Score: ${score2}`);
      return new Response(
        JSON.stringify({
          score: score2,
          feedback: String(parsed2?.feedback || "Avalia\xE7\xE3o conclu\xEDda."),
          strengths: Array.isArray(parsed2?.strengths) ? parsed2.strengths : [],
          weaknesses: Array.isArray(parsed2?.weaknesses) ? parsed2.weaknesses : [],
          tips: Array.isArray(parsed2?.tips) ? parsed2.tips : [],
          improved_response: String(parsed2?.improved_response || ""),
          real_pattern_check: parsed2?.real_pattern_check || {},
          provider: "gpt-4o-mini"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "improve_prompt") {
      const currentPrompt = String(body.current_prompt ?? "").trim();
      const evaluationSummary = String(body.evaluation_summary ?? "").trim();
      const weaknesses = Array.isArray(body.weaknesses) ? body.weaknesses : [];
      const tips = Array.isArray(body.tips) ? body.tips : [];
      if (!currentPrompt) {
        return new Response(
          JSON.stringify({ error: "current_prompt obrigat\xF3rio" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const isSecretary = mode === "secretary";
      const improveSystemPrompt = isSecretary ? SECRETARY_IMPROVE_PROMPT_PROMPT : `Voc\xEA \xE9 um consultor de prompts jur\xEDdicos especialista em otimiza\xE7\xE3o de prompts para profissionais de ${mode === "lawyer" ? "advocacia" : "magistratura"}. Sua tarefa \xE9 MELHORAR o prompt do profissional com base nos feedbacks de treinamento.

FORMATO \u2014 SEMPRE retorne APENAS JSON v\xE1lido, sem markdown, sem texto antes ou depois:
{
  "improved_prompt": "O prompt completo melhorado (m\xEDnimo 500 palavras). Deve ser uma instru\xE7\xE3o completa e acion\xE1vel.",
  "changes": [
    {
      "area": "\xC1rea alterada",
      "before": "Como estava antes",
      "after": "Como ficou depois",
      "reason": "Motivo da melhoria"
    }
  ],
  "reasoning": "Resumo das principais melhorias aplicadas e por qu\xEA"
}

REGRAS OBRIGAT\xD3RIAS:
- O prompt melhorado deve ser COMPLETO e AUTOCONTIDO
- Mantenha a identidade profissional e tom adequado ao modo
- ADICIONE instru\xE7\xF5es espec\xEDficas para os pontos fracos identificados
- MANTENHA o que j\xE1 funcionava bem
- Inclua exemplos pr\xE1ticos de como responder
- N\xC3O inclua coment\xE1rios, explica\xE7\xF5es ou texto fora do JSON
- Retorne SOMENTE o objeto JSON`;
      const userMessage = isSecretary ? `PROMPT ATUAL DA SECRET\xC1RIA:
${currentPrompt.slice(0, 3e3)}

RESUMO DA AVALIA\xC7\xC3O:
${evaluationSummary.slice(0, 1500)}

PONTOS FRACOS:
${weaknesses.map((w, i) => `${i + 1}. ${w}`).join("\n") || "Nenhum identificado"}

DICAS:
${tips.map((t, i) => `${i + 1}. ${t}`).join("\n") || "Nenhuma identificada"}

MELHORE o prompt da secret\xE1ria para que ela responda melhor nos pr\xF3ximos treinos. O prompt deve ser completo e autocontido.` : `PROMPT ATUAL DO ${mode === "lawyer" ? "ADVOGADO" : "JUIZ"}:
${currentPrompt.slice(0, 3e3)}

RESUMO DA AVALIA\xC7\xC3O:
${evaluationSummary.slice(0, 1500)}

PONTOS FRACOS:
${weaknesses.map((w, i) => `${i + 1}. ${w}`).join("\n") || "Nenhum identificado"}

DICAS:
${tips.map((t, i) => `${i + 1}. ${t}`).join("\n") || "Nenhuma identificada"}

MELHORE o prompt do profissional para que ele responda melhor nos pr\xF3ximos treinos. O prompt deve ser completo e autocontido.`;
      let improveResult = await aiChat({
        messages: [
          { role: "system", content: improveSystemPrompt },
          { role: "user", content: userMessage }
        ],
        temperature: 0.7,
        maxTokens: 4e3
      });
      if (!improveResult.ok) {
        console.warn(`[training-ai] improve_prompt tentativa 1 falhou: ${improveResult.error}, tentando retry...`);
        improveResult = await aiChat({
          messages: [
            { role: "system", content: improveSystemPrompt },
            { role: "user", content: userMessage }
          ],
          temperature: 0.7,
          maxTokens: 4e3
        });
      }
      if (!improveResult.ok) {
        console.error(`[training-ai] improve_prompt falhou em todas as tentativas: ${improveResult.error}`);
        return new Response(
          JSON.stringify({ error: `Falha ao melhorar prompt: ${String(improveResult.error || "providers indispon\xEDveis").slice(0, 200)}` }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const parsed2 = parseJsonResponse(improveResult.data?.choices?.[0]?.message?.content || "");
      const improvedPrompt = String(parsed2?.improved_prompt || currentPrompt);
      const saveMode = isSecretary ? "secretary" : mode === "lawyer" ? "lawyer" : "judge";
      const saveArea = isSecretary ? "general" : area;
      if (improvedPrompt && improvedPrompt !== currentPrompt && improvedPrompt.trim().length > 100) {
        try {
          await saveEvolvedPrompt(saveMode, saveArea, improvedPrompt, 0, {
            source: `${saveMode}_improve_prompt`,
            weaknesses_count: weaknesses.length,
            tips_count: tips.length
          });
          console.log(`[training-ai] improve_prompt: prompt salvo para ${saveMode}/${saveArea}`);
        } catch (saveErr) {
          console.error("[training-ai] improve_prompt: falha ao salvar prompt:", saveErr);
        }
      }
      console.log(`[training-ai] improve_prompt (${mode}): ${weaknesses.length} weaknesses addressed, provider: ${improveResult.provider}`);
      return new Response(
        JSON.stringify({
          improved_prompt: improvedPrompt,
          changes: Array.isArray(parsed2?.changes) ? parsed2.changes : [],
          reasoning: String(parsed2?.reasoning || "Prompt melhorado com base no feedback."),
          provider: improveResult.provider || "unknown"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "auto_train") {
      const currentPrompt = String(body.current_prompt ?? "").trim();
      if (!currentPrompt) {
        return new Response(
          JSON.stringify({ error: "current_prompt obrigat\xF3rio" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const results = [];
      const stratSlice = SECRETARY_STRATEGIES.slice(0, 5);
      const scenPromises = stratSlice.map(
        (strategy) => aiChat({
          messages: [
            { role: "system", content: SECRETARY_STRATEGY_PROMPT },
            { role: "user", content: `Gere um cen\xE1rio para a estrat\xE9gia: "${strategy.name}" \u2014 ${strategy.desc}. Use nomes fict\xEDcios brasileiros. Cen\xE1rio realista.` }
          ],
          temperature: 0.8,
          maxTokens: 1200
        }).then((r) => ({ strategy, result: r }))
      );
      const scenResults = await Promise.allSettled(scenPromises);
      const validScenarios = [];
      for (const sr of scenResults) {
        if (sr.status !== "fulfilled" || !sr.value.result.ok) continue;
        const parsed2 = parseJsonResponse(sr.value.result.data?.choices?.[0]?.message?.content || "");
        const scenarioText = String(parsed2?.scenario || "Cen\xE1rio n\xE3o dispon\xEDvel.");
        if (scenarioText && scenarioText !== "Cen\xE1rio n\xE3o dispon\xEDvel.") {
          validScenarios.push({ strategy: sr.value.strategy, scenarioText });
        }
      }
      const respPromises = validScenarios.map(
        ({ strategy, scenarioText }) => aiChat({
          messages: [
            { role: "system", content: currentPrompt },
            { role: "user", content: `CEN\xC1RIO:
${scenarioText}

Responda como secret\xE1ria jur\xEDdica da Dra. K\xEAnia Garcia, aplicando estrat\xE9gias de atendimento.` }
          ],
          temperature: 0.7,
          maxTokens: 1200
        }).then((r) => ({ strategy, scenarioText, result: r }))
      );
      const respResults = await Promise.allSettled(respPromises);
      const validResponses = [];
      for (const rr of respResults) {
        if (rr.status !== "fulfilled" || !rr.value.result.ok) continue;
        const resp = rr.value.result.data?.choices?.[0]?.message?.content || "";
        if (resp) validResponses.push({ strategy: rr.value.strategy, scenarioText: rr.value.scenarioText, response: resp });
      }
      const evalPromises = validResponses.map(
        ({ strategy, scenarioText, response }) => aiChat({
          messages: [
            { role: "system", content: SECRETARY_EVALUATE_PROMPT },
            { role: "user", content: `CEN\xC1RIO:
${scenarioText}

ESTRAT\xC9GIA: ${strategy.name}

RESPOSTA DA SECRET\xC1RIA:
${response}

Avalie. Score 0-100.` }
          ],
          temperature: 0.3,
          maxTokens: 1200
        }).then((r) => ({ strategy, result: r }))
      );
      const evalResults = await Promise.allSettled(evalPromises);
      for (const er of evalResults) {
        if (er.status !== "fulfilled" || !er.value.result.ok) continue;
        const ep = parseJsonResponse(er.value.result.data?.choices?.[0]?.message?.content || "");
        results.push({
          strategy_id: er.value.strategy.id,
          strategy_name: er.value.strategy.name,
          score: typeof ep?.score === "number" ? ep.score : 50,
          feedback: String(ep?.feedback || ""),
          strengths: Array.isArray(ep?.strengths) ? ep.strengths : [],
          weaknesses: Array.isArray(ep?.weaknesses) ? ep.weaknesses : []
        });
      }
      const scores = results.map((r) => r.score || 0);
      const total = results.length;
      const passed = scores.filter((s) => s >= 60).length;
      const avgScore = total > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / total) : 0;
      const allWeaknesses = [];
      const allStrengths = [];
      results.forEach((r) => {
        if (Array.isArray(r.weaknesses)) allWeaknesses.push(...r.weaknesses);
        if (Array.isArray(r.strengths)) allStrengths.push(...r.strengths);
      });
      let improvedPrompt = null;
      if (allWeaknesses.length > 0) {
        const improveResult = await aiChat({
          messages: [
            { role: "system", content: SECRETARY_IMPROVE_PROMPT_PROMPT },
            { role: "user", content: `PROMPT ATUAL:
${currentPrompt.slice(0, 2500)}

WEAKNESSES:
${[...new Set(allWeaknesses)].slice(0, 8).join("\n")}

STRENGTHS:
${[...new Set(allStrengths)].slice(0, 5).join("\n")}

Score m\xE9dio: ${avgScore}/100. Melhore o prompt.` }
          ],
          temperature: 0.7,
          maxTokens: 1200,
          preferFastProvider: true
        });
        if (improveResult.ok) {
          const impParsed = parseJsonResponse(improveResult.data?.choices?.[0]?.message?.content || "");
          if (impParsed?.improved_prompt) improvedPrompt = impParsed.improved_prompt;
        }
      }
      if (improvedPrompt && improvedPrompt !== currentPrompt && improvedPrompt.trim().length > 100) {
        await saveEvolvedPrompt("secretary", "general", improvedPrompt, avgScore, {
          source: "secretary_auto_train",
          strategies_tested: total,
          avg_score: avgScore
        });
        console.log(`[training-ai] auto_train: prompt melhorado salvo no agent_prompts`);
      }
      console.log(`[training-ai] auto_train: ${total} strategies, avg: ${avgScore}, passed: ${passed}`);
      return new Response(
        JSON.stringify({
          results,
          stats: { total, passed, avgScore },
          improved_prompt: improvedPrompt,
          provider: "gpt-4o-mini"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "auto_train_loop") {
      const currentPrompt = String(body.current_prompt ?? "").trim();
      const targetImprovement = Number(body.target_improvement ?? 20);
      const maxIterations = Math.min(Number(body.max_iterations ?? 3), 3);
      if (!currentPrompt) {
        return new Response(
          JSON.stringify({ error: "current_prompt obrigat\xF3rio" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const iterations = [];
      let activePrompt = currentPrompt;
      let baselineScore = 0;
      for (let iter = 1; iter <= maxIterations; iter++) {
        console.log(`[training-ai] secretary auto_train_loop iteration ${iter}/${maxIterations}`);
        const iterResults = [];
        const stratSlice = SECRETARY_STRATEGIES.slice(0, 5);
        const scenPromises = stratSlice.map(
          (strategy) => aiChat({
            messages: [
              { role: "system", content: SECRETARY_STRATEGY_PROMPT },
              { role: "user", content: `Cen\xE1rio para: "${strategy.name}" \u2014 ${strategy.desc}. Nom\xE9s fict\xEDcios.` }
            ],
            temperature: 0.8,
            maxTokens: 1200
          }).then((r) => ({ strategy, result: r }))
        );
        const scenResults = await Promise.allSettled(scenPromises);
        const validScenarios = [];
        for (const sr of scenResults) {
          if (sr.status !== "fulfilled" || !sr.value.result.ok) continue;
          const parsed2 = parseJsonResponse(sr.value.result.data?.choices?.[0]?.message?.content || "");
          const scenarioText = String(parsed2?.scenario || "");
          if (scenarioText) validScenarios.push({ strategy: sr.value.strategy, scenarioText });
        }
        const respPromises = validScenarios.map(
          ({ strategy, scenarioText }) => aiChat({
            messages: [
              { role: "system", content: activePrompt },
              { role: "user", content: `CEN\xC1RIO:
${scenarioText}

Responda como secret\xE1ria jur\xEDdica.` }
            ],
            temperature: 0.7,
            maxTokens: 1200
          }).then((r) => ({ strategy, scenarioText, result: r }))
        );
        const respResults = await Promise.allSettled(respPromises);
        const validResponses = [];
        for (const rr of respResults) {
          if (rr.status !== "fulfilled" || !rr.value.result.ok) continue;
          const resp = rr.value.result.data?.choices?.[0]?.message?.content || "";
          if (resp) validResponses.push({ strategy: rr.value.strategy, scenarioText: rr.value.scenarioText, response: resp });
        }
        const evalPromises = validResponses.map(
          ({ strategy, scenarioText, response }) => aiChat({
            messages: [
              { role: "system", content: SECRETARY_EVALUATE_PROMPT },
              { role: "user", content: `CEN\xC1RIO:
${scenarioText}

RESPOSTA:
${response}

Avalie. Score 0-100.` }
            ],
            temperature: 0.3,
            maxTokens: 1200
          }).then((r) => ({ strategy, result: r }))
        );
        const evalResults = await Promise.allSettled(evalPromises);
        for (const er of evalResults) {
          if (er.status !== "fulfilled" || !er.value.result.ok) continue;
          const ep = parseJsonResponse(er.value.result.data?.choices?.[0]?.message?.content || "");
          iterResults.push({
            strategy_id: er.value.strategy.id,
            score: typeof ep?.score === "number" ? ep.score : 50,
            weaknesses: Array.isArray(ep?.weaknesses) ? ep.weaknesses : [],
            strengths: Array.isArray(ep?.strengths) ? ep.strengths : []
          });
        }
        const scores = iterResults.map((r) => r.score || 0);
        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
        if (iter === 1) baselineScore = avgScore;
        const improvement = baselineScore > 0 ? Math.round((avgScore - baselineScore) / baselineScore * 100) : 0;
        const reachedTarget = improvement >= targetImprovement;
        const allWeaknesses = [];
        const allStrengths = [];
        iterResults.forEach((r) => {
          if (Array.isArray(r.weaknesses)) allWeaknesses.push(...r.weaknesses);
          if (Array.isArray(r.strengths)) allStrengths.push(...r.strengths);
        });
        iterations.push({
          iteration: iter,
          avgScore,
          baselineScore,
          improvement,
          passed: scores.filter((s) => s >= 60).length,
          total: iterResults.length,
          weaknesses: [...new Set(allWeaknesses)].slice(0, 10),
          strengths: [...new Set(allStrengths)].slice(0, 10),
          reachedTarget
        });
        if (reachedTarget || iter >= maxIterations) break;
        const improveResult = await aiChat({
          messages: [
            { role: "system", content: SECRETARY_IMPROVE_PROMPT_PROMPT },
            { role: "user", content: `PROMPT ATUAL:
${activePrompt.slice(0, 2500)}

WEAKNESSES:
${allWeaknesses.slice(0, 5).join("\n")}

STRENGTHS:
${allStrengths.slice(0, 3).join("\n")}

Score: ${avgScore}/100. Meta: +${targetImprovement}%. Melhore o prompt.` }
          ],
          temperature: 0.7,
          maxTokens: 1200,
          preferFastProvider: true
        });
        if (improveResult.ok) {
          const impParsed = parseJsonResponse(improveResult.data?.choices?.[0]?.message?.content || "");
          if (impParsed?.improved_prompt) activePrompt = impParsed.improved_prompt;
        }
      }
      const finalScore = iterations[iterations.length - 1]?.avgScore || 0;
      const totalImprovement = baselineScore > 0 ? Math.round((finalScore - baselineScore) / baselineScore * 100) : 0;
      if (activePrompt !== currentPrompt) {
        await saveEvolvedPrompt("secretary", "general", activePrompt, finalScore, {
          source: "secretary_auto_train_loop",
          iterations: iterations.length,
          total_improvement: totalImprovement
        });
      }
      console.log(`[training-ai] secretary auto_train_loop done: score ${finalScore}, improvement: +${totalImprovement}%`);
      return new Response(
        JSON.stringify({
          iterations,
          final_prompt: activePrompt,
          initial_prompt: currentPrompt,
          baseline_score: baselineScore,
          final_score: finalScore,
          total_improvement: totalImprovement,
          target_improvement: targetImprovement,
          reached_target: iterations[iterations.length - 1]?.reachedTarget || false,
          provider: "gpt-4o-mini"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!action && !caseData) {
      const clientMessage = String(body.message ?? body.client_message ?? "").trim();
      if (!clientMessage) {
        return new Response(
          JSON.stringify({ error: "action ou message obrigat\xF3rio" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const isSecretary = mode === "secretary";
      const secretarySystem = `Voc\xEA \xE9 a secret\xE1ria jur\xEDdica da Dra. K\xEAnia Garcia Advocacia.
Responda de forma profissional, emp\xE1tica ejur\xEDdica em portugu\xEAs brasileiro.
N\xE3o invente informa\xE7\xF5es jur\xEDdicas \u2014 apenas oriente sobre procedimentos e agendamentos.
Seja breve e direta.`;
      const messages2 = [
        { role: "system", content: isSecretary ? secretarySystem : systemPrompt },
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: clientMessage }
      ];
      const aiResult2 = await aiChat({
        messages: messages2,
        temperature: 0.5,
        maxTokens: 1500,
        preferFastProvider: true
      });
      if (!aiResult2.ok) {
        return new Response(
          JSON.stringify({ error: "Nenhum provider de IA dispon\xEDvel", details: String(aiResult2.error || "").slice(0, 200) }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const reply = aiResult2.data?.choices?.[0]?.message?.content || "Desculpe, n\xE3o consegui processar.";
      return new Response(
        JSON.stringify({
          response: reply,
          provider: aiResult2.provider || "unknown"
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const messages = [
      { role: "system", content: systemPrompt },
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: userContent }
    ];
    console.log("[training-ai] Calling AI, action:", action);
    let aiResult;
    let rawText = "";
    let parsed = null;
    if (action === "evaluate") {
      const evalOk = _evalResult && _evalResult.status === "fulfilled" && _evalResult.value?.ok;
      if (evalOk) {
        rawText = _evalResult.value.data?.choices?.[0]?.message?.content || "";
        aiResult = _evalResult.value;
      } else {
        console.error("[training-ai] Evaluate LLM failed:", _evalResult?.status);
        return new Response(
          JSON.stringify({ error: "Nenhum provider de IA dispon\xEDvel para avalia\xE7\xE3o", details: String((_evalResult?.status === "fulfilled" ? _evalResult.value?.error : _evalResult?.reason) || "Tente novamente").slice(0, 300) }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    } else {
      const judgeMaxTokens = 8e3;
      const standardMaxTokens = action === "generate_case" ? 2e3 : 4e3;
      const maxTokensForAction = action === "improve_judge_sentence" || action === "auto_correct" ? judgeMaxTokens : standardMaxTokens;
      aiResult = await aiChat({
        messages,
        temperature: action === "improve_judge_sentence" ? 0.2 : action === "evaluate_and_correct" ? 0.5 : 0.8,
        maxTokens: maxTokensForAction,
        preferFastProvider: true
      });
      if (!aiResult.ok) {
        console.warn("[training-ai] chatCompletion failed, tentando sem modelo espec\xEDfico:", aiResult.error);
        aiResult = await aiChat({
          messages,
          temperature: action === "evaluate_and_correct" ? 0.5 : 0.8,
          maxTokens: action === "improve_judge_sentence" || action === "auto_correct" ? judgeMaxTokens : standardMaxTokens
        });
      }
      if (!aiResult.ok) {
        console.error("[training-ai] AI failed:", aiResult.status, aiResult.error);
        return new Response(
          JSON.stringify({ error: "Nenhum provider de IA dispon\xEDvel", details: String(aiResult.error || "").slice(0, 200) }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      rawText = aiResult.data?.choices?.[0]?.message?.content || "";
    }
    console.log("[training-ai] Got response, length:", rawText.length, "provider:", aiResult?.provider);
    parsed = parseJsonResponse(rawText);
    if (!parsed && rawText.length > 100) {
      console.warn("[training-ai] Primeira tentativa de parse falhou, tentando com provider diferente...");
      const judgeMaxTokens = 8e3;
      const retryMaxTokens = action === "improve_judge_sentence" || action === "auto_correct" ? judgeMaxTokens : 5e3;
      const retryResult = await aiChat({
        messages: [...messages, { role: "user", content: action === "improve_judge_sentence" ? 'ERRO CR\xCDTICO: Voc\xEA retornou texto solto em vez de JSON. Responda AGORA APENAS com o JSON v\xE1lido completo: {"corrected_response":"...","changes":[],"summary":"..."}. NENHUM texto fora do JSON.' : "IMPORTANTE: Responda APENAS em JSON v\xE1lido, sem texto adicional." }],
        temperature: action === "improve_judge_sentence" ? 0.1 : 0.2,
        maxTokens: retryMaxTokens
      });
      if (retryResult.ok) {
        const retryText = retryResult.data?.choices?.[0]?.message?.content || "";
        parsed = parseJsonResponse(retryText);
        if (parsed) console.log("[training-ai] Parse OK no retry");
      }
    }
    if (!parsed && (action === "improve_judge_sentence" || action === "auto_correct") && rawText.length > 100) {
      console.warn("[training-ai] Segunda tentativa de parse para", action, "...");
      const retry2Result = await aiChat({
        messages: [
          { role: "system", content: `RETORNE SOMENTE JSON V\xC1LIDO. FORMATO EXATO:
{
  "corrected_response": "SENTEN\xC7A COMPLETA AQUI COM \\n PARA QUEBRAS",
  "changes": [{"original":"...","corrected":"...","reason":"..."}],
  "summary": "RESUMO"
}
N\xC3O ESCREVA A SENTEN\xC7A FORA DO JSON.` },
          { role: "user", content: userContent }
        ],
        temperature: 0.05,
        maxTokens: 8e3
      });
      if (retry2Result.ok) {
        const retry2Text = retry2Result.data?.choices?.[0]?.message?.content || "";
        parsed = parseJsonResponse(retry2Text);
        if (parsed) {
          console.log("[training-ai] Parse OK na segunda tentativa");
          aiResult = retry2Result;
        }
      }
    }
    if (!parsed) {
      console.error("[training-ai] Parse failed. Raw length:", rawText.length, "provider:", aiResult.provider);
      return new Response(
        JSON.stringify({ error: "N\xE3o foi poss\xEDvel parsear resposta da IA", debug: rawText.slice(0, 500), provider: aiResult.provider }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "generate_case") {
      const case_data = normalizeCaseData(parsed.case_data || parsed);
      console.log("[training-ai] Case generated via", aiResult.provider);
      return new Response(
        JSON.stringify({ case_data, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "evaluate") {
      const evalScore = Number.isFinite(Number(parsed.score)) && parsed.score !== null && parsed.score !== "" ? Math.round(Math.min(100, Math.max(0, Number(parsed.score)))) : 50;
      const evalData = normalizeEvaluation(parsed.evaluation || { criteria: parsed.criteria, strengths: parsed.strengths, weaknesses: parsed.weaknesses });
      const feedback = asText(parsed.feedback) || "Avalia\xE7\xE3o conclu\xEDda.";
      console.log("[training-ai] Evaluated via", aiResult.provider, "Score:", evalScore);
      return new Response(
        JSON.stringify({ score: evalScore, feedback: lawyerFeedback + "\n\n---\n\n" + feedback, evaluation: evalData, lawyer_feedback: lawyerFeedback, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "evaluate_and_correct") {
      const correctedResponseText = String(parsed.corrected_response || "");
      const changes = Array.isArray(parsed.changes) ? parsed.changes : [];
      const summary = String(parsed.summary || "Corre\xE7\xE3o aplicada.");
      console.log("[training-ai] Corrected via", aiResult.provider, "Changes:", changes.length);
      return new Response(
        JSON.stringify({ corrected_response: correctedResponseText, changes, summary, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "improve_judge_sentence") {
      const correctedResponseText = String(parsed.corrected_response || "");
      const changes = Array.isArray(parsed.changes) ? parsed.changes : [];
      const summary = String(parsed.summary || "Senten\xE7a melhorada.");
      console.log("[training-ai] Judge sentence improved via", aiResult.provider, "Changes:", changes.length);
      return new Response(
        JSON.stringify({ corrected_response: correctedResponseText, changes, summary, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (action === "improve_argument") {
      const suggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
      const prioritySuggestion = String(parsed.priority_suggestion || "");
      const quickWins = Array.isArray(parsed.quick_wins) ? parsed.quick_wins : [];
      console.log("[training-ai] Suggestions via", aiResult.provider, "Count:", suggestions.length);
      return new Response(
        JSON.stringify({ suggestions, priority_suggestion: prioritySuggestion, quick_wins: quickWins, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({ error: "A\xE7\xE3o desconhecida" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[training-ai] fatal:", err);
    return new Response(
      JSON.stringify({ error: `Erro interno: ${String(err?.message || err).slice(0, 300)}` }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
export {
  REALISM_PROMPT,
  chatCompletion,
  cloud,
  handler
};
