// Gera os pacotes do backend (treinamento e construtor de documentos) a partir de supabase/functions.
// Rode `npm run build:training` depois de alterar a função ou supabase/functions/_shared.
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);

const env = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("="))
  .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")]; }));

const bundle = (contents, outfile) => build({
  stdin: { contents, resolveDir: "backend" },
  outfile,
  bundle: true, platform: "node", format: "esm",
  inject: ["backend/training-deno-shim.mjs"],
  plugins: [{ name: "shim", setup(b) {
    b.onResolve({ filter: /^npm:@lovable\.dev\/ai-gateway$/ }, () => ({ path: resolve("backend/document-gateway-shim.mjs") }));
    b.onResolve({ filter: /^npm:@supabase\/supabase-js@2\/cors$/ }, () => ({ path: "cors", namespace: "cors" }));
    b.onLoad({ filter: /.*/, namespace: "cors" }, () => ({ contents: "export const corsHeaders = {};" }));
    b.onResolve({ filter: /^npm:zod@/ }, () => ({ path: require.resolve("zod") }));
    b.onResolve({ filter: /^https:\/\/esm\.sh\/@supabase\/supabase-js/ }, () => ({ path: "@supabase/supabase-js", external: true }));
    // Só a URL e a chave publicável da nuvem (as mesmas que o site já expõe).
    b.onLoad({ filter: /training-deno-shim\.mjs$/ }, ({ path }) => ({ loader: "js", contents: readFileSync(path, "utf8")
      .replace("__CLOUD_URL__", env.VITE_SUPABASE_URL).replace("__CLOUD_KEY__", env.VITE_SUPABASE_PUBLISHABLE_KEY) }));
  } }],
});

await bundle('import "../supabase/functions/training-ai/index.ts"; export { handler, cloud } from "./training-deno-shim.mjs"; export { chatCompletion } from "../supabase/functions/_shared/llm.ts"; export { REALISM_PROMPT } from "../supabase/functions/_shared/realism.ts";', "backend/training-ai.bundle.mjs");
await bundle('import "../supabase/functions/document-builder/index.ts"; export { handler } from "./training-deno-shim.mjs";', "backend/document-builder.bundle.mjs");
