import { lowProviders } from "../key-route.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createKeyPool, rotatingFetch } from "../key-pool.mjs";
import { transcribeAudio } from "../transcribe.mjs";
import { runAssistant } from "../assistant-route.mjs";

const gemini = (parts, status = 200) => new Response(JSON.stringify({ candidates: [{ content: { parts } }] }), { status });
const URL_ = "https://generativelanguage.googleapis.com/v1beta/models/m:generateContent";

test("troca para a próxima chave quando uma acaba e não expõe as chaves", async () => {
  const env = { GEMINI_API_KEY: "server-key-aaaa1111" };
  const pool = createKeyPool({ env, dir: "" });
  pool.add("gemini", "panel-key-bbbb2222", "reserva");
  const seen = [];
  const fetcher = async (url, init) => {
    const key = new Headers(init.headers).get("x-goog-api-key") || new URL(url).searchParams.get("key");
    seen.push(key);
    return new Response("{}", { status: key.startsWith("server") ? 429 : 200 });
  };
  const run = rotatingFetch(pool, fetcher);
  assert.equal((await run(URL_, { headers: { "x-goog-api-key": env.GEMINI_API_KEY } })).status, 200);
  assert.equal((await run(`${URL_}?key=${env.GEMINI_API_KEY}`, {})).status, 200);
  assert.deepEqual(seen, ["server-key-aaaa1111", "panel-key-bbbb2222", "panel-key-bbbb2222"]);
  const [first] = pool.list();
  assert.deepEqual(first.keys.map((k) => k.status), ["esgotada", "em_uso"]);
  assert.ok(!JSON.stringify(pool.list()).includes("key-"));
});

test("chave adicionada no painel passa a valer mesmo sem variável no servidor", () => {
  const env = {};
  const pool = createKeyPool({ env, dir: "" });
  pool.add("groq", "gsk_1234567890", "");
  assert.equal(env.GROQ_API_KEY, "gsk_1234567890");
  pool.remove(pool.list()[1].keys[0].id);
  assert.equal(env.GROQ_API_KEY, undefined);
});

test("áudio: modelo indisponível cai para o próximo e devolve o texto", async () => {
  let calls = 0;
  const fetcher = async () => (++calls === 1 ? new Response("not found", { status: 404 }) : gemini([{ text: "quero marcar consulta" }]));
  assert.equal(await transcribeAudio(Buffer.from("x"), "audio/ogg; codecs=opus", { fetcher, env: { GEMINI_API_KEY: "k" } }), "quero marcar consulta");
});

test("áudio: o erro diz por que cada provedor falhou", async () => {
  const fetcher = async () => new Response(JSON.stringify({ detail: "sem crédito" }), { status: 502 });
  await assert.rejects(transcribeAudio(Buffer.from("x"), "audio/ogg", { fetcher, env: {}, cloud: { url: "http://c", key: "k" } }), /Nuvem 502: sem crédito/);
});

test("assistente: pesquisa na internet não recebe as funções do painel", async () => {
  const bodies = [];
  const fetcher = async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return bodies.length === 1 ? gemini([{ functionCall: { name: "web_search", args: { query: "salário mínimo" } } }]) : gemini([{ text: "O valor é X." }]);
  };
  const result = await runAssistant({ message: "pesquise o salário mínimo" }, { fetcher, key: "k" });
  assert.deepEqual(result, { response: "O valor é X.", sources: [], actions: [] });
  assert.deepEqual(bodies[1].tools, [{ google_search: {} }]);
});

test("avisa só quando uma chave esgotou e resta no máximo uma", () => {
  const provider = (...status) => ({ label: "Gemini", keys: status.map((s) => ({ status: s })) });
  assert.deepEqual(lowProviders([provider("em_uso")]), []);
  assert.deepEqual(lowProviders([provider("esgotada", "em_uso", "reserva")]), []);
  assert.deepEqual(lowProviders([provider("esgotada", "em_uso")]), [{ label: "Gemini", available: 1 }]);
});
