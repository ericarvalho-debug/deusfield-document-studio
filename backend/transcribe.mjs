/** Transcrição de áudio da secretária: tenta cada provedor até um devolver texto. */
import { geminiGenerate } from "./gemini.mjs";

const PROMPT = "Transcreva fielmente este áudio em português do Brasil. Retorne APENAS o texto transcrito, sem aspas, sem explicações.";

function audioFormat(mimetype) {
  const mt = String(mimetype || "").split(";")[0].trim().toLowerCase();
  if (/ogg|opus/.test(mt)) return { ext: "ogg", mime: "audio/ogg" };
  if (/mp3|mpeg/.test(mt)) return { ext: "mp3", mime: "audio/mp3" };
  if (/wav/.test(mt)) return { ext: "wav", mime: "audio/wav" };
  if (/mp4|m4a|aac/.test(mt)) return { ext: "m4a", mime: "audio/mp4" };
  return { ext: "webm", mime: "audio/webm" };
}

export async function transcribeAudio(buffer, mimetype = "audio/ogg", { fetcher = fetch, env = process.env, cloud } = {}) {
  const { ext, mime } = audioFormat(mimetype);
  const data = Buffer.from(buffer).toString("base64");
  const providers = [];
  if (env.GEMINI_API_KEY) providers.push(["gemini", async () => (await geminiGenerate({
    contents: [{ role: "user", parts: [{ text: PROMPT }, { inlineData: { mimeType: mime, data } }] }],
    generationConfig: { maxOutputTokens: 8192 },
  }, { fetcher, key: env.GEMINI_API_KEY, timeoutMs: 15000 })).text]);
  if (env.GROQ_API_KEY) providers.push(["groq", async () => {
    const form = new FormData();
    form.append("file", new Blob([buffer], { type: mime }), `audio.${ext}`);
    form.append("model", "whisper-large-v3");
    form.append("language", "pt");
    const response = await fetcher("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST", headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` }, body: form, signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`Groq ${response.status}`);
    return (await response.json())?.text;
  }]);
  if (cloud?.key) providers.push(["cloud", async () => {
    const response = await fetcher(`${cloud.url}/functions/v1/transcribe-audio`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cloud.key}`, apikey: cloud.key },
      body: JSON.stringify({ audio_base64: data, mime_type: mimetype }),
      signal: AbortSignal.timeout(20000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Nuvem ${response.status}: ${String(body.detail || body.error || "").slice(0, 120)}`);
    return body.text || body.transcript;
  }]);

  const failures = [];
  for (const [name, run] of providers) {
    try {
      const text = String(await run() || "").trim();
      if (text) return text;
      failures.push(`${name}: texto vazio`);
    } catch (error) {
      failures.push(`${name}: ${error.message}`);
    }
  }
  throw new Error(`Transcrição falhou — ${failures.join(" | ") || "nenhum provedor configurado"}`);
}
