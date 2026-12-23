import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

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

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let authChanged = false;
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      authChanged = true;
      setUser(buildUser(session?.user ?? null));
      setLoading(false);
    });
    // Uma consulta iniciada antes do login não pode apagar a nova sessão.
    supabase.auth.getUser().then(({ data, error }) => {
      if (!active || authChanged) return;
      setUser(error ? null : buildUser(data?.user ?? null));
    }).catch(() => {
      if (active && !authChanged) setUser(null);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);


  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    const built = buildUser(data.user);
    if (!built || !data.session) throw new Error("Não foi possível iniciar sua sessão. Tente entrar novamente.");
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
