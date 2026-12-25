import test from "node:test";
import assert from "node:assert/strict";
import { registerDocumentRoute } from "../document-route.mjs";

test("construtor exige login e gera documento com o Gemini", async () => {
  let route;
  registerDocumentRoute({ post: (_p, fn) => { route = fn; } }, { fetcher: async () => ({ ok: true }) });
  const call = (headers) => new Promise((resolve) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, type() { return this; },
      json(body) { resolve({ code: this.code, body }); }, send(t) { resolve({ code: this.code, body: JSON.parse(t) }); } };
    route({ headers, body: { message: "declaração", history: [], project_files: {}, document_type: "Declaração" } }, res);
  });
  assert.equal((await call({})).code, 401);
  const real = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ response: "Pronto", html: "<!DOCTYPE html><html><body><h1>Declaração</h1></body></html>", plain_text: "Declaração" }) }] } }] });
  try {
    const out = await call({ authorization: "Bearer ok" });
    assert.equal(out.code, 200);
    assert.ok(Object.values(out.body.files).some((v) => v.includes("Declaração")));
  } finally { globalThis.fetch = real; }
});
