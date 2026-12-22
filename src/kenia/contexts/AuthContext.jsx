import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { api } from "@/kenia/lib/api";

const AuthContext = createContext(null);

function buildUser(authUser) {
  if (!authUser) return null;
  const meta = authUser.user_metadata || {};
  return {
    id: authUser.id,
    email: authUser.email,
    name: meta.name || meta.display_name || (authUser.email ? authUser.email.split("@")[0] : ""),
    oab: meta.oab || null,
  };
}

function buildMongoUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name || (u.email ? u.email.split("@")[0] : ""),
    oab: u.oab || null,
  };
}

function isNetworkError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("network error") ||
    msg.includes("transport error") ||
    msg.includes("fetch failed") ||
    !err?.status
  );
}

function isAuthError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  const code = String(err?.code || err?.name || "").toLowerCase();
  return (
    msg.includes("oauth_invalid_state") ||
    msg.includes("invalid state") ||
    msg.includes("session_not_found") ||
    msg.includes("session from session_id") ||
    msg.includes("jwt") ||
    code.includes("session_not_found") ||
    err?.status === 401 ||
    err?.status === 403
  );
}

const SUPABASE_TIMEOUT_MS = 6000;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("supabase_timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const provider = localStorage.getItem("auth_provider");
    if (provider === "mongodb") {
      const token = localStorage.getItem("lf_token");
      const stored = localStorage.getItem("lf_user");
      if (token && stored) {
        try { setUser(buildMongoUser(JSON.parse(stored))); } catch { setUser(null); }
      } else if (stored) {
        try { setUser(buildMongoUser(JSON.parse(stored))); } catch { setUser(null); }
      }
      setLoading(false);
      return;
    }
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(buildUser(session?.user ?? null));
    });
    // Valida a sessão atual no servidor. Se o session_id não existe mais
    // (session_not_found), limpa tokens locais e força novo login.
    supabase.auth.getUser().then(async ({ data, error }) => {
      if (error) {
        if (isAuthError(error)) {
          try { await supabase.auth.signOut(); } catch {}
          try {
            Object.keys(localStorage)
              .filter((k) => k.startsWith("sb-") && k.endsWith("-auth-token"))
              .forEach((k) => localStorage.removeItem(k));
          } catch {}
          setUser(null);
        }
      } else {
        setUser(buildUser(data?.user ?? null));
      }
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);


  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const built = buildUser(data.user);
    setUser(built);
    localStorage.setItem("auth_provider", "supabase");
    setLoading(false);
    return built;
  };

  const register = async (payload) => {
    const { email, password, name, oab } = payload;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { name, oab },
      },
    });
    if (error) throw error;
    if (!data.session) return { needsEmailConfirmation: true };
    const built = buildUser(data.user);
    setUser(built);
    localStorage.setItem("auth_provider", "supabase");
    setLoading(false);
    return built;
  };

  const logout = async () => {
    try { await supabase.auth.signOut(); } catch {}
    localStorage.removeItem("lf_token");
    localStorage.removeItem("lf_user");
    localStorage.removeItem("auth_provider");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
