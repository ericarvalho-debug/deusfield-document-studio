import { handler, cloud } from "./training-ai.bundle.mjs";

/** Só usuários logados no painel podem gastar a cota da IA. */
async function isLoggedIn(authorization, fetcher) {
  if (!/^Bearer \S+/.test(authorization || "")) return false;
  const response = await fetcher(`${cloud.url}/auth/v1/user`, {
    headers: { apikey: cloud.key, Authorization: authorization }, signal: AbortSignal.timeout(15000),
  });
  return response.ok;
}

export function registerTrainingRoute(app, { fetcher = fetch, run = handler } = {}) {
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
