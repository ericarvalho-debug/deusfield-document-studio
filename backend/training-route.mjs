import { handler, cloud, chatCompletion } from "./training-ai.bundle.mjs";

/** Só usuários logados no painel podem gastar a cota da IA. */
export async function isLoggedIn(authorization, fetcher) {
  if (!/^Bearer \S+/.test(authorization || "")) return false;
  const response = await fetcher(`${cloud.url}/auth/v1/user`, {
    headers: { apikey: cloud.key, Authorization: authorization }, signal: AbortSignal.timeout(15000),
  });
  return response.ok;
}

export function registerTrainingRoute(app, { fetcher = fetch, run = handler, chat = chatCompletion } = {}) {
  // Juiz Virtual e chat multimodelo: conversa livre, sem as ações do training-ai.
  app.post("/api/training-ai/chat", async (req, res) => {
    try {
      if (!await isLoggedIn(req.headers.authorization, fetcher)) return res.status(401).json({ error: "Entre no painel para usar a IA." });
      const { system, messages = [] } = req.body || {};
      const result = await chat({ messages: [{ role: "system", content: String(system || "") }, ...messages], temperature: 0.2, maxTokens: 8000 });
      const text = result.ok ? result.data?.choices?.[0]?.message?.content : "";
      // Os outros provedores descartam anexos e responderiam sem ter lido o documento.
      const attached = messages.some((m) => Array.isArray(m?.content) && m.content.some((p) => p?.type !== "text"));
      if (attached && result.provider !== "gemini") return res.status(502).json({ error: "Não foi possível ler os anexos agora. Tente novamente em um minuto." });
      if (!text) return res.status(502).json({ error: "A IA está no limite de uso. Tente novamente em um minuto." });
      res.json({ response: text });
    } catch (error) {
      console.error("[training-ai]", error?.message || error);
      res.status(502).json({ error: "Não foi possível concluir o treinamento agora." });
    }
  });

  app.post("/api/training-ai", async (req, res) => {
    try {
      if (!await isLoggedIn(req.headers.authorization, fetcher)) return res.status(401).json({ error: "Entre no painel para usar o treinamento." });
      const response = await run(new Request("http://local/training-ai", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req.body || {}),
      }));
      res.status(response.status).type("application/json").send(await response.text());
    } catch (error) {
      console.error("[training-ai]", error?.message || error);
      res.status(502).json({ error: "Não foi possível concluir o treinamento agora." });
    }
  });
}
