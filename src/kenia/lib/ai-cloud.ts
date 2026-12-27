// Nuvem de IA = projeto Supabase onde as chaves de provedores estão configuradas
// (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY, NVIDIA_NIM_API_KEY, META_API_KEY).
// A nuvem Lovable (VITE_SUPABASE_URL) está sem chaves de IA: multi-model-chat responde
// 503 e judge-ai 502 ("Nenhum provider disponível"), obrigando o fallback da Railway.
// Chave anon é pública por design (já vai no bundle do frontend).
const DEFAULT_AI_CLOUD_URL = "https://uzzbgjwpfxokagrvmdoa.supabase.co";
const DEFAULT_AI_CLOUD_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6emJnandwZnhva2FncnZtZG9hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQyNDk2NzgsImV4cCI6MjA5OTgyNTY3OH0.4lX8OydcmKTx_U2A0MvMCs1-ZBKpQUcKFjSFsNfBttc";

export const AI_CLOUD_URL = (
  import.meta.env.VITE_AI_CLOUD_URL || DEFAULT_AI_CLOUD_URL
).replace(/\/+$/, "");

export const AI_CLOUD_ANON_KEY =
  import.meta.env.VITE_AI_CLOUD_ANON_KEY || DEFAULT_AI_CLOUD_ANON_KEY;

/** Cabeçalhos para as funções de IA na nuvem (apikey e Authorization do mesmo projeto). */
export const aiCloudHeaders = () => ({
  "Content-Type": "application/json",
  apikey: AI_CLOUD_ANON_KEY,
  Authorization: `Bearer ${AI_CLOUD_ANON_KEY}`,
});