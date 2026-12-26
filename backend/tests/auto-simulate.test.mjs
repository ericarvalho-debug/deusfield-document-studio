import test from "node:test";
import assert from "node:assert/strict";

process.env.GEMINI_API_KEY = "teste-gemini-0000";
let fail = false;
globalThis.fetch = async (url, init) => {
  if (fail) return new Response("limite", { status: 401 });
  const body = String(init?.body || "");
  const text = body.includes("Score 0-100") ? '{"score": 80, "feedback": "ok", "strengths": [], "weaknesses": []}' : "Olá, posso ajudar?";
  return Response.json(String(url).includes(":generateContent")
    ? { candidates: [{ content: { parts: [{ text }] } }] }
    : { choices: [{ message: { content: text } }] });
};
const { handler } = await import("../training-ai.bundle.mjs");
const run = () => handler(new Request("http://local/training-ai", {
  method: "POST", body: JSON.stringify({ action: "auto_simulate", mode: "secretary", num_scenarios: 5 }),
}));

test("simulação automática devolve 5 cenários com nota", async () => {
  const data = await (await run()).json();
  assert.equal(data.total, 5);
  assert.equal(data.avg_score, 80);
});

test("simulação automática avisa quando a IA não responde", async () => {
  fail = true;
  const response = await run();
  assert.equal(response.status, 502);
});
