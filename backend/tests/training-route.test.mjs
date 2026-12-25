import test from "node:test";
import assert from "node:assert/strict";
import { registerTrainingRoute } from "../training-route.mjs";

function call(options, headers = {}) {
  let route;
  registerTrainingRoute({ post: (_path, fn) => { route = fn; } }, options);
  return new Promise((resolve) => {
    const res = { code: 200, status(c) { this.code = c; return this; }, type() { return this; },
      json(body) { resolve({ code: this.code, body }); }, send(text) { resolve({ code: this.code, body: JSON.parse(text) }); } };
    route({ headers, body: { action: "x" } }, res);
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
