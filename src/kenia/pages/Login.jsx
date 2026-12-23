import { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/kenia/contexts/AuthContext";
import { api } from "@/kenia/lib/api";
import { lovable } from "@/integrations/lovable";
import { shouldUseExternalGoogleOAuth, signInWithExternalGoogleOAuth } from "@/kenia/lib/externalGoogleOAuth";
import { Button } from "@/kenia/components/ui/button";
import { Input } from "@/kenia/components/ui/input";
import { Label } from "@/kenia/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/kenia/components/ui/tabs";
import { Card } from "@/kenia/components/ui/card";
import BibleVerseBox from "@/kenia/components/BibleVerseBox";
import { Gem, ArrowRight, Cross } from "lucide-react";
import { toast } from "sonner";
import VERSES from "@/kenia/data/verses.json";

const DAILY_PROMISE_KEY = "kenia.daily_promise";

function DailyPromise() {
  const verse = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    try {
      const stored = JSON.parse(localStorage.getItem(DAILY_PROMISE_KEY) || "null");
      if (stored && stored.date === today) return stored.verse;
    } catch {}
    const idx = Math.floor(Math.random() * VERSES.length);
    const v = VERSES[idx];
    try { localStorage.setItem(DAILY_PROMISE_KEY, JSON.stringify({ date: today, verse: v })); } catch {}
    return v;
  }, []);

  if (!verse) return null;

  return (
    <div className="mx-auto w-full max-w-[360px] mb-5 animate-fade-up">
      <div className="relative overflow-hidden rounded-xl border border-amber-200/60 bg-gradient-to-br from-amber-50/80 via-white to-amber-50/50 p-4 shadow-[0_4px_20px_-6px_rgba(180,140,60,0.2)]">
        <div className="absolute -top-2 -right-2 opacity-10">
          <Cross className="w-16 h-16 text-amber-700 rotate-12" />
        </div>
        <div className="flex items-start gap-3">
          <div className="shrink-0 mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-amber-600 shadow-sm">
            <Cross className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-700">
              Promessa de Deus para hoje
            </p>
            <p className="mt-1.5 font-serif text-[14px] leading-relaxed text-nude-800 italic">
              "{verse.texto}"
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-amber-600">
              {verse.livro} {verse.capitulo}:{verse.versiculo}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

const HERO_IMG =
  "/assets/escritorio-hero.jpg";
const LOGO_IMG =
  "/images/kenia-garcia/logo-kg.png";

export default function Login() {
  const navigate = useNavigate();
  const { login, register, user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authTab, setAuthTab] = useState("login");
  const [loginData, setLoginData] = useState({ email: "", password: "" });

  const [regData, setRegData] = useState({ name: "", email: "", password: "", oab: "" });

  const handleForgotPassword = async () => {
    const email = (loginData.email || "").trim();
    if (!email) {
      toast.error("Digite seu e-mail no campo acima para receber o link");
      return;
    }
    setLoading(true);
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("E-mail de recuperação enviado. Verifique sua caixa de entrada.");
    } catch (err) {
      const msg = String(err?.message || "").toLowerCase();
      if (msg.includes("rate") || msg.includes("limit")) {
        toast.error("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
      } else {
        toast.error(err?.message || "Erro ao enviar e-mail");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setAuthError("");
    try {
      await login(loginData.email, loginData.password);
      toast.success("Bem-vinda de volta");
      const done = localStorage.getItem("onboarding_done");
      navigate(done ? "/app" : "/app/onboarding");
    } catch (err) {
      const msg = String(err?.message || "").toLowerCase();
      const message = msg.includes("invalid login credentials")
        ? "E-mail ou senha incorretos. Se você ainda não criou uma conta neste app, clique em Criar conta. Se já criou, use Esqueci minha senha."
        : msg.includes("email not confirmed")
        ? "Confirme sua conta pelo link enviado ao seu e-mail antes de entrar. Verifique também a pasta de spam."
        : msg.includes("rate") || msg.includes("limit")
        ? "Muitas tentativas. Aguarde alguns minutos e tente novamente."
        : "Não foi possível entrar. Verifique sua conexão e tente novamente.";
      setAuthError(message);
      toast.error(message);
    } finally { setLoading(false); }
  };
  // Após o callback do Google, o lovable SDK detecta os tokens na URL e dispara
  // onAuthStateChange. Quando o user ficar disponível, encaminhamos para /app.
  useEffect(() => {
    if (user) {
      const done = localStorage.getItem("onboarding_done");
      navigate(done ? "/app" : "/app/onboarding", { replace: true });
    }
  }, [user, navigate]);

  const handleOAuth = async (provider) => {
    setLoading(true);
    try {
      const result = provider === "google" && shouldUseExternalGoogleOAuth()
        ? await signInWithExternalGoogleOAuth()
        : await lovable.auth.signInWithOAuth(provider, {
            redirect_uri: `${window.location.origin}/login`,
          });
      if (result?.error) throw result.error;
      if (result?.redirected) return;
      const done = localStorage.getItem("onboarding_done");
      navigate(done ? "/app" : "/app/onboarding");
    } catch (err) {
      toast.error(err?.message || `Erro ao entrar com ${provider}`);
      setLoading(false);
    }
  };
  const handleGoogle = () => handleOAuth("google");
  const handleApple = () => handleOAuth("apple");



  const handleRegister = async (e) => {
    e.preventDefault();
    if (!regData.name || !regData.email || regData.password.length < 6) {
      toast.error("Preencha nome, e-mail e senha (mín. 6 caracteres)"); return;
    }
    setLoading(true);
    try {
      const result = await register(regData);
      if (result?.needsEmailConfirmation) {
        toast.success("Conta criada. Confirme o link enviado ao seu e-mail antes de entrar.");
        setLoginData({ email: regData.email.trim(), password: "" });
        setAuthError("Conta criada. Abra o link de confirmação enviado ao seu e-mail e depois entre com sua senha.");
        setAuthTab("login");
        setRegData((current) => ({ ...current, password: "" }));
        return;
      }
      toast.success("Conta criada. Vamos configurar seu escritório.");
      navigate("/app/onboarding");
    } catch (err) {
      const msg = String(err?.message || "").toLowerCase();
      if (msg.includes("rate") || msg.includes("limit")) {
        toast.error("Muitas tentativas. Aguarde alguns minutos e tente novamente.");
      } else {
        toast.error(err?.message || "Erro no cadastro");
      }
    } finally { setLoading(false); }
  };


  return (
    <div className="min-h-screen bg-background flex" data-testid="login-page">
      {/* Hero — with Dra. Kênia image */}
      <div
        className="relative z-10 max-w-7xl mx-auto px-6 md:px-12 lg:px-16"
      >
        <div class="-mx-6 md:-mx-12 lg:-mx-16 mb-10 overflow-hidden bg-brown-dark xl:hidden">
          <div class="relative h-[520px] md:h-[640px] lg:h-[720px]">
            <img
              src={HERO_IMG}
              alt="Dra. Kênia Garcia - Advogada"
              className="w-full h-full object-cover object-[center_10%] brightness-110 md:object-[center_15%] lg:object-[center_12%]"
              loading="eager"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-brown-dark/65 via-transparent to-transparent"></div>
          </div>
        </div>
        <div className="flex items-start xl:min-h-screen xl:items-center">
          <div className="max-w-xl">
            <h1 className="font-heading text-5xl md:text-6xl lg:text-7xl font-light text-cream leading-tight mb-6">
              Justice with <em className="italic text-gold-gradient not-italic">faith</em>,
              <br />
              <span className="text-gold-gradient">compassion</span>
              and <span className="text-gold-gradient underline decoration-1 underline-offset-8">purpose</span>.
            </h1>
            <p className="text-cream-muted text-lg md:text-xl max-w-lg mb-10 leading-relaxed font-light">
              +15 years of experience in Family & Estate Law, Social Security and Banking Law. Personalized service throughout Brazil.
            </p>
            <a
              href="https://wa.me/5564999881043?text=Hello%2C%20I%20would%20like%20to%20schedule%20a%20consultation."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-[#8b6914] to-[#e8d090] text-primary-foreground font-medium rounded-sm hover:from-[#7a5c10] hover:to-[#d4bc7c] transition-all duration-300 tracking-wide text-sm cursor-pointer"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                className="lucide lucide-message-circle"
              >
                <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"></path>
              </svg>
              TALK TO A SPECIALIST
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                className="lucide lucide-arrow-right"
              >
                <path d="M5 12h14"></path>
                <path d="m12 5 7 7-7 7"></path>
              </svg>
            </a>
          </div>
        </div>
      </div>

      {/* Form side — cream paper */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12 paper-grain">
        <div className="w-full max-w-md animate-fade-up">
          <div className="lg:hidden mb-8 flex items-center gap-3">
            <img
              src={LOGO_IMG}
              alt="Kênia Garcia Advocacia"
              className="w-12 h-12 rounded-md object-cover ring-1 ring-gold-300/40"
              data-testid="login-logo-mobile"
            />
            <span className="font-serif text-2xl text-nude-900">Kênia Garcia</span>
          </div>

          <div className="mb-8">
            <div className="overline text-gold-600 mb-3">Acesso ao painel</div>
            <h1 className="font-serif text-4xl text-nude-900 leading-tight">
              Boa volta<span className="text-gold-500">.</span>
            </h1>
            <p className="text-sm text-nude-500 mt-2 font-sans-body">
              Seu estúdio jurídico inteligente te aguarda.
            </p>
          </div>

          <BibleVerseBox />

          <DailyPromise />

          <Card className="p-8 border-nude-200 shadow-sm shadow-nude-900/5 bg-card">
            <Tabs value={authTab} onValueChange={(value) => { setAuthTab(value); setAuthError(""); }}>
              <TabsList
                className="grid w-full grid-cols-2 bg-nude-100 border border-nude-200"
                data-testid="auth-tabs"
              >
                <TabsTrigger
                  value="login"
                  data-testid="tab-login"
                  className="data-[state=active]:bg-card data-[state=active]:text-gold-600 data-[state=active]:shadow-sm text-nude-600 font-medium"
                >
                  Entrar
                </TabsTrigger>
                <TabsTrigger
                  value="register"
                  data-testid="tab-register"
                  className="data-[state=active]:bg-card data-[state=active]:text-gold-600 data-[state=active]:shadow-sm text-nude-600 font-medium"
                >
                  Criar conta
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="mt-6">
                <form onSubmit={handleLogin} className="space-y-5" data-testid="login-form">
                  <div>
                    <Label htmlFor="login-email" className="text-nude-700 font-medium text-xs tracking-wider uppercase">
                      E-mail
                    </Label>
                    <Input
                      type="email"
                      value={loginData.email}
                      onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                      id="login-email"
                      autoComplete="email"
                      required
                      data-testid="login-email"
                      className="mt-1.5 h-11 bg-card border-nude-200 focus-visible:ring-gold-400"
                    />
                  </div>
                  <div>
                    <Label htmlFor="login-password" className="text-nude-700 font-medium text-xs tracking-wider uppercase">
                      Senha
                    </Label>
                    <Input
                      type="password"
                      value={loginData.password}
                      onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                      id="login-password"
                      autoComplete="current-password"
                      required
                      data-testid="login-password"
                      className="mt-1.5 h-11 bg-card border-nude-200 focus-visible:ring-gold-400"
                    />
                  </div>
                  {authError && <p role="alert" className="text-sm text-nude-700">{authError}</p>}
                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-600 hover:to-gold-700 text-white font-medium shadow-sm shadow-gold-900/10 transition-all"
                    data-testid="login-submit"
                  >
                    {loading ? "Entrando..." : "Acessar painel"}
                    <ArrowRight className="ml-2 w-4 h-4" />
                  </Button>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    disabled={loading}
                    className="w-full text-xs text-gold-700 hover:text-gold-800 underline-offset-2 hover:underline text-right"
                    data-testid="login-forgot"
                  >
                    Esqueci minha senha
                  </button>
                  <div className="relative my-2">
                    <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-nude-200" /></div>
                    <div className="relative flex justify-center text-xs"><span className="bg-card px-2 text-nude-500 uppercase tracking-wider">ou</span></div>
                  </div>
                  <Button
                    type="button"
                    onClick={handleGoogle}
                    disabled={loading}
                    variant="outline"
                    className="w-full h-11 border-nude-200 hover:bg-nude-50 text-nude-800 font-medium"
                    data-testid="login-google"
                  >
                    <svg className="mr-2 w-4 h-4" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                    Entrar com Google
                  </Button>
                  <Button
                    type="button"
                    onClick={handleApple}
                    disabled={loading}
                    variant="outline"
                    className="w-full h-11 border-nude-200 hover:bg-nude-50 text-nude-800 font-medium"
                    data-testid="login-apple"
                  >
                    <svg className="mr-2 w-4 h-4" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 12.04c-.03-2.96 2.42-4.39 2.53-4.46-1.38-2.02-3.53-2.3-4.29-2.32-1.82-.18-3.56 1.07-4.49 1.07-.94 0-2.36-1.05-3.88-1.02-2 .03-3.84 1.16-4.87 2.95-2.08 3.6-.53 8.93 1.49 11.85.99 1.43 2.16 3.03 3.69 2.97 1.49-.06 2.05-.96 3.85-.96 1.8 0 2.3.96 3.87.93 1.6-.03 2.61-1.45 3.59-2.89 1.13-1.66 1.6-3.27 1.62-3.36-.04-.02-3.11-1.19-3.14-4.72zM14.31 3.5c.83-1 1.39-2.4 1.23-3.78-1.19.05-2.62.79-3.48 1.79-.77.89-1.44 2.31-1.26 3.66 1.32.1 2.68-.67 3.51-1.67z"/></svg>
                    Entrar com Apple
                  </Button>

                </form>
              </TabsContent>

              <TabsContent value="register" className="mt-6">
                <form onSubmit={handleRegister} className="space-y-5" data-testid="register-form">
                  <div>
                    <Label className="text-nude-700 font-medium text-xs tracking-wider uppercase">
                      Nome completo
                    </Label>
                    <Input
                      value={regData.name}
                      onChange={(e) => setRegData({ ...regData, name: e.target.value })}
                      data-testid="register-name"
                      className="mt-1.5 h-11 bg-card border-nude-200 focus-visible:ring-gold-400"
                    />
                  </div>
                  <div>
                    <Label className="text-nude-700 font-medium text-xs tracking-wider uppercase">
                      E-mail
                    </Label>
                    <Input
                      type="email"
                      value={regData.email}
                      onChange={(e) => setRegData({ ...regData, email: e.target.value })}
                      data-testid="register-email"
                      className="mt-1.5 h-11 bg-card border-nude-200 focus-visible:ring-gold-400"
                    />
                  </div>
                  <div>
                    <Label className="text-nude-700 font-medium text-xs tracking-wider uppercase">
                      OAB (opcional)
                    </Label>
                    <Input
                      placeholder="Ex: 123456/SP"
                      value={regData.oab}
                      onChange={(e) => setRegData({ ...regData, oab: e.target.value })}
                      data-testid="register-oab"
                      className="mt-1.5 h-11 bg-card border-nude-200 focus-visible:ring-gold-400"
                    />
                  </div>
                  <div>
                    <Label className="text-nude-700 font-medium text-xs tracking-wider uppercase">
                      Senha
                    </Label>
                    <Input
                      type="password"
                      value={regData.password}
                      onChange={(e) => setRegData({ ...regData, password: e.target.value })}
                      data-testid="register-password"
                      className="mt-1.5 h-11 bg-card border-nude-200 focus-visible:ring-gold-400"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-600 hover:to-gold-700 text-white font-medium shadow-sm transition-all"
                    data-testid="register-submit"
                  >
                    {loading ? "Criando..." : "Criar conta"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </Card>
        </div>
      </div>
    </div>
  );
}
