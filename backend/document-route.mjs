import { handler } from "./document-builder.bundle.mjs";
import { isLoggedIn } from "./training-route.mjs";

export function registerDocumentRoute(app, { fetcher = fetch, run = handler } = {}) {
  app.post("/api/document-builder", async (req, res) => {
    try {
      if (!await isLoggedIn(req.headers.authorization, fetcher)) return res.status(401).json({ error: "Entre no painel para gerar documentos." });
      const response = await run(new Request("http://local/document-builder", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req.body || {}),
      }));
      res.status(response.status).type("application/json").send(await response.text());
    } catch (error) {
      console.error("[document-builder]", error?.message || error);
      res.status(502).json({ error: "Não foi possível gerar o documento agora." });
    }
  });
}
