/** Shared validation and bounded waits for secretary responses and delivery. */
export function responseText(value) {
  if (!value || value.error || value.ok === false) return "";
  const candidate = value.response || value.reply || value.choices?.[0]?.message?.content;
  if (typeof candidate !== "string" || /^\s*Erro:\s*(?:todos?\s+(?:os\s+)?provedores?\s+falharam|API key is inactive)/i.test(candidate)) return "";
  return candidate.replace(/<think\b[^>]*>[\s\S]*?(?:<\/think>|$)/gi, "").trim();
}

export async function withDeadline(operation, milliseconds, label) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(operation),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} timeout`)), milliseconds); }),
    ]);
  } finally { clearTimeout(timer); }
}

export async function secretaryResponse(edge, fallback, localReply) {
  let result;
  try { result = await withDeadline(edge, 25000, "secretary primary"); } catch { result = null; }
  if (responseText(result)) return { ...result, reply: responseText(result), ok: true };
  try { result = await withDeadline(fallback, 45000, "secretary providers"); } catch { result = null; }
  if (responseText(result)) return { ...result, reply: responseText(result), ok: true };
  return { ok: true, provider: "local_fallback", fallback: true, reply: localReply() };
}

export async function sendSidecarText({ baseUrl, token, phone, jid, text }, fetcher = fetch) {
  if (!baseUrl) throw new Error("BAILEYS_URL não configurada");
  const response = await fetcher(`${baseUrl.replace(/\/+$/, "")}/send-text`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-internal-token": token },
    body: JSON.stringify({ phone, jid, text }), signal: AbortSignal.timeout(20000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || body.ok === false || body.error || body.success === false || (!body.ok && !body.success && !body.id && !body.key?.id)) {
    throw new Error(`Baileys recusou envio (${response.status})`);
  }
  return body;
}

export async function requestGeminiSecretary({ apiKey, model = "gemini-3.5-flash-lite", messages, system }, fetcher = fetch) {
  const response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.filter(m => m.role !== "system" && m.content)
        .map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content) }] })),
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Gemini ${response.status}`);
  const data = await response.json();
  const reply = responseText({ reply: data.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || "").join("") });
  if (!reply) throw new Error("Gemini retornou resposta vazia");
  return { ok: true, provider: "gemini", model, reply };
}

export function hostedProviders(providers) {
  return providers.filter(provider => provider !== "fcc" && provider !== "ollama");
}

export async function requestCloudSecretary({ baseUrl, apiKey, messages, system }, fetcher = fetch) {
  const response = await fetcher(`${baseUrl.replace(/\/+$/, "")}/functions/v1/multi-model-chat`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, apikey: apiKey },
    body: JSON.stringify({ model: "big-pickle", messages, system, cloudOnly: true }), signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`Multimodelo ${response.status}`);
  let reply = "";
  if (response.headers.get("content-type")?.includes("application/json")) {
    reply = responseText(await response.json());
  } else {
    if (!response.body) throw new Error("Multimodelo sem resposta");
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let buffer = "";
    const line = (value) => {
      const trimmed = value.trim();
      if (!trimmed.startsWith("data:")) return;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") return;
      let data; try { data = JSON.parse(payload); } catch { return; }
      if (data.error) throw new Error("Multimodelo recusou a consulta");
      const text = data.choices?.[0]?.delta?.content ?? data.choices?.[0]?.message?.content ?? data.response;
      if (typeof text === "string") reply += text;
    };
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n"); buffer = lines.pop() || ""; lines.forEach(line);
      }
      buffer += decoder.decode(); if (buffer) line(buffer);
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    reply = responseText({ reply });
  }
  if (!reply) throw new Error("Multimodelo retornou resposta vazia");
  return { ok: true, provider: "multimodelo", reply };
}
