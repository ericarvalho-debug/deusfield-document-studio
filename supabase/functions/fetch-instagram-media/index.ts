const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GRAPH_API_BASE = "https://graph.facebook.com/v20.0";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface InstagramMedia {
  id: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  media_url: string;
  like_count?: number;
  comments_count?: number;
  thumbnail_url?: string;
  permalink: string;
  caption?: string;
  timestamp: string;
  children?: { data: InstagramMedia[] };
}

async function getUserAccount(
  authHeader: string
): Promise<{ token: string; igUserId: string | null } | null> {
  try {
    const supabaseRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        Authorization: authHeader,
        apikey: SUPABASE_SERVICE_ROLE_KEY,
      },
    });
    const userData = await supabaseRes.json();
    if (!userData.id) return null;

    const accountsRes = await fetch(
      `${SUPABASE_URL}/rest/v1/instagram_accounts?user_id=eq.${userData.id}&select=access_token,ig_user_id`,
      {
        headers: {
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          apikey: SUPABASE_SERVICE_ROLE_KEY,
        },
      }
    );
    const accounts = await accountsRes.json();
    if (accounts?.length > 0 && accounts[0].access_token) {
      return {
        token: accounts[0].access_token,
        igUserId: accounts[0].ig_user_id || null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function mapSessionNode(node: any): InstagramMedia {
  const isVideo = node.__typename === "GraphVideo" || node.is_video;
  const isCarousel = node.__typename === "GraphSidecar";
  const permalink = node.shortcode ? `https://www.instagram.com/p/${node.shortcode}/` : "";
  const timestamp = node.taken_at_timestamp
    ? new Date(node.taken_at_timestamp * 1000).toISOString()
    : new Date().toISOString();

  return {
    id: node.id,
    media_type: isCarousel ? "CAROUSEL_ALBUM" : isVideo ? "VIDEO" : "IMAGE",
    media_url: node.display_url || node.thumbnail_src || "",
    thumbnail_url: node.thumbnail_src || node.display_url || "",
    permalink,
    caption: node.edge_media_to_caption?.edges?.[0]?.node?.text,
    timestamp,
    like_count: node.edge_liked_by?.count ?? node.edge_media_preview_like?.count,
    comments_count: node.edge_media_to_comment?.count,
    children: isCarousel
      ? (node.edge_sidecar_to_children?.edges || []).map(({ node: child }: any) => ({
          id: child.id,
          media_type: child.is_video ? "VIDEO" : "IMAGE",
          media_url: child.display_url || child.thumbnail_src || "",
          thumbnail_url: child.thumbnail_src || child.display_url || "",
          permalink: child.shortcode
            ? `https://www.instagram.com/p/${child.shortcode}/`
            : permalink,
          timestamp,
        }))
      : undefined,
  };
}

// "Modo fácil": usa o cookie sessionid do próprio usuário (sem criar app Meta).
async function fetchViaSession(username: string, sessionId: string) {
  const headers = {
    "x-ig-app-id": "936619743392459",
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    Accept: "*/*",
    "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
    Referer: "https://www.instagram.com/",
    Cookie: `sessionid=${sessionId.trim()};`,
  };

  const endpoints = [
    `https://i.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`,
    `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`,
  ];

  let lastError = "Não foi possível consultar o Instagram.";
  for (const url of endpoints) {
    try {
      const res = await fetch(url, { headers });
      const text = await res.text();
      let data: any = null;
      try {
        data = JSON.parse(text);
      } catch {}

      if (data?.data?.user) {
        return { user: data.data.user, error: null };
      }
      if (data?.message) {
        lastError = String(data.message);
      } else if (res.status === 401 || res.status === 403 || /login/i.test(text.slice(0, 800))) {
        lastError = "Sessão do Instagram inválida ou expirada. Copie um novo sessionid.";
      } else if (res.status === 404) {
        lastError = `Perfil @${username} não encontrado.`;
      } else {
        lastError = `Instagram respondeu ${res.status}.`;
      }
    } catch (e) {
      lastError = String(e);
    }
  }
  return { user: null, error: lastError };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "No authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const { username, access_token, session_id, limit = 25 } = body;

    if (!username) {
      return new Response(JSON.stringify({ error: "username obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cleanUsername = String(username).replace(/^@/, "").trim();
    const sessionId = typeof session_id === "string" ? session_id.trim() : "";
    const maxItems = Number(limit) || 25;

    // Modo fácil: sessionid do Instagram colado pelo usuário (sem app Meta).
    if (!access_token && sessionId) {
      const { user, error } = await fetchViaSession(cleanUsername, sessionId);
      if (!user) {
        return new Response(JSON.stringify({
          error: "Sessão do Instagram inválida",
          message: error,
          hint: "Abra o Instagram no navegador, copie o cookie 'sessionid' e cole novamente.",
        }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const media = (user.edge_owner_to_timeline_media?.edges || [])
        .slice(0, maxItems)
        .map(({ node }: any) => mapSessionNode(node));

      return new Response(JSON.stringify({
        success: true,
        source: "session",
        username: user.username,
        account_type: user.is_business_account ? "BUSINESS" : null,
        media_count: user.edge_owner_to_timeline_media?.count,
        media,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let token = access_token;
    let igUserId: string | null = null;

    if (!token) {
      const account = await getUserAccount(authHeader);
      token = account?.token ?? null;
      igUserId = account?.igUserId ?? null;
    }

    if (!token) {
      return new Response(JSON.stringify({
        error: "Instagram não conectado",
        message: "Conecte o Instagram no modo fácil (cookie sessionid) para baixar posts de concorrentes.",
        steps: [
          "1. Clique em 'Login fácil do Instagram' nesta página",
          "2. Abra instagram.com logado no navegador",
          "3. DevTools → Application → Cookies → copie o valor de 'sessionid'",
          "4. Cole no campo e salve — não precisa criar app Meta"
        ],
        hint: "Alternativa oficial: conectar via OAuth na página Criativos."
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!igUserId) {
      const meRes = await fetch(`${GRAPH_API_BASE}/me?fields=id&access_token=${token}`);
      const meData = await meRes.json();
      igUserId = meData.id || null;
    }

    if (!igUserId) {
      return new Response(JSON.stringify({
        error: "Token do Instagram inválido",
        message: "Reconecte sua conta Instagram na página 'Criativos'.",
      }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const discoveryUrl = new URL(`${GRAPH_API_BASE}/${igUserId}`);
    discoveryUrl.searchParams.set(
      "fields",
      `business_discovery.username(${cleanUsername}){id,username,media_count,media{id,media_type,media_url,thumbnail_url,permalink,caption,timestamp,like_count,comments_count,children{id,media_type,media_url,thumbnail_url}}}`
    );
    discoveryUrl.searchParams.set("access_token", token);

    const discoveryRes = await fetch(discoveryUrl.toString());
    const discoveryData = await discoveryRes.json();

    if (discoveryData.error) {
      return new Response(JSON.stringify({
        error: "Erro ao buscar mídia do Instagram",
        details: discoveryData.error,
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const discovery = discoveryData.business_discovery;

    if (!discovery) {
      return new Response(JSON.stringify({
        error: "Perfil não encontrado",
        message: `@${cleanUsername} não existe ou não é uma conta pública/profissional do Instagram.`,
      }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const mediaItems = (discovery.media?.data || []).slice(0, Number(limit) || 25);

    const processedMedia: InstagramMedia[] = mediaItems.map((item: any) => ({
      id: item.id,
      media_type: item.media_type,
      media_url: item.media_url,
      thumbnail_url: item.thumbnail_url,
      like_count: item.like_count,
      comments_count: item.comments_count,
      permalink: item.permalink,
      caption: item.caption,
      timestamp: item.timestamp,
      children: item.children?.data ? item.children.data.map((child: any) => ({
        id: child.id,
        media_type: child.media_type,
        media_url: child.media_url,
        thumbnail_url: child.thumbnail_url,
        permalink: child.permalink || item.permalink,
        caption: child.caption,
        timestamp: child.timestamp || item.timestamp,
      })) : undefined,
    }));

    return new Response(JSON.stringify({
      success: true,
      username: discovery.username,
      account_type: discovery.account_type ?? null,
      media_count: discovery.media_count,
      media: processedMedia,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
