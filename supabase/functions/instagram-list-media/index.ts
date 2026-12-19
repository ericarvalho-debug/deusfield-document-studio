import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "No authorization header" }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) {
    return new Response(JSON.stringify({ connected: false }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Check if user has Instagram account connected
  const { data: igAccount, error } = await supabase
    .from("instagram_accounts")
    .select("*")
    .eq("user_id", user.id)
    .single();

  if (error || !igAccount) {
    return new Response(JSON.stringify({ connected: false }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // If we have an access token, try to fetch user info to verify it's still valid
  if (igAccount.access_token) {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v20.0/me?fields=id,username,account_type,media_count&access_token=${igAccount.access_token}`
      );
      const data = await response.json();

      if (data.id) {
        return new Response(JSON.stringify({
          connected: true,
          account: {
            ig_user_id: data.id,
            ig_username: data.username,
            account_type: data.account_type,
            media_count: data.media_count,
            page_name: igAccount.page_name,
            page_id: igAccount.page_id,
          },
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    } catch {
      // Token might be expired, still return connected but with basic info
    }
  }

  return new Response(JSON.stringify({
    connected: true,
    account: {
      ig_user_id: igAccount.ig_user_id,
      ig_username: igAccount.ig_username,
      page_name: igAccount.page_name,
      page_id: igAccount.page_id,
    },
  }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});