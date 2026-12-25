// Ponte entre o painel e o Baileys no Railway: o token fica só no servidor.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3.25.76";
import { isWhatsappOwner } from "../_shared/whatsapp-owner.ts";

const RAILWAY = "https://baileys-whatsapp-production-a91ccddd.up.railway.app/api/whatsapp/baileys";
const Body = z.object({ action: z.enum(["status", "qr", "reconnect", "refresh", "logout"]) }).strict();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data, error } = await client.auth.getUser(jwt);
  if (error || !data.user) return json({ error: "Entre no painel para acessar o WhatsApp." }, 401);
  if (!isWhatsappOwner(data.user.email, Boolean(data.user.email_confirmed_at), Deno.env.get("WHATSAPP_OWNER_EMAILS"))) {
    return json({ error: "Esta conta não tem permissão para controlar o WhatsApp." }, 403);
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Pedido inválido.", fields: parsed.error.flatten().fieldErrors }, 400);
  const token = Deno.env.get("BAILEYS_INTERNAL_TOKEN");
  if (!token) return json({ error: "Token do Railway não configurado." }, 503);

  const { action } = parsed.data;
  try {
    const response = await fetch(`${RAILWAY}/${action}`, {
      method: action === "status" || action === "qr" ? "GET" : "POST",
      headers: { "x-internal-token": token },
      signal: AbortSignal.timeout(20_000),
    });
    // Um 401 do Railway não é sessão expirada no painel; devolve como falha do serviço.
    if (response.status === 401) return json({ error: "O Railway recusou o token. Confira BAILEYS_INTERNAL_TOKEN." }, 502);
    const payload = await response.json().catch(() => null);
    if (!payload) return json({ error: "O Railway devolveu uma resposta inválida." }, 502);
    return json(payload, response.ok ? 200 : 502);
  } catch (failure) {
    console.error("[whatsapp-proxy]", action, failure instanceof Error ? failure.message : failure);
    return json({ error: "O serviço do WhatsApp no Railway não respondeu." }, 502);
  }
});
