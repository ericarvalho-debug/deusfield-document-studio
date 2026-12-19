import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const appId = Deno.env.get("INSTAGRAM_APP_ID")!;
const appSecret = Deno.env.get("INSTAGRAM_APP_SECRET")!;
const redirectUri = Deno.env.get("INSTAGRAM_REDIRECT_URI") || `${supabaseUrl}/functions/v1/instagram-oauth-callback`;

if (!appId || !appSecret) {
  throw new Error("INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET must be set in Supabase secrets");
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const errorDescription = url.searchParams.get("error_description");

  if (error) {
    return new Response(`
      <html><body style="font-family: system-ui; padding: 2rem; text-align: center;">
        <h1>Erro na autorização</h1>
        <p>${errorDescription || error}</p>
        <a href="/app/social-connect" style="color: #3b82f6;">Voltar</a>
      </body></html>
    `, { headers: { ...corsHeaders, 'Content-Type': 'text/html' }, status: 400 });
  }

  if (!code || !state) {
    return new Response(`
      <html><body style="font-family: system-ui; padding: 2rem; text-align: center;">
        <h1>Parâmetros inválidos</h1>
        <p>Código ou state não fornecidos.</p>
        <a href="/app/social-connect" style="color: #3b82f6;">Voltar</a>
      </body></html>
    `, { headers: { ...corsHeaders, 'Content-Type': 'text/html' }, status: 400 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  // Verify state matches user's stored state
  // We need to find the user by checking all users' metadata (or use a different approach)
  // For now, we'll exchange the code and then find the user

  try {
    // Exchange code for short-lived token
    const tokenUrl = new URL("https://graph.facebook.com/v20.0/oauth/access_token");
    tokenUrl.searchParams.set("client_id", appId);
    tokenUrl.searchParams.set("client_secret", appSecret);
    tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);

    const tokenRes = await fetch(tokenUrl.toString());
    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error?.message || "Failed to exchange code for token");
    }

    const shortLivedToken = tokenData.access_token;

    // Exchange for long-lived token (60 days)
    const longTokenUrl = new URL("https://graph.facebook.com/v20.0/oauth/access_token");
    longTokenUrl.searchParams.set("grant_type", "fb_exchange_token");
    longTokenUrl.searchParams.set("client_id", appId);
    longTokenUrl.searchParams.set("client_secret", appSecret);
    longTokenUrl.searchParams.set("fb_exchange_token", shortLivedToken);

    const longTokenRes = await fetch(longTokenUrl.toString());
    const longTokenData = await longTokenRes.json();

    const longLivedToken = longTokenData.access_token || shortLivedToken;
    const expiresIn = longTokenData.expires_in || 5184000; // 60 days default

    // Get user's pages (to find Instagram Business accounts)
    const pagesUrl = new URL("https://graph.facebook.com/v20.0/me/accounts");
    pagesUrl.searchParams.set("access_token", longLivedToken);
    pagesUrl.searchParams.set("fields", "id,name,instagram_business_account{id,username}");

    const pagesRes = await fetch(pagesUrl.toString());
    const pagesData = await pagesRes.json();

    if (!pagesData.data || pagesData.data.length === 0) {
      throw new Error("Nenhuma página do Facebook encontrada. Você precisa ter uma página para conectar o Instagram Business.");
    }

    // Find page with Instagram Business account
    let igAccount = null;
    let pageName = "";
    let pageId = "";

    for (const page of pagesData.data) {
      if (page.instagram_business_account) {
        igAccount = page.instagram_business_account;
        pageName = page.name;
        pageId = page.id;
        break;
      }
    }

    if (!igAccount) {
      throw new Error("Nenhuma conta Instagram Business encontrada nas páginas. Converta seu Instagram para conta profissional e vincule a uma página do Facebook.");
    }

    // Get Instagram user info
    const igUrl = new URL(`https://graph.facebook.com/v20.0/${igAccount.id}`);
    igUrl.searchParams.set("fields", "id,username,account_type,media_count");
    igUrl.searchParams.set("access_token", longLivedToken);

    const igRes = await fetch(igUrl.toString());
    const igData = await igRes.json();

    // We need to identify the user. Since we don't have a direct mapping from state to user,
    // we'll use the fact that the user just authenticated. In a real app, you'd store state->user mapping.
    // For this implementation, we'll use the service role to find users with matching state in metadata.

    // Find the user whose stored OAuth state matches (paginate through all users)
    let targetUser = null;
    let page = 1;
    while (!targetUser) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
      if (error || !data?.users?.length) break;
      targetUser = data.users.find((u) => u.user_metadata?.ig_oauth_state === state) || null;
      if (data.users.length < 1000) break;
      page++;
    }

    if (!targetUser) {
      // Fallback: try to get user from session cookie
      const authHeader = req.headers.get("cookie") || "";
      // This is a limitation - in production you'd store state in a table with user_id
      return new Response(`
        <html><body style="font-family: system-ui; padding: 2rem; text-align: center;">
          <h1>Sessão expirada</h1>
          <p>Não foi possível identificar seu usuário. Tente novamente.</p>
          <a href="/app/social-connect" style="color: #3b82f6;">Tentar novamente</a>
        </body></html>
      `, { headers: { ...corsHeaders, 'Content-Type': 'text/html' } });
    }

    // Save Instagram account
    const { error: upsertError } = await supabase
      .from("instagram_accounts")
      .upsert({
        user_id: targetUser.id,
        ig_user_id: igData.id,
        ig_username: igData.username,
        account_type: igData.account_type,
        media_count: igData.media_count,
        page_name: pageName,
        page_id: pageId,
        access_token: longLivedToken,
        token_expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });

    if (upsertError) {
      throw new Error(`Erro ao salvar conta: ${upsertError.message}`);
    }

    // Clear the oauth state
    await supabase.auth.admin.updateUserById(targetUser.id, {
      user_metadata: { ...targetUser.user_metadata, ig_oauth_state: null },
    });

    // Return success page that posts message to parent
    return new Response(`
      <html><body style="font-family: system-ui; padding: 2rem; text-align: center;">
        <h1 style="color: #10b981;">✅ Instagram Conectado!</h1>
        <p>@${igData.username} (${igData.account_type})</p>
        <p>Página: ${pageName}</p>
        <script>
          window.opener?.postMessage({ type: "instagram-connected" }, "*");
          setTimeout(() => window.close(), 1500);
        </script>
      </body></html>
    `, { headers: { ...corsHeaders, 'Content-Type': 'text/html' } });

  } catch (e) {
    console.error("Instagram OAuth callback error:", e);
    return new Response(`
      <html><body style="font-family: system-ui; padding: 2rem; text-align: center;">
        <h1 style="color: #ef4444;">Erro ao conectar</h1>
        <p>${e.message}</p>
        <a href="/app/social-connect" style="color: #3b82f6;">Tentar novamente</a>
      </body></html>
    `, { headers: { ...corsHeaders, 'Content-Type': 'text/html' }, status: 500 });
  }
});