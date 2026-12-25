// A função training-ai foi escrita para Deno (nuvem do Lovable). Aqui ela roda no Node:
// este arquivo faz o papel do objeto Deno apenas dentro do pacote gerado.
const CLOUD_URL = "__CLOUD_URL__";
const CLOUD_KEY = "__CLOUD_KEY__";
const overrides = { SUPABASE_URL: CLOUD_URL, SUPABASE_SERVICE_ROLE_KEY: CLOUD_KEY, GEMINI_FIRST: "true" };

export let handler;
export const Deno = {
  env: { get: (name) => overrides[name] ?? process.env[name] },
  serve: (fn) => { handler = fn; },
};
export const cloud = { url: CLOUD_URL, key: CLOUD_KEY };
