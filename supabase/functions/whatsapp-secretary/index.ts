import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { GatewayError } from "npm:@lovable.dev/ai-gateway@0.4.1";
import { cloudText } from "../_shared/cloud-text.ts";
import { buildSecretaryInput, SECRETARY_MODEL, SECRETARY_PROMPT } from "../_shared/secretary-policy.ts";

const railway = "https://baileys-whatsapp-production-a91ccddd.up.railway.app";
const turn = z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(16000) });
const preview = z.object({ action: z.literal("preview"), message: z.string().trim().min(1).max(16000), history: z.array(turn).max(20).default([]) }).strict();
const webhook = z.object({ token: z.string().max(512).optional(), phone: z.string().min(1).max(100), jid: z.string().min(1).max(150),
  message_id: z.string().min(1).max(150), text: z.string().trim().min(1).max(16000) }).passthrough();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function matchesSecret(value: string, expected: string) {
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(value), digest(expected)]);
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
  const raw = await req.json().catch(() => null);
  if (!raw || typeof raw !== "object") return json({ error: "Pedido inválido." }, 400);
  if (raw.action === "preview") {
    const authorization = req.headers.get("Authorization") || "";
    const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authorization } } });
    const { data, error } = await client.auth.getUser(authorization.replace(/^Bearer\s+/i, ""));
    if (error || !data.user) return json({ error: "Entre no painel para testar a secretária." }, 401);
    const parsed = preview.safeParse(raw);
    if (!parsed.success) return json({ error: "Mensagem inválida.", fields: parsed.error.flatten().fieldErrors }, 400);
    try {
      const reply = await cloudText(buildSecretaryInput(parsed.data.history, parsed.data.message), SECRETARY_PROMPT);
      return json({ ok: true, reply, model: SECRETARY_MODEL });
    } catch (error) { return failure(error); }
  }
  const secret = Deno.env.get("BAILEYS_INTERNAL_TOKEN");
  if (!secret) return json({ ok: false, error: "Token do Railway ainda não configurado na nuvem." }, 503);
  const supplied = req.headers.get("x-internal-token") || (typeof raw.token === "string" ? raw.token : "");
  if (!await matchesSecret(supplied, secret)) return json({ ok: false, error: "Não autorizado." }, 401);
  const parsed = webhook.safeParse(raw);
  if (!parsed.success) return json({ ok: false, error: "Mensagem de texto inválida.", fields: parsed.error.flatten().fieldErrors }, 400);
  const { jid, message_id, text, phone } = parsed.data;
  if (!/^\d+(?::\d+)?@(s\.whatsapp\.net|lid)$/.test(jid)) return json({ ok: true, ignored: true });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: claimed, error: claimError } = await db.from("whatsapp_secretary_turns")
    .insert({ jid, message_id, user_text: text }).select("id").single();
  if (claimError) {
    if (claimError.code === "23505") return json({ ok: true, ignored: true, reason: "Mensagem já recebida ou atendimento anterior ainda pendente; nenhum reenvio automático." });
    return json({ ok: false, error: "Não foi possível registrar a mensagem." }, 500);
  }
  try {
    const { data: rows, error: historyError } = await db.from("whatsapp_secretary_turns")
      .select("user_text,reply").eq("jid", jid).eq("status", "delivered").order("created_at", { ascending: false }).limit(10);
    if (historyError) throw new Error("Histórico indisponível.");
    const history = (rows || []).reverse().flatMap(row => [
      { role: "user" as const, content: row.user_text }, { role: "assistant" as const, content: row.reply || "" },
    ]);
    const reply = await cloudText(buildSecretaryInput(history, text), SECRETARY_PROMPT);
    const { error: saveError } = await db.from("whatsapp_secretary_turns").update({ reply }).eq("id", claimed.id);
    if (saveError) throw new Error("Não foi possível guardar a resposta.");
    const sent = await fetch(`${railway}/send-text`, { method: "POST", headers: { "Content-Type": "application/json", "x-internal-token": secret }, body: JSON.stringify({ phone, jid, text: reply }) });
    const body = await sent.json().catch(() => null);
    if (!sent.ok || !body || body.ok === false || body.success === false || body.error || !(body.ok || body.success || body.id || body.key?.id)) throw new Error("Railway não confirmou a entrega.");
    const { error: deliveredError } = await db.from("whatsapp_secretary_turns").update({ status: "delivered" }).eq("id", claimed.id);
    if (deliveredError) throw new Error("Não foi possível confirmar o registro da entrega.");
    return json({ ok: true, sent: true, model: SECRETARY_MODEL });
  } catch (error) {
    await db.from("whatsapp_secretary_turns").update({ status: "blocked" }).eq("id", claimed.id);
    // 200 prevents sidecar retries from generating or sending again after an uncertain outcome.
    const result = failure(error); const payload = await result.json();
    return json({ ok: false, ...payload, review_required: true });
  }
});

function failure(error: unknown) {
  if (error instanceof GatewayError) {
    console.error("[whatsapp-secretary]", { code: error.code, ids: error.ids, outcome: error.outcome });
    if (error.httpStatus === 402) return json({ error: "Créditos de IA insuficientes; atendimento pausado." }, 402);
    if (error.httpStatus === 429) return json({ error: "Limite temporário da IA; aguarde antes de tentar novamente." }, 429);
  }
  return json({ error: "Não foi possível concluir o atendimento. Verifique a conexão antes de tentar novamente." }, 502);
}