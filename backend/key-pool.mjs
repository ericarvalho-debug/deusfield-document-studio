/**
 * Várias chaves por provedor. Quando uma acaba (limite, sem crédito ou inválida),
 * o mesmo pedido é repetido com a próxima. Vale para todo `fetch` do backend.
 */
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export const PROVIDERS = {
  gemini: { label: "Google Gemini", env: "GEMINI_API_KEY", host: "generativelanguage.googleapis.com" },
  groq: { label: "Groq (áudio e texto)", env: "GROQ_API_KEY", host: "api.groq.com" },
  openrouter: { label: "OpenRouter", env: "OPENROUTER_API_KEY", host: "openrouter.ai" },
  openai: { label: "OpenAI", env: "OPENAI_API_KEY", host: "api.openai.com" },
  nvidia: { label: "NVIDIA", env: "NVIDIA_API_KEY", host: "integrate.api.nvidia.com" },
  zen: { label: "OpenCode Zen", env: "ZEN_API_KEY", host: "opencode.ai" },
  emergent: { label: "Emergent", env: "EMERGENT_API_KEY", host: "integrations.emergentagent.com" },
  lovable: { label: "Lovable AI", env: "LOVABLE_API_KEY", host: "ai.gateway.lovable.dev" },
};

const MINUTE = 60_000;

export function createKeyPool({ env = process.env, dir = env.RAILWAY_VOLUME_MOUNT_PATH || env.DATA_DIR, now = Date.now } = {}) {
  const file = dir ? join(dir, "api-keys.json") : null;
  const serverKeys = Object.fromEntries(Object.entries(PROVIDERS).map(([id, p]) => [id, env[p.env] || ""]));
  const resting = new Map(); // chave -> { scope -> até quando }
  let added = [];
  if (file) {
    try { added = JSON.parse(readFileSync(file, "utf8")); }
    catch (error) { if (error.code !== "ENOENT") console.warn("[chaves] não carregadas:", error.message); }
  }

  const keysOf = (provider) => [
    ...(serverKeys[provider] ? [{ id: `server-${provider}`, key: serverKeys[provider], label: "Chave do servidor", server: true }] : []),
    ...added.filter((k) => k.provider === provider),
  ];
  const until = (key, scope) => {
    const marks = resting.get(key);
    return Math.max(0, ...(scope ? [marks?.[scope] || 0, marks?.["*"] || 0] : Object.values(marks || {})));
  };
  // Código antigo só tenta um provedor se a variável existir.
  const fillEnv = (provider) => {
    const name = PROVIDERS[provider].env;
    const first = keysOf(provider)[0]?.key;
    if (first) env[name] ||= first;
    else delete env[name];
  };
  const save = () => {
    if (!file) return;
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(added), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  };
  for (const id of Object.keys(PROVIDERS)) if (keysOf(id).length) fillEnv(id);

  return {
    keysOf,
    persistent: Boolean(file),
    /** Chaves prontas primeiro; se todas estão esgotadas, a que volta antes. */
    ordered(provider, scope) {
      return keysOf(provider).map((k) => k.key).sort((a, b) => {
        const [ua, ub] = [until(a, scope), until(b, scope)].map((u) => (u > now() ? u : 0));
        return ua - ub;
      });
    },
    exhaust(key, scope, ms) {
      resting.set(key, { ...resting.get(key), [scope]: now() + ms });
    },
    add(provider, key, label) {
      const value = String(key || "").trim();
      if (!PROVIDERS[provider]) throw new Error("Provedor desconhecido");
      if (!/^\S{10,400}$/.test(value)) throw new Error("Chave inválida");
      if (keysOf(provider).some((k) => k.key === value)) throw new Error("Essa chave já está cadastrada");
      added.push({ id: randomUUID(), provider, key: value, label: String(label || "").slice(0, 60) });
      fillEnv(provider);
      save();
    },
    remove(id) {
      const found = added.find((k) => k.id === id);
      if (!found) throw new Error("Chave não encontrada");
      added = added.filter((k) => k !== found);
      if (env[PROVIDERS[found.provider].env] === found.key) delete env[PROVIDERS[found.provider].env];
      fillEnv(found.provider);
      save();
    },
    /** Nunca devolve a chave inteira. */
    list() {
      return Object.entries(PROVIDERS).map(([provider, info]) => {
        const active = this.ordered(provider).find((key) => until(key) <= now());
        return {
          provider, label: info.label,
          keys: keysOf(provider).map((k) => ({
            id: k.id, label: k.label, server: Boolean(k.server), last4: k.key.slice(-4),
            status: k.key === active ? "em_uso" : until(k.key) > now() ? "esgotada" : "reserva",
            returnsAt: until(k.key) > now() ? new Date(until(k.key)).toISOString() : null,
          })),
        };
      });
    },
  };
}

async function exhaustedFor(response) {
  if (response.status === 429) return { ms: 5 * MINUTE };
  if ([401, 402, 403].includes(response.status)) return { ms: 60 * MINUTE };
  if (response.status === 400 && /api[ _]key (not valid|expired)|API_KEY_INVALID/i.test(await response.clone().text())) return { ms: 60 * MINUTE, everywhere: true };
  return null;
}

export function rotatingFetch(pool, fetcher) {
  return async (input, init) => {
    if (!(typeof input === "string" || input instanceof URL)) return fetcher(input, init);
    let url;
    try { url = new URL(input); } catch { return fetcher(input, init); }
    const provider = Object.keys(PROVIDERS).find((id) => PROVIDERS[id].host === url.hostname);
    if (!provider) return fetcher(input, init);

    const headers = new Headers(init?.headers);
    const bearer = /^Bearer (.+)$/i.exec(headers.get("authorization") || "")?.[1];
    const used = url.searchParams.get("key") || headers.get("x-goog-api-key") || headers.get("lovable-api-key") || bearer;
    const keys = pool.ordered(provider, url.pathname);
    // Chave que não é do painel nem do servidor passa direto.
    if (!keys.includes(used)) return fetcher(input, init);

    let response;
    for (const key of keys) {
      if (url.searchParams.has("key")) url.searchParams.set("key", key);
      for (const name of ["x-goog-api-key", "lovable-api-key"]) if (headers.has(name)) headers.set(name, key);
      if (bearer) headers.set("authorization", `Bearer ${key}`);
      response = await fetcher(url.toString(), { ...init, headers });
      const failed = await exhaustedFor(response);
      if (!failed) return response;
      pool.exhaust(key, failed.everywhere ? "*" : url.pathname, failed.ms);
      if (init?.signal?.aborted) break;
    }
    return response;
  };
}

export const keyPool = createKeyPool();
