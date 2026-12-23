import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/kenia/contexts/AuthContext";

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  apiPost: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      signUp: mocks.signUp,
      signOut: mocks.signOut,
      getUser: mocks.getUser,
      onAuthStateChange: mocks.onAuthStateChange,
    },
  },
}));

vi.mock("@/kenia/lib/api", () => ({ api: { post: mocks.apiPost } }));

function setup() {
  const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;
  return renderHook(() => useAuth(), { wrapper });
}

describe("autenticação pelo Lovable Cloud", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mocks.signOut.mockResolvedValue({ error: null });
  });

  it("não tenta o login antigo quando o Cloud rejeita as credenciais", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: new Error("Invalid login credentials"),
    });
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await expect(result.current.login("pessoa@example.com", "senha-invalida")).rejects.toThrow("Invalid login credentials");
    });
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("cadastro sem sessão pede confirmação e não tenta entrar automaticamente", async () => {
    mocks.signUp.mockResolvedValue({ data: { user: { id: "novo-usuario" }, session: null }, error: null });
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));

    let registration: any;
    await act(async () => {
      registration = await result.current.register({
        name: "Pessoa Teste",
        email: "pessoa@example.com",
        password: "senha-segura",
        oab: "123456/SP",
      });
    });
    expect(registration).toEqual({ needsEmailConfirmation: true });
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
    expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ emailRedirectTo: window.location.origin }),
    }));
  });

  it("consulta antiga não apaga uma sessão iniciada durante o login", async () => {
    let resolveUser: (value: any) => void;
    mocks.getUser.mockReturnValue(new Promise((resolve) => { resolveUser = resolve; }));
    const { result } = setup();
    const callback = mocks.onAuthStateChange.mock.calls[0][0];
    await act(async () => {
      callback("SIGNED_IN", { user: { id: "usuario-autenticado", email: "pessoa@example.com" } });
    });
    expect(result.current.user.id).toBe("usuario-autenticado");
    await act(async () => { resolveUser({ data: { user: null }, error: null }); });
    expect(result.current.user.id).toBe("usuario-autenticado");
    expect(result.current.loading).toBe(false);
  });

  it("não aceita usuário antigo salvo no navegador como sessão autenticada", async () => {
    localStorage.setItem("auth_provider", "mongodb");
    localStorage.setItem("lf_user", JSON.stringify({ id: "usuario-antigo" }));
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(mocks.getUser).toHaveBeenCalled();
  });

  it("normaliza espaços no e-mail e exige uma sessão para entrar", async () => {
    const user = { id: "usuario-autenticado", email: "pessoa@example.com" };
    mocks.signInWithPassword.mockResolvedValue({ data: { user, session: { user } }, error: null });
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { await result.current.login(" pessoa@example.com ", "senha-segura"); });
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "pessoa@example.com", password: "senha-segura" });
    expect(result.current.user.id).toBe(user.id);
  });

});
