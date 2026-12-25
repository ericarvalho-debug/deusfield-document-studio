// Gera backend/training-ai.bundle.mjs a partir de supabase/functions/training-ai.
// Rode `npm run build:training` depois de alterar a função ou supabase/functions/_shared.
import { build } from "esbuild";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("="))
  .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }));

await build({
  stdin: { contents: 'import "../supabase/functions/training-ai/index.ts"; export { handler, cloud } from "./training-deno-shim.mjs"; export { chatCompletion } from "../supabase/functions/_shared/llm.ts";', resolveDir: "backend" },
  outfile: "backend/training-ai.bundle.mjs",
  bundle: true, platform: "node", format: "esm",
  inject: ["backend/training-deno-shim.mjs"],
  plugins: [{ name: "shim", setup(b) {
    b.onResolve({ filter: /^https:\/\/esm\.sh\/@supabase\/supabase-js/ }, () => ({ path: "@supabase/supabase-js", external: true }));
    // Só a URL e a chave publicável da nuvem (as mesmas que o site já expõe).
    b.onLoad({ filter: /training-deno-shim\.mjs$/ }, ({ path }) => ({ loader: "js", contents: readFileSync(path, "utf8")
      .replace("__CLOUD_URL__", env.VITE_SUPABASE_URL).replace("__CLOUD_KEY__", env.VITE_SUPABASE_PUBLISHABLE_KEY) }));
  } }],
});
