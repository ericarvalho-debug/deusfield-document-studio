/** Aba "Chaves de IA": exige login no painel e a senha de administrador. */
import { cloud } from "./training-ai.bundle.mjs";
import { isLoggedIn } from "./training-route.mjs";
import { keyPool } from "./key-pool.mjs";

/** Provedores em que uma chave já esgotou e resta no máximo uma para usar. */
export function lowProviders(providers) {
  return providers.flatMap(({ label, keys }) => {
    const available = keys.filter((k) => k.status !== "esgotada").length;
    return available < keys.length && available <= 1 ? [{ label, available }] : [];
  });
}

export function registerKeyRoute(app, { pool = keyPool, fetcher = (...args) => fetch(...args) } = {}) {
  const route = (path, action) => app.post(`/api/keys/${path}`, async (req, res) => {
    try {
      if (!await isLoggedIn(req.headers.authorization, fetcher)) return res.status(401).json({ error: "Entre no painel." });
      const check = await fetcher(`${cloud.url}/functions/v1/verify-admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: cloud.key, Authorization: `Bearer ${cloud.key}` },
        body: JSON.stringify({ area: "admin", password: String(req.body?.password || "") }),
        signal: AbortSignal.timeout(15000),
      });
      if (!(await check.json().catch(() => null))?.ok) return res.status(403).json({ error: "Senha de administrador incorreta." });
      action(req.body || {});
      res.json({ providers: pool.list(), persistent: pool.persistent });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  // Aviso para o painel e a secretária: só contagens, nenhuma chave, por isso basta o login.
  app.post("/api/keys/status", async (req, res) => {
    try {
      if (!await isLoggedIn(req.headers.authorization, fetcher)) return res.status(401).json({ error: "Entre no painel." });
      res.json({ warnings: lowProviders(pool.list()) });
    } catch (error) {
      res.status(400).json({ error: error.message });
    }
  });
  route("list", () => {});
  route("add", ({ provider, key, label }) => pool.add(provider, key, label));
  route("remove", ({ id }) => pool.remove(id));
}
