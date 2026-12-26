import test from "node:test";
import assert from "node:assert/strict";
import { registerTrainingRoute } from "../training-route.mjs";

function call(options, headers = {}) {
  let route;
  registerTrainingRoute({ post: (path, fn) => { if (path === (options.path || "/api/training-ai")) route = fn; } }, options);
  return new Promise((resolve) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, type() { return this; },
      json(body) { resolve({ code: this.code, body }); }, send(text) { resolve({ code: this.code, body: JSON.parse(text) }); } };
    route({ headers, body: options.body || { action: "x" } }, res);
  });
}

test("treinamento exige login e não chama a IA sem ele", async () => {
  const run = () => assert.fail("não deveria rodar");
  assert.equal((await call({ run })).code, 401);
  assert.equal((await call({ run, fetcher: async () => ({ ok: false }) }, { authorization: "Bearer falso" })).code, 401);
});

test("repassa a resposta da função para usuário logado", async () => {
  const out = await call({ fetcher: async () => ({ ok: true }), run: async (req) => Response.json(await req.json()) }, { authorization: "Bearer ok" });
  assert.deepEqual(out, { code: 200, body: { action: "x" } });
});

test("botões do Juiz recebem o texto da IA, só com login", async () => {
  const path = "/api/training-ai/chat";
  const chat = async ({ messages }) => ({ ok: true, data: { choices: [{ message: { content: messages[0].content } }] } });
  assert.equal((await call({ path, chat })).code, 401);
  const out = await call({ path, chat, body: { system: "juiz", messages: [] }, fetcher: async () => ({ ok: true }) }, { authorization: "Bearer ok" });
  assert.deepEqual(out, { code: 200, body: { response: "juiz" } });
});

test("limite do Gemini: tenta o modelo reserva e espera para repetir", async () => {
  const { chatCompletion } = await import("../training-ai.bundle.mjs");
  const real = globalThis.fetch;
  const models = [];
  globalThis.fetch = async (url) => {
    models.push(/models\/([^:]+)/.exec(String(url))?.[1]);
    return models.length < 3 ? new Response("{}", { status: 429 }) : Response.json({ candidates: [{ content: { parts: [{ text: "ok" }] } }] });
  };
  try {
    const result = await chatCompletion({ messages: [{ role: "user", content: "oi" }] });
    assert.equal(result.data.choices[0].message.content, "ok");
    assert.deepEqual(models, ["gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-3.5-flash-lite"]);
  } finally { globalThis.fetch = real; }
});

test("anexos vão para o Gemini e nunca são ignorados por outro provedor", async () => {
  const path = "/api/training-ai/chat";
  const content = [{ type: "text", text: "leia" }, { type: "file", file: { filename: "a.pdf", file_data: "data:application/pdf;base64,QUJD" } }];
  const chat = async () => ({ ok: true, provider: "groq", data: { choices: [{ message: { content: "inventado" } }] } });
  const out = await call({ path, chat, body: { messages: [{ role: "user", content }] }, fetcher: async () => ({ ok: true }) }, { authorization: "Bearer ok" });
  assert.equal(out.code, 502);

  const { chatCompletion } = await import("../training-ai.bundle.mjs");
  const real = globalThis.fetch;
  let sent;
  globalThis.fetch = async (_url, init) => { sent = JSON.parse(init.body); return Response.json({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }); };
  try {
    await chatCompletion({ messages: [{ role: "user", content }] });
    assert.deepEqual(sent.contents[0].parts[1], { inline_data: { mime_type: "application/pdf", data: "QUJD" } });
  } finally { globalThis.fetch = real; }
});
