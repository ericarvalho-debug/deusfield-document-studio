import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import { api, BACKEND_URL, HAS_BACKEND } from "@/kenia/lib/api";
import { Card } from "@/kenia/components/ui/card";
import { Button } from "@/kenia/components/ui/button";
import { Input } from "@/kenia/components/ui/input";
import { Label } from "@/kenia/components/ui/label";
import { Textarea } from "@/kenia/components/ui/textarea";
import { Switch } from "@/kenia/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/kenia/components/ui/tabs";
import { Badge } from "@/kenia/components/ui/badge";
import { Separator } from "@/kenia/components/ui/separator";
import { toast } from "sonner";
import { formatWhatsAppPhone, pickWhatsAppNumber } from "@/kenia/lib/phone";
import {
  Zap, Server, Building2, Smartphone, CheckCircle2, XCircle,
  Loader2, Bot, Send, QrCode, Copy, Activity, AlertTriangle, RefreshCw,
  LogOut, AlertCircle, Volume2,
} from "lucide-react";

export default function WhatsAppSettings() {
  const [cfg, setCfg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [secretaryQuestion, setSecretaryQuestion] = useState("");
  const [secretaryHistory, setSecretaryHistory] = useState([]);
  const [secretaryBusy, setSecretaryBusy] = useState(false);
  const [secretaryError, setSecretaryError] = useState("");
  const testSecretary = async () => {
    if (!secretaryQuestion.trim() || secretaryBusy) return;
    const message = secretaryQuestion.trim();
    setSecretaryBusy(true);
    setSecretaryError("");
    try {
      const { data, error } = await supabase.functions.invoke("whatsapp-secretary", {
        body: { action: "preview", message, history: secretaryHistory.slice(-20) },
      });
      if (error || !data?.reply) throw new Error(data?.error || "Não foi possível testar a secretária. Verifique seu acesso e os créditos de IA.");
      setSecretaryHistory(previous => [...previous, { role: "user", content: message }, { role: "assistant", content: data.reply }]);
      setSecretaryQuestion("");
    } catch (error) { setSecretaryError(error.message); }
    finally { setSecretaryBusy(false); }
  };
  const [testResult, setTestResult] = useState(null);
  const [qrImg, setQrImg] = useState(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [sendTest, setSendTest] = useState({ phone: "", text: "Olá! Mensagem de teste LegalFlow." });
  const [sendingTest, setSendingTest] = useState(false);
  const [settingWebhook, setSettingWebhook] = useState(false);
  const [webhookResult, setWebhookResult] = useState(null);
  const [diag, setDiag] = useState(null);
  const [loadingDiag, setLoadingDiag] = useState(false);
  // ElevenLabs voice cloning
  const [voiceCloneName, setVoiceCloneName] = useState("Dra. Kênia Garcia");
  const [voiceCloneFile, setVoiceCloneFile] = useState(null);
  const [cloning, setCloning] = useState(false);
  // Baileys-specific
  const [baileysStatus, setBaileysStatus] = useState(null);
  const [baileysQr, setBaileysQr] = useState(null);
  const [baileysLoggingOut, setBaileysLoggingOut] = useState(false);
  // Self-hosted Baileys server config + multi-instance ("números virtuais")
  const [baileysBackend, setBaileysBackend] = useState(() => {
    try { return localStorage.getItem("kenia:baileys-backend-url") || ""; } catch { return ""; }
  });
  const [baileysInstances, setBaileysInstances] = useState(() => {
    try { return JSON.parse(localStorage.getItem("kenia:baileys-instances") || "[]"); } catch { return []; }
  });
  const [baileysInstance, setBaileysInstance] = useState(() => {
    try { return localStorage.getItem("kenia:baileys-instance") || ""; } catch { return ""; }
  });
  const [newInstanceName, setNewInstanceName] = useState("");

  const persistInstances = (list) => {
    setBaileysInstances(list);
    try { localStorage.setItem("kenia:baileys-instances", JSON.stringify(list)); } catch {}
  };
  const selectInstance = (name) => {
    setBaileysInstance(name);
    try { localStorage.setItem("kenia:baileys-instance", name || ""); } catch {}
    setBaileysStatus(null);
    setBaileysQr(null);
    setTimeout(() => pollBaileys(), 200);
  };
  const addInstance = () => {
    const name = (newInstanceName || "").trim().replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 40);
    if (!name) { toast.error("Informe um nome para o número (ex: kenia, secretaria2)."); return; }
    if (baileysInstances.includes(name)) { toast.info("Esse número já existe."); return; }
    const next = [...baileysInstances, name];
    persistInstances(next);
    setNewInstanceName("");
    selectInstance(name);
    toast.success(`Número "${name}" adicionado. Escaneie o QR abaixo.`);
  };
  const removeInstance = (name) => {
    if (!window.confirm(`Remover o número "${name}"? Isso não desconecta a sessão no servidor.`)) return;
    const next = baileysInstances.filter((n) => n !== name);
    persistInstances(next);
    if (baileysInstance === name) selectInstance(next[0] || "");
  };
  const saveBackendUrl = () => {
    const url = (baileysBackend || "").trim().replace(/\/$/, "");
    try { localStorage.setItem("kenia:baileys-backend-url", url); } catch {}
    toast.success("URL do servidor Baileys salva — recarregando...");
    setTimeout(() => window.location.reload(), 600);
  };


  const centerDigits = pickWhatsAppNumber(baileysStatus, cfg);
  const centerPhone = centerDigits ? formatWhatsAppPhone(centerDigits) : "—";

  const backendUrl = BACKEND_URL;
  const webhookBase = `${backendUrl}/api/whatsapp/webhook`;

  const normalizeBaileysStatus = (status = {}) => {
    const connected = Boolean(status.connected || status.state === "open" || status.me?.id || status.me?.jid);
    return {
      ...status,
      connected,
      state: connected ? "open" : status.state,
      last_error: connected ? null : status.last_error,
    };
  };

  useEffect(() => { load(); runDiagnostics(); }, []);

  // Auto-poll Baileys status/QR when provider is baileys
  useEffect(() => {
    if (cfg?.provider !== "baileys") return;
    pollBaileys();
    // O QR do WhatsApp muda a cada ~20s: atualiza a cada 5s enquanto não conecta.
    const t = setInterval(pollBaileys, baileysStatus?.connected ? 30000 : 5000);
    return () => clearInterval(t);
  }, [cfg?.provider, baileysStatus?.connected]);

  // Contadores de flapping para evitar desconexões falsas por glitch de rede/sidecar
  const failureCountRef = useRef(0);
  const disconnectCountRef = useRef(0);
  const MAX_FAILURES_BEFORE_OFFLINE = 4;
  const MAX_DISCONNECTS_BEFORE_OFFLINE = 5;

  const load = async (attempt = 0) => {
    try {
      const { data } = await api.get("/whatsapp/config");
      setCfg(data);
    } catch {
      if (attempt < 3) {
        setTimeout(() => load(attempt + 1), 3000);
        return;
      }
      toast.error("Erro ao carregar configuração");
    }
  };

  const pollBaileys = async () => {
    try {
      const { data: st } = await api.get("/whatsapp/baileys/status");
      const normalized = normalizeBaileysStatus(st);
      failureCountRef.current = 0;
      if (normalized.connected) {
        disconnectCountRef.current = 0;
        setBaileysStatus(normalized);
        setBaileysQr(null);
        if (cfg?.provider !== "baileys") setCfg((current) => current ? { ...current, provider: "baileys", bot_enabled: true } : current);
      } else {
        // Tolerância: se já estava conectado, exige N status "desconectado" seguidos
        // antes de baixar o estado, evitando flapping enquanto o sidecar renegocia.
        disconnectCountRef.current += 1;
        setBaileysStatus((prev) => {
          if (prev?.connected && disconnectCountRef.current < MAX_DISCONNECTS_BEFORE_OFFLINE) {
            return prev;
          }
          return normalized;
        });
        // Busca QR imediatamente se o backend indica que está gerando ou tem QR disponível
        // Não espera 5 falhas - isso travava a UI quando o backend demora pra gerar QR
        const shouldFetchQr =
          normalized.state === 'connecting' ||
          normalized.qr_available === true ||
          normalized.has_qr === true ||
          disconnectCountRef.current >= MAX_DISCONNECTS_BEFORE_OFFLINE;

        if (shouldFetchQr) {
          try {
            const { data: qr } = await api.get("/whatsapp/baileys/qr");
            const candidate = await pickQrCandidate(qr);
            setBaileysQr(candidate ? { ...qr, qr: candidate } : qr);
          } catch { /* ignore qr fetch errors */ }
        }
      }
    } catch (e) {
      // Tolerância a falhas transitórias: só marca offline após N falhas seguidas.
      // Mantém o último estado conectado para não derrubar a UI por um glitch de rede.
      failureCountRef.current += 1;
      if (failureCountRef.current < MAX_FAILURES_BEFORE_OFFLINE) {
        // Backend free (Render) pode estar acordando: tenta de novo em 3s.
        setTimeout(pollBaileys, 3000);
        return;
      }
      const msg = e?.response?.status === 401
        ? "Acesso não autorizado pelo backend. Verifique a autenticação da sessão."
        : e?.response?.data?.last_error
          || e?.response?.data?.error
          || (e?.response?.status
            ? `O backend respondeu com erro ${e.response.status}. Tente novamente em instantes.`
            : "Não foi possível falar com o backend. Verifique a conexão e o status do serviço.");
      setBaileysStatus((prev) => prev?.connected ? prev : { ok: false, connected: false, state: "offline", last_error: msg });
    }
  };


  const baileysLogout = async () => {
    const c1 = window.confirm("⚠️ ATENÇÃO: isso vai DESCONECTAR o WhatsApp e apagar a sessão atual.\n\nVocê precisará escanear um novo QR Code para reconectar.\n\nDeseja realmente continuar?");
    if (!c1) return;
    const c2 = window.confirm("Tem CERTEZA? Esta ação é irreversível — todas as mensagens em andamento podem ser interrompidas.");
    if (!c2) return;
    const typed = window.prompt('Para confirmar, digite exatamente: DESCONECTAR');
    if ((typed || "").trim().toUpperCase() !== "DESCONECTAR") {
      toast.info("Desconexão cancelada.");
      return;
    }
    setBaileysLoggingOut(true);
    try {
      await api.post("/whatsapp/baileys/logout");
      toast.success("Sessão Baileys encerrada — gerando novo QR...");
      setBaileysStatus(null);
      setTimeout(pollBaileys, 1500);
    } catch {
      toast.error("Erro ao desconectar Baileys");
    } finally {
      setBaileysLoggingOut(false);
    }
  };


  const baileysReconnect = async () => {
    if (!HAS_BACKEND || baileysStatus?.state === "static") {
      toast.warning("O WhatsApp real não roda no site estático. Configure VITE_BACKEND_URL com a URL do backend publicado para gerar o QR.", { duration: 9000 });
      return;
    }
    setBaileysLoggingOut(true);
    try {
      const { data } = await api.post("/whatsapp/baileys/reconnect");
      if (data?.connected) {
        toast.success("Baileys reconectado!");
      } else {
        toast.info("Sidecar reiniciado — aguardando QR...");
      }
      setBaileysStatus(data);
      // Força busca de QR imediatamente após reconectar
      setTimeout(async () => {
        try {
          const { data: qr } = await api.get("/whatsapp/baileys/qr");
          const candidate = await pickQrCandidate(qr);
          setBaileysQr(candidate ? { ...qr, qr: candidate } : qr);
        } catch {}
        pollBaileys();
      }, 1500);
    } catch (e) {
      const detail = e?.response?.data?.error
        || e?.response?.data?.last_error
        || (e?.response?.status
          ? `HTTP ${e.response.status} em /whatsapp/baileys/reconnect`
          : e?.message || "sem resposta");
      toast.error(`Erro ao reconectar (${detail}). Verifique a conexão com o backend e a configuração do serviço Baileys.`, { duration: 10000 });
    } finally {
      setBaileysLoggingOut(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...cfg };
      delete payload.owner_id;
      delete payload.updated_at;
      await api.put("/whatsapp/config", payload);
      toast.success("Configuração salva");
    } catch (e) {
      toast.error("Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      let data;
      if (cfg?.provider === "baileys") {
        const { data: st } = await api.get("/whatsapp/baileys/status");
        data = { ...st, provider: "baileys" };
      } else {
        await save();
        ({ data } = await api.post("/whatsapp/test-connection"));
      }
      setTestResult(data);
      if (data.connected) {
        toast.success("WhatsApp conectado!");
        if (data.provider === "baileys") {
          const { data: st } = await api.get("/whatsapp/baileys/status");
          setBaileysStatus(normalizeBaileysStatus(st));
          setCfg((current) => current ? { ...current, provider: "baileys", bot_enabled: true } : current);
        }
      } else if (data.hint) {
        toast.warning(data.hint, { duration: 8000 });
      } else {
        toast.warning(data.error || "Não conectado — verifique o QR Code ou credenciais");
      }
    } catch (e) {
      toast.error("Erro no teste de conexão");
    } finally {
      setTesting(false);
    }
  };

  // Aceita imagem real do QR ou o payload oficial de pareamento retornado pela Z-API.
  // Não transforma tokens/IDs soltos em QR, para evitar gerar código inválido.
  const normalizeQrImage = (raw) => {
    if (!raw || typeof raw !== "string") return null;
    const s = raw.trim();
    if (s.startsWith("data:image")) return s;
    if (s.startsWith("<svg")) return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
    // PNG base64 puro (header "iVBOR...")
    if (/^iVBOR[A-Za-z0-9+/=\s]+$/.test(s.slice(0, 60))) {
      return `data:image/png;base64,${s.replace(/\s/g, "")}`;
    }
    // JPEG base64 puro
    if (/^\/9j\/[A-Za-z0-9+/=\s]+$/.test(s.slice(0, 60))) {
      return `data:image/jpeg;base64,${s.replace(/\s/g, "")}`;
    }
    // SVG base64 puro
    if (/^PHN2Zy[A-Za-z0-9+/=\s]+$/.test(s.slice(0, 80))) {
      return `data:image/svg+xml;base64,${s.replace(/\s/g, "")}`;
    }
    return null;
  };

  const isLikelyWhatsAppQrPayload = (raw) => {
    if (!raw || typeof raw !== "string") return false;
    const s = raw.trim();
    if (s.length < 80) return false;
    if (s.startsWith("data:image") || /^https?:\/\//i.test(s)) return false;
    if ([cfg?.zapi_instance_id, cfg?.zapi_instance_token, cfg?.zapi_client_token].includes(s)) return false;

    // Payloads de pareamento do WhatsApp/Z-API normalmente são longos e começam
    // com "1@"/"2@" ou possuem partes separadas por vírgula.
    return /^\d@/.test(s) || (s.includes("@") && s.includes(","));
  };

  const normalizeQrPayload = async (raw) => {
    const image = normalizeQrImage(raw);
    if (image) return image;
    if (!isLikelyWhatsAppQrPayload(raw)) return null;

    return QRCode.toDataURL(raw.trim(), {
      type: "image/png",
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
    });
  };

  const pickQrCandidate = async (data) => {
    if (!data) return null;
    // Procura por TODOS os campos onde a Z-API costuma colocar a imagem ou payload oficial.
    const candidates = [
      data?.data?.value, data?.data?.qrcode, data?.data?.image, data?.data?.base64,
      data?.data?.qrCode, data?.data?.qr, data?.value, data?.qrcode, data?.image,
      data?.base64, data?.qrCode, data?.qr, data?.png, data?.raw, data?.qr_raw,
      typeof data === "string" ? data : null,
    ];
    for (const c of candidates) {
      const img = await normalizeQrPayload(c);
      if (img) return img;
    }
    return null;
  };

  const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const parseQrImageResponse = async (response) => {
    const body = response?.data;
    const contentType = response?.headers?.["content-type"] || "";

    if (typeof Blob !== "undefined" && body instanceof Blob) {
      if (!body.size) return null;
      if (contentType.startsWith("image/") || body.type?.startsWith("image/")) {
        return blobToDataUrl(body);
      }

      const text = await body.text();
      try {
        return pickQrCandidate(JSON.parse(text));
      } catch {
        return pickQrCandidate(text);
      }
    }

    return pickQrCandidate(body);
  };

  const fetchQr = async () => {
    setLoadingQr(true);
    setQrImg(null);
    try {
      // 1) Tenta endpoint dedicado à imagem (Z-API: /qr-code/image)
      let img = null;
      try {
        const response = await api.get("/whatsapp/qr/image", { responseType: "blob" });
        img = await parseQrImageResponse(response);
      } catch { /* fallback abaixo */ }

      // 2) Fallback ao endpoint genérico
      let connected = false;
      if (!img) {
        const { data } = await api.get("/whatsapp/qr");
        img = await pickQrCandidate(data);
        connected = !!data?.connected || !!data?.data?.connected;
      }

      if (img) {
        setQrImg(img);
      } else if (connected) {
        toast.info("WhatsApp já está conectado — QR não é necessário.");
      } else {
        toast.warning(
          "Z-API não retornou a imagem do QR. No painel Z-API verifique se a instância está em status 'aguardando QR' e gere novamente."
        );
      }
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Erro ao obter QR code");
    } finally {
      setLoadingQr(false);
    }
  };

  const doSendTest = async () => {
    if (!sendTest.phone || !sendTest.text) {
      toast.error("Preencha telefone e mensagem");
      return;
    }
    setSendingTest(true);
    try {
      const { data } = await api.post("/whatsapp/send-direct", sendTest);
      if (data.delivered) toast.success("Mensagem enviada!");
      else toast.warning(`Não entregue: ${(data.error || JSON.stringify(data.provider_result || data)).slice(0,120)}`);
    } catch (e) {
      toast.error(e?.response?.data?.error || "Erro ao enviar teste");
    } finally {
      setSendingTest(false);
    }
  };

  const copyHook = (path) => {
    navigator.clipboard.writeText(`${webhookBase}/${path}`);
    toast.success("Webhook copiado");
  };

  const autoSetupWebhook = async () => {
    setSettingWebhook(true);
    setWebhookResult(null);
    try {
      const publicUrl = (backendUrl || window.location.origin).replace(/\/$/, "");
      const { data } = await api.post("/whatsapp/setup-webhook", { base_url: publicUrl });
      setWebhookResult(data);
      if (data.verified) {
        toast.success("Webhook configurado e verificado na Z-API!");
      } else if (data.ok) {
        toast.success("Webhook configurado (não verificado — re-checando)");
      } else {
        toast.warning(data.error_summary || "Falha ao configurar webhook — veja detalhes abaixo");
      }
      runDiagnostics();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro ao configurar");
    } finally {
      setSettingWebhook(false);
    }
  };

  const runDiagnostics = async () => {
    setLoadingDiag(true);
    try {
      const publicUrl = (backendUrl || window.location.origin).replace(/\/$/, "");
      const { data } = await api.get(`/whatsapp/diagnostics?public_url=${encodeURIComponent(publicUrl)}`);
      setDiag({
        ...(data || {}),
        checks: Array.isArray(data?.checks) ? data.checks : [],
      });
    } catch {
      // silencia
      setDiag({ ok: false, checks: [] });
    } finally {
      setLoadingDiag(false);
    }
  };

  if (!cfg) return <div className="p-12 text-nude-400">Carregando configuração...</div>;

  const up = (k, v) => setCfg({ ...cfg, [k]: v });
  const isBaileys = cfg.provider === "baileys";
  const sanitizeDiagText = (s) =>
    typeof s === "string"
      ? s
          .replace(/ollama/gi, "IA")
          .replace(/ngrok[^\s]*/gi, "")
          .replace(/OLLAMA_URL/gi, "")
          .replace(/porta\s*11434/gi, "")
          .replace(/https?:\/\/localhost:11434/gi, "")
          .replace(/no\s+Render/gi, "")
          .replace(/túnel|tunel/gi, "conexão")
          .replace(/\s{2,}/g, " ")
          .trim()
      : s;
  const diagnosticChecks = (Array.isArray(diag?.checks) ? diag.checks : [])
    .filter((c) => {
      const blob = `${c?.id || ""} ${c?.label || ""} ${c?.msg || ""} ${c?.hint || ""}`.toLowerCase();
      return !/ollama|ngrok|11434|ia\s*local/.test(blob);
    })
    .map((c) => ({ ...c, label: sanitizeDiagText(c.label), msg: sanitizeDiagText(c.msg), hint: sanitizeDiagText(c.hint) }));
  const webhookErrors = Array.isArray(webhookResult?.errors) ? webhookResult.errors : [];

  return (
    <div className="h-screen flex flex-col bg-nude-50 overflow-hidden">
      <div className="px-4 sm:px-6 py-4 bg-white border-b border-nude-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs tracking-widest uppercase text-gold-600 font-semibold">Integrações</div>
          <h1 className="font-display font-bold text-xl sm:text-2xl truncate">WhatsApp</h1>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button variant="outline" onClick={test} disabled={testing} data-testid="wa-test-btn" className="flex-1 sm:flex-none text-xs sm:text-sm">
            {testing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Testando...</> : "Testar conexão"}
          </Button>
          <Button onClick={save} disabled={saving} className="bg-nude-900 hover:bg-nude-800 flex-1 sm:flex-none text-xs sm:text-sm" data-testid="wa-save-btn">
            {saving ? "Salvando..." : "Salvar"}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-6 space-y-4">
        <Card className="border-nude-200 p-5" data-testid="wa-diagnostics-panel">
          <div className="flex flex-col sm:flex-row items-start gap-3 mb-3">
            <div className="flex-1 min-w-0">
              <h3 className="font-display font-semibold text-base flex items-center gap-2">
                <Activity className="w-4 h-4 text-gold-600 shrink-0" />
                Diagnóstico — Por que não estou recebendo mensagens?
              </h3>
              <p className="text-sm text-nude-500 mt-0.5">
                Checklist automático de tudo que precisa estar OK para o robô responder.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={runDiagnostics} disabled={loadingDiag} data-testid="wa-diag-refresh" className="w-full sm:w-auto">
              {loadingDiag ? <Loader2 className="w-4 h-4 animate-spin" /> : <><RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Re-checar</>}
            </Button>
          </div>
          {!diag ? (
            <div className="text-sm text-nude-400 py-2">Carregando diagnóstico…</div>
          ) : (
            <div className="space-y-2">
              {diagnosticChecks.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-start gap-3 p-3 rounded-md border ${
                    c.ok ? "bg-gold-50 border-gold-200" : "bg-gold-50 border-gold-200"
                  }`}
                  data-testid={`wa-diag-${c.id}`}
                >
                  {c.ok ? (
                    <CheckCircle2 className="w-5 h-5 text-gold-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-gold-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm text-nude-900">{c.label}</div>
                    <div className="text-xs text-nude-700 mt-0.5">{c.msg}</div>
                    {c.hint && (
                      <div className="text-[11px] text-gold-800 mt-1.5 italic">💡 {c.hint}</div>
                    )}
                  </div>
                </div>
              ))}
              {!diag.ok && cfg?.provider === "zapi" && (
                <div className="pt-2 flex justify-end">
                  <Button
                    onClick={autoSetupWebhook}
                    disabled={settingWebhook}
                    size="sm"
                    className="bg-gold-600 hover:bg-gold-700"
                    data-testid="wa-diag-fix-webhook"
                  >
                    {settingWebhook ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
                    Configurar webhook automaticamente
                  </Button>
                </div>
              )}
            </div>
          )}
        </Card>

        {webhookResult && (
          <Card
            className={`p-4 border-2 ${webhookResult.verified ? "border-gold-200 bg-gold-50" : "border-gold-200 bg-gold-50"}`}
            data-testid="wa-webhook-result"
          >
            <div className="flex items-start gap-3">
              {webhookResult.verified ? (
                <CheckCircle2 className="w-6 h-6 text-gold-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-gold-600 shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="font-medium">
                  {webhookResult.verified ? "Webhook verificado na Z-API" : "Webhook precisa de atenção"}
                </div>
                <div className="text-xs text-nude-700 mt-1">
                  Esperado: <code className="bg-white px-1.5 py-0.5 rounded">{webhookResult.webhook_url}</code>
                </div>
                {webhookResult.verified_url && (
                  <div className="text-xs text-nude-700 mt-1">
                    Configurado: <code className="bg-white px-1.5 py-0.5 rounded break-all">{webhookResult.verified_url}</code>
                  </div>
                )}
                {webhookResult.error_summary && (
                  <div className="text-xs text-gold-900 mt-2">{webhookResult.error_summary}</div>
                )}
                {webhookErrors.length > 0 && (
                  <ul className="text-xs text-rose-800 mt-2 list-disc pl-5 space-y-0.5">
                    {webhookErrors.map((e, i) => <li key={i} className="font-mono break-all">{e}</li>)}
                  </ul>
                )}
              </div>
            </div>
          </Card>
        )}

        {testResult && (
          <Card className={`p-4 border-2 ${testResult.connected ? "border-gold-200 bg-gold-50" : "border-rose-200 bg-rose-50"}`}>
            <div className="flex items-start gap-3">
              {testResult.connected ? <CheckCircle2 className="w-6 h-6 text-gold-600 shrink-0" /> : <XCircle className="w-6 h-6 text-rose-600 shrink-0" />}
              <div className="flex-1">
                <div className="font-medium">{testResult.connected ? "Conectado" : "Não conectado"} — provedor: {testResult.provider}</div>
                {testResult.hint && (
                  <div className="mt-2 p-2.5 bg-gold-50 border border-gold-200 rounded text-xs text-gold-900" data-testid="wa-test-hint">
                    <strong>Dica:</strong> {testResult.hint}
                  </div>
                )}
                <div className="text-xs text-nude-600 font-mono mt-1.5 max-w-3xl break-all">
                  {JSON.stringify(testResult.data || testResult.response || testResult.error || {}).slice(0, 220)}
                </div>
              </div>
            </div>
          </Card>
        )}

        <Card className="border-nude-200">
          <div className="p-5">
            <Tabs value={cfg.provider} onValueChange={(v) => up("provider", v)}>
              <TabsList className="flex overflow-x-auto gap-1 w-full max-w-3xl pb-px">
                <TabsTrigger value="zapi" data-testid="tab-zapi" className="whitespace-nowrap shrink-0"><Zap className="w-3.5 h-3.5 mr-1.5" />Z-API</TabsTrigger>
                <TabsTrigger value="baileys" data-testid="tab-baileys" className="whitespace-nowrap shrink-0"><Smartphone className="w-3.5 h-3.5 mr-1.5" />Baileys</TabsTrigger>
                <TabsTrigger value="evolution" data-testid="tab-evolution" className="whitespace-nowrap shrink-0"><Server className="w-3.5 h-3.5 mr-1.5" />Evolution</TabsTrigger>
                <TabsTrigger value="meta" data-testid="tab-meta" className="whitespace-nowrap shrink-0"><Building2 className="w-3.5 h-3.5 mr-1.5" />Meta Cloud</TabsTrigger>
                <TabsTrigger value="twilio" data-testid="tab-twilio" className="whitespace-nowrap shrink-0"><Send className="w-3.5 h-3.5 mr-1.5" />Twilio</TabsTrigger>
              </TabsList>

              <TabsContent value="zapi" className="mt-5 space-y-3">
                <div className="flex items-center gap-2 mb-3">
                  <Badge className="bg-gold-100 text-gold-800 hover:bg-gold-100">Recomendado</Badge>
                  <span className="text-sm text-nude-600">Conecta via QR Code, fácil e rápido.</span>
                </div>
                <div><Label>Instance ID</Label><Input value={cfg.zapi_instance_id || ""} onChange={(e) => up("zapi_instance_id", e.target.value)} data-testid="zapi-instance" className="font-mono text-xs" /></div>
                <div><Label>Instance Token</Label><Input value={cfg.zapi_instance_token || ""} onChange={(e) => up("zapi_instance_token", e.target.value)} data-testid="zapi-token" className="font-mono text-xs" /></div>
                <div>
                  <Label>Client-Token (Account Security Token)</Label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      value={cfg.zapi_client_token || ""}
                      onChange={(e) => up("zapi_client_token", e.target.value)}
                      data-testid="zapi-client-token"
                      className="font-mono text-xs"
                      placeholder="Deixe vazio se não usar"
                    />
                    {cfg.zapi_client_token && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => up("zapi_client_token", "")}
                        data-testid="zapi-clear-client-token"
                      >
                        Limpar
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-nude-500 mt-1.5 leading-relaxed">
                    Preencha somente se a opção <strong>Account Security Token</strong> estiver
                    <strong> ativada </strong>
                    no painel Z-API (menu <em>Segurança</em>). Se preencher errado, a Z-API rejeita
                    a configuração do webhook.
                  </p>
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">QR Code de conexão</div>
                    <div className="text-xs text-nude-500">Escaneie com o WhatsApp → Aparelhos Conectados</div>
                  </div>
                  <Button onClick={fetchQr} variant="outline" size="sm" disabled={loadingQr} data-testid="zapi-qr-btn">
                    {loadingQr ? <Loader2 className="w-4 h-4 animate-spin" /> : <><QrCode className="w-4 h-4 mr-2" />Obter QR</>}
                  </Button>
                </div>
                {qrImg && (
                  <div className="mt-3 p-4 bg-white border border-nude-200 rounded-md inline-block">
                    <img src={qrImg} alt="QR Code" className="w-52 h-52" />
                  </div>
                )}
              </TabsContent>

              <TabsContent value="baileys" className="mt-5 space-y-4" data-testid="baileys-panel">
                <div className="flex items-center gap-2 mb-1">
                  <Badge className="bg-violet-100 text-violet-800 hover:bg-violet-100">Sem mensalidade</Badge>
                  <span className="text-sm text-nude-600">
                    Conexão direta via QR Code (Baileys). Auto-hospedado, sem custo por mensagem.
                  </span>
                </div>
                <div className="text-xs text-nude-500 max-w-2xl leading-relaxed">
                  O Baileys roda como serviço local no servidor. Ao escanear o QR Code abaixo com
                  seu WhatsApp (Aparelhos conectados), as mensagens recebidas vão direto para o
                  dashboard e o robô IA (Modelo de Crédito) responde automaticamente. Não precisa
                  configurar webhook — tudo interno.
                </div>

                {/* Servidor Baileys auto-hospedado + gerenciamento de múltiplos números */}
                <Card className="p-4 bg-white border-nude-200 space-y-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Server className="w-4 h-4 text-nude-700" />
                      <h3 className="font-semibold text-sm">Servidor Baileys (auto-hospedado)</h3>
                    </div>
                    <p className="text-xs text-nude-500 mb-2">
                      Cole a URL pública do seu servidor Baileys (VPS/Railway/Render). Ele deve expor
                      as rotas <code>/api/whatsapp/baileys/status|qr|refresh|logout|reconnect</code> e aceitar
                      o parâmetro <code>?instance=&lt;nome&gt;</code> para múltiplos números.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        placeholder="https://meu-baileys.exemplo.com"
                        value={baileysBackend}
                        onChange={(e) => setBaileysBackend(e.target.value)}
                        className="flex-1"
                      />
                      <Button onClick={saveBackendUrl} variant="outline" size="sm" className="w-full sm:w-auto">Salvar</Button>
                    </div>
                  </div>

                  <Separator />

                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Smartphone className="w-4 h-4 text-nude-700" />
                      <h3 className="font-semibold text-sm">Números virtuais (instâncias)</h3>
                    </div>
                    <p className="text-xs text-nude-500 mb-3">
                      Cada número WhatsApp usa uma <strong>instância</strong> separada no servidor
                      Baileys. Adicione um nome (ex: <code>kenia</code>, <code>secretaria2</code>) e
                      escaneie o QR abaixo com o WhatsApp desse aparelho.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-2 mb-3">
                      <Input
                        placeholder="Nome do número (ex: secretaria2)"
                        value={newInstanceName}
                        onChange={(e) => setNewInstanceName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && addInstance()}
                        className="flex-1"
                      />
                      <Button onClick={addInstance} size="sm" className="w-full sm:w-auto">
                        <QrCode className="w-3.5 h-3.5 mr-1.5" /> Adicionar número
                      </Button>
                    </div>

                    {baileysInstances.length === 0 ? (
                      <div className="text-xs text-nude-500 italic">
                        Nenhum número adicionado. Usando instância padrão do servidor.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {baileysInstances.map((name) => (
                          <div
                            key={name}
                            className={`flex items-center gap-1 rounded-full border px-3 py-1 text-xs ${
                              baileysInstance === name
                                ? "bg-gold-100 border-gold-400 text-gold-900"
                                : "bg-white border-nude-300 text-nude-700"
                            }`}
                          >
                            <button type="button" onClick={() => selectInstance(name)} className="font-medium">
                              {baileysInstance === name ? "● " : ""}{name}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeInstance(name)}
                              className="opacity-60 hover:opacity-100 hover:text-rose-600 ml-1"
                              title="Remover"
                            >
                              <XCircle className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {baileysInstance && (
                      <div className="text-[11px] text-nude-500 mt-2">
                        Instância ativa: <code className="bg-nude-100 px-1.5 py-0.5 rounded">{baileysInstance}</code>
                      </div>
                    )}
                  </div>
                </Card>



                {!baileysStatus?.connected && baileysStatus?.state !== "static" && (
                  <div className="p-3 bg-gold-50 border border-gold-200 rounded text-xs text-gold-900" data-testid="baileys-howto">
                    <div className="font-semibold mb-1">⚠️ Conectando ao WhatsApp…</div>
                    <div>
                      Se o QR não aparecer em 10s, clique em <strong>"Reconectar serviço"</strong> (direita).
                      O sidecar reinicia sozinho se o servidor ficou ocioso. Depois que conectar,
                      clique em <strong>"Usar Baileys como provedor principal"</strong> para o robô IA responder aqui.
                    </div>
                  </div>
                )}

                <Card className="bg-nude-50 border-nude-200 p-4">
                  <div className="flex flex-col sm:flex-row items-start gap-4">
                    <div className="flex-1 min-w-0 w-full">
                      <div className="text-xs uppercase tracking-wider text-nude-500 mb-1">Status</div>
                      {baileysStatus?.connected ? (
                        <div className="flex items-center gap-2 text-gold-700 font-medium">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          Conectado{centerDigits ? ` — ${centerPhone}` : ""}
                        </div>
                      ) : baileysStatus?.state === "conflicted" ? (
                        <div className="flex items-center gap-2 text-rose-700 font-medium">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          Conflito de sessão
                        </div>
                      ) : baileysStatus?.state === "static" ? (
                        <div className="flex items-center gap-2 text-gold-700 font-medium">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          Site estático ativo
                        </div>
                      ) : baileysStatus?.state === "unauthorized" ? (
                        <div className="flex items-center gap-2 text-rose-700 font-medium">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          Falha de autenticação do serviço
                        </div>
                      ) : baileysStatus?.state === "offline" ? (
                        <div className="flex items-center gap-2 text-gold-700 font-medium">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          Serviço externo indisponível
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-gold-700 font-medium">
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                          {baileysStatus?.state === "connecting" ? "Aguardando leitura do QR..." : "Inicializando..."}
                        </div>
                      )}
                      <div className="text-xs text-nude-500 mt-1">
                        Estado: <code className="bg-white px-1.5 py-0.5 rounded text-[11px]">{baileysStatus?.state || "—"}</code>
                      </div>
                      {centerDigits && (
                        <div className="text-xs text-nude-600 mt-1">
                          Número real da central: <code className="bg-white px-1.5 py-0.5 rounded text-[11px]">{centerPhone}</code>
                        </div>
                      )}
                      {baileysStatus?.last_error && !baileysStatus?.connected && (
                        <div className="text-xs text-gold-800 mt-2 p-2 bg-gold-50 border border-gold-200 rounded" data-testid="baileys-conflict-msg">
                          ⚠️ {baileysStatus.last_error}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-row sm:flex-col gap-2 shrink-0 w-full sm:w-auto">
                      <Button variant="outline" size="sm" onClick={pollBaileys} data-testid="baileys-refresh">
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Atualizar
                      </Button>
                      {!baileysStatus?.connected && baileysStatus?.state !== "static" && HAS_BACKEND && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={baileysReconnect}
                          disabled={baileysLoggingOut}
                          className="text-gold-700 hover:text-gold-800 hover:bg-gold-50 border-gold-300"
                          data-testid="baileys-reconnect"
                        >
                          {baileysLoggingOut ? (
                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                          )}
                          Reconectar serviço
                        </Button>
                      )}
                      {baileysStatus?.connected && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={baileysLogout}
                          disabled={baileysLoggingOut}
                          className="text-rose-700 hover:text-rose-800 hover:bg-rose-50"
                          data-testid="baileys-logout"
                        >
                          {baileysLoggingOut ? (
                            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <LogOut className="w-3.5 h-3.5 mr-1.5" />
                          )}
                          Desconectar
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>

                {baileysStatus?.connected && (
                  <Card className="p-4 border-gold-200 bg-gold-50" data-testid="baileys-ready">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-6 h-6 text-gold-600 shrink-0" />
                      <div className="flex-1">
                        <div className="font-medium text-gold-900">Baileys conectado — pronto para atender!</div>
                        <div className="text-xs text-gold-800 mt-1">
                          Para ativar como provedor principal e fazer o robô IA responder por esta
                          conexão, clique abaixo:
                        </div>
                        <Button
                          size="sm"
                          className="mt-3 bg-violet-600 hover:bg-violet-700"
                          onClick={() => {
                            up("provider", "baileys");
                            up("bot_enabled", true);
                            setTimeout(() => {
                              save();
                              toast.success("Baileys ativado como provedor. O robô IA já responde por aqui.");
                            }, 100);
                          }}
                          data-testid="baileys-activate-provider"
                        >
                          <Zap className="w-4 h-4 mr-2" />
                          Usar Baileys como provedor principal (com Robô IA)
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}

                {!baileysStatus?.connected && baileysQr?.qr && (
                  <Card className="p-5 border-nude-200 flex flex-col md:flex-row gap-5 items-center md:items-start">
                    <div className="p-3 bg-white border border-nude-200 rounded-md shrink-0 relative">
                      <img src={baileysQr.qr} alt="QR Code" className="w-64 h-64 sm:w-72 sm:h-72" data-testid="baileys-qr-image" />
                      {/* Timer de expiração — o backend mantém o QR ativo por mais tempo e renova automaticamente */}
                      {typeof baileysQr.qr_expires_in_s === "number" && (
                        <div
                          className={`absolute bottom-1 right-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            baileysQr.qr_expires_in_s > 20
                              ? "bg-green-100 text-green-800 border border-green-300"
                              : "bg-red-100 text-red-800 border border-red-300 animate-pulse"
                          }`}
                          data-testid="qr-expires-badge"
                        >
                          ⏱ {baileysQr.qr_expires_in_s}s
                        </div>
                      )}
                    </div>
                    <div className="flex-1 text-sm text-nude-700 space-y-3">
                      <div className="font-medium text-nude-900 flex items-center gap-2">
                        Como conectar:
                        <Button
                          size="sm"
                          variant="outline"
                          className="ml-auto h-7 text-xs"
                          onClick={async () => {
                            if (!HAS_BACKEND || baileysStatus?.state === "static") {
                              toast.warning("Renovar QR só funciona depois que VITE_BACKEND_URL apontar para o backend publicado.", { duration: 9000 });
                              return;
                            }
                            try {
                              const { data } = await api.post("/whatsapp/baileys/refresh");
                              if (data?.ok) {
                                toast.success("QR renovado sem apagar a sessão. Aguarde alguns segundos...");
                                setTimeout(() => { pollBaileys(); }, 2500);
                              } else {
                                toast.error("Erro ao renovar QR: " + (data?.error || "desconhecido"));
                              }
                            } catch (e) {
                              toast.error("Erro: " + (e?.response?.data?.detail || e.message));
                            }
                          }}
                          data-testid="baileys-restart-btn"
                        >
                          <RefreshCw className="w-3 h-3 mr-1" /> Renovar QR
                        </Button>
                      </div>
                      <ol className="space-y-1.5 list-decimal pl-5 text-nude-600">
                        <li>Abra o WhatsApp no seu celular</li>
                        <li>Toque em <strong>Configurações → Aparelhos conectados</strong></li>
                        <li>Toque em <strong>Conectar um aparelho</strong></li>
                        <li>Aponte para o QR Code ao lado; se ele expirar, o servidor renova sozinho</li>
                        <li>Depois de conectar, clique em "Usar Baileys como provedor principal"</li>
                      </ol>
                      <div className="text-[11px] text-gold-700 bg-gold-50 border border-gold-200 p-2 rounded">
                        💡 O QR agora fica disponível por mais tempo e a tela atualiza automaticamente.
                        Use "Reconectar serviço" ou "Renovar QR" somente se o QR parar de renovar.
                      </div>
                      <div className="text-[11px] text-nude-500 bg-nude-50 border border-nude-200 p-2 rounded">
                        ⚠️ Esta conexão é não-oficial (uso pessoal). Para alto volume comercial,
                        considere Z-API ou Meta Cloud API.
                      </div>
                    </div>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="evolution" className="mt-5 space-y-3">
                <div className="flex items-center gap-2 mb-3">
                  <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">Custo-benefício</Badge>
                  <span className="text-sm text-nude-600">Gratuita, você roda a instância em Render/Railway.</span>
                </div>
                <div><Label>URL Base</Label><Input placeholder="https://sua-evolution.up.railway.app" value={cfg.evo_base_url || ""} onChange={(e) => up("evo_base_url", e.target.value)} data-testid="evo-url" /></div>
                <div><Label>API Key</Label><Input value={cfg.evo_api_key || ""} onChange={(e) => up("evo_api_key", e.target.value)} data-testid="evo-key" className="font-mono text-xs" /></div>
                <div><Label>Nome da Instância</Label><Input placeholder="meu-escritorio" value={cfg.evo_instance || ""} onChange={(e) => up("evo_instance", e.target.value)} data-testid="evo-instance" /></div>
              </TabsContent>

              <TabsContent value="meta" className="mt-5 space-y-3">
                <div className="flex items-center gap-2 mb-3">
                  <Badge className="bg-gold-100 text-gold-800 hover:bg-gold-100">Oficial Meta</Badge>
                  <span className="text-sm text-nude-600">Gratuita até 1.000 conversas/mês. Requer Meta Business.</span>
                </div>
                <div><Label>Access Token</Label><Input value={cfg.meta_access_token || ""} onChange={(e) => up("meta_access_token", e.target.value)} data-testid="meta-token" className="font-mono text-xs" /></div>
                <div><Label>Phone Number ID</Label><Input value={cfg.meta_phone_number_id || ""} onChange={(e) => up("meta_phone_number_id", e.target.value)} data-testid="meta-phone-id" className="font-mono text-xs" /></div>
              </TabsContent>

              <TabsContent value="twilio" className="mt-5 space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Recomendado</Badge>
                  <span className="text-sm text-nude-600">100% serverless via edge functions. Sem QR Code, sem servidor próprio.</span>
                </div>

                <Card className="bg-nude-50 border-nude-200 p-4 space-y-2 text-xs text-nude-700">
                  <div className="font-semibold text-nude-900 text-sm">Como ativar (3 passos):</div>
                  <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                    <li>Conecte o <strong>Twilio</strong> nas integrações do Lovable (Settings → Integrations → Twilio).</li>
                    <li>No <a href="https://console.twilio.com/us1/develop/sms/try-it-out/whatsapp-learn" target="_blank" rel="noreferrer" className="text-emerald-700 underline">Twilio Console → WhatsApp Sandbox</a> (ou número aprovado), cole a URL do webhook abaixo no campo <em>"When a message comes in"</em> (POST).</li>
                    <li>Preencha o número de envio (formato <code>whatsapp:+14155238886</code>) e clique em Salvar no topo.</li>
                  </ol>
                </Card>

                <div>
                  <Label>Webhook URL (cole no Twilio Console)</Label>
                  <div className="flex flex-col sm:flex-row gap-2 mt-1">
                    <Input
                      readOnly
                      value={`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-twilio-webhook`}
                      className="font-mono text-xs"
                      data-testid="twilio-webhook-url"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard.writeText(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-twilio-webhook`);
                        toast.success("Webhook copiado!");
                      }}
                      data-testid="twilio-copy-webhook"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div>
                  <Label>Número de envio (From)</Label>
                  <Input
                    placeholder="whatsapp:+14155238886"
                    value={cfg.twilio_from_number || ""}
                    onChange={(e) => up("twilio_from_number", e.target.value)}
                    data-testid="twilio-from"
                    className="font-mono text-xs"
                  />
                  <p className="text-[11px] text-nude-500 mt-1.5">
                    No sandbox use <code>whatsapp:+14155238886</code>. Em produção, use o número
                    aprovado pela Meta no seu painel Twilio.
                  </p>
                </div>

                <Card className="bg-emerald-50 border-emerald-200 p-3 text-xs text-emerald-900">
                  <div className="font-semibold mb-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Vantagens
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    <li>Roda 100% nas edge functions — sem servidor extra para hospedar.</li>
                    <li>Robô IA já responde automaticamente (Lovable AI Gateway).</li>
                    <li>Número oficial aprovado — sem risco de banimento.</li>
                  </ul>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </Card>

        <Card className="border-nude-200 p-5">
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-gold-600" />
                <h3 className="font-display font-semibold text-base">Robô Atendente IA</h3>
                {cfg.bot_enabled && (
                  <Badge className="bg-gold-100 text-gold-800 hover:bg-gold-100 text-[10px]">
                    Ativo
                  </Badge>
                )}
              </div>
              <p className="text-sm text-nude-500 mt-1">
                Secretária com raciocínio contextual e respostas gerais pelo mesmo modelo da opção NUVEM · RACIOCÍNIO do chat multimodelo.
              </p>
              <p className="text-xs text-nude-400 mt-1">
                Para ativar: clique no switch ao lado → o botão fica laranja → clique em <strong>Salvar</strong> no topo.
              </p>
            </div>
            <Switch
              checked={!!cfg.bot_enabled}
              onCheckedChange={(v) => up("bot_enabled", v)}
              data-testid="bot-toggle"
            />
          </div>
          <div>
            <div className="mb-5 space-y-3 rounded-md border border-nude-200 p-4" data-testid="secretary-cloud-test">
              <h4 className="font-semibold">Testar raciocínio da secretária</h4>
              <p className="text-xs text-nude-500">Faça perguntas gerais ou jurídicas e continue a conversa. Este teste usa IA da nuvem, consome créditos e não envia mensagens ao WhatsApp.</p>
              <p className="text-xs text-nude-500">O atendimento real no Railway depende do token interno salvo na nuvem e de BACKEND_WEBHOOK apontado para whatsapp-secretary. O interruptor acima controla o atendimento antigo; este novo atendimento só começa após essa ligação.</p>
              <Button variant="outline" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${supabase.supabaseUrl}/functions/v1/whatsapp-secretary`);
                  toast.success("Endereço copiado. Cole em BACKEND_WEBHOOK nas variáveis do Railway.");
                } catch { toast.error("Não foi possível copiar o endereço de atendimento."); }
              }}>Copiar endereço para o Railway</Button>
              {secretaryHistory.map((turn, index) => <div key={index} className="text-sm whitespace-pre-wrap"><strong>{turn.role === "user" ? "Você" : "Secretária"}:</strong> {turn.content}</div>)}
              <Label htmlFor="secretary-question">Pergunta para a secretária</Label>
              <Textarea id="secretary-question" value={secretaryQuestion} onChange={event => setSecretaryQuestion(event.target.value)} disabled={secretaryBusy} maxLength={16000} />
              {secretaryError && <p role="alert" className="text-sm text-rose-700">{secretaryError}</p>}
              <Button onClick={testSecretary} disabled={secretaryBusy || !secretaryQuestion.trim()}>{secretaryBusy ? "Secretária analisando..." : "Testar resposta na nuvem"}</Button>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-1.5">
              <Label>Prompt do robô (personalidade/instruções)</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-gold-700 hover:text-gold-800 hover:bg-gold-50 w-full sm:w-auto"
                data-testid="bot-reset-prompt"
                onClick={async () => {
                  try {
                    const { data } = await api.get("/whatsapp/default-prompt");
                    if (data?.prompt) {
                      up("bot_prompt", data.prompt);
                      toast.success("Prompt assertivo (Kênia Garcia) carregado. Clique em Salvar.");
                    }
                  } catch {
                    toast.error("Erro ao carregar prompt padrão");
                  }
                }}
              >
                <RefreshCw className="w-3 h-3 mr-1" />
                Carregar prompt assertivo (padrão)
              </Button>
            </div>
            <Textarea
              rows={5}
              value={cfg.bot_prompt || ""}
              onChange={(e) => up("bot_prompt", e.target.value)}
              data-testid="bot-prompt"
              className="font-mono text-xs"
            />
          </div>

          {/* === MODO DE VOZ DA RESPOSTA AUTOMATICA === */}
          <div className="mt-5 pt-5 border-t border-nude-200">
            <div className="flex items-center gap-2 mb-3">
              <Volume2 className="w-4 h-4 text-gold-600" />
              <h4 className="font-display font-semibold text-sm">Modo de voz da resposta</h4>
            </div>
            <p className="text-xs text-nude-500 mb-3 leading-relaxed">
              Como o robô deve responder no WhatsApp do cliente. <strong>Texto + Áudio</strong> é o
              padrão recomendado. Quando o cliente envia áudio (ou mostra sinais de baixo letramento),
              o sistema <strong>detecta automaticamente</strong> e passa a responder em voz —
              <em> mesmo no modo padrão</em>.
            </p>
            <div className="grid md:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Modo</Label>
                <select
                  value={cfg.bot_voice_mode || "text_and_audio"}
                  onChange={(e) => up("bot_voice_mode", e.target.value)}
                  className="w-full h-9 px-2 rounded-md border border-nude-200 bg-white text-sm"
                  data-testid="bot-voice-mode"
                >
                  <option value="text_and_audio">Texto + Áudio (recomendado · padrão)</option>
                  <option value="audio_only">Apenas Áudio (toda resposta vira voz)</option>
                  <option value="auto">Automático (texto p/ quem digita, áudio p/ quem fala)</option>
                  <option value="text_only">Apenas Texto (legado · sem voz)</option>
                </select>
              </div>
              <div>
                <Label className="text-xs">Voz da OpenAI TTS</Label>
                <select
                  value={cfg.bot_voice || "nova"}
                  onChange={(e) => up("bot_voice", e.target.value)}
                  className="w-full h-9 px-2 rounded-md border border-nude-200 bg-white text-sm"
                  data-testid="bot-voice"
                >
                  <option value="nova">Nova (jovem feminina · padrão)</option>
                  <option value="shimmer">Shimmer (alegre)</option>
                  <option value="coral">Coral (acolhedora)</option>
                  <option value="fable">Fable (narrativa)</option>
                  <option value="alloy">Alloy (neutra)</option>
                  <option value="onyx">Onyx (grave masculina)</option>
                  <option value="echo">Echo (calma)</option>
                </select>
              </div>
            </div>
            <p className="text-[11px] text-nude-400 mt-2 leading-relaxed">
              💡 A voz selecionada é usada nas respostas enviadas pelo bot pelo WhatsApp.
              Para escutar o timbre antes, use o player na tela <strong>Chat IA · Análise</strong>.
            </p>
          </div>

          {/* === ELEVENLABS — VOZ CLONADA DA DRA. KENIA === */}
          <div className="mt-5 pt-5 border-t border-nude-200">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-gold-600" />
                <h4 className="font-display font-semibold text-sm">Voz clonada (ElevenLabs)</h4>
              </div>
              <Badge className="bg-gold-100 text-gold-800 text-[10px]">Plano Starter $5/mês</Badge>
            </div>
            <p className="text-xs text-nude-500 mb-3 leading-relaxed">
              Use a <strong>voz da própria Dra. Kênia</strong> nas respostas do bot.
              Crie uma conta em <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noreferrer" className="text-gold-700 underline">elevenlabs.io</a>,
              cole sua API key abaixo e envie um áudio de <strong>30 a 90 segundos</strong> da Dra. falando claramente
              (sem ruído de fundo). A IA vai clonar a voz e usar nas respostas do WhatsApp.
            </p>

            <div className="grid md:grid-cols-2 gap-3 mb-3">
              <div>
                <Label className="text-xs">Provedor de voz</Label>
                <select
                  value={cfg.voice_provider || "openai"}
                  onChange={(e) => up("voice_provider", e.target.value)}
                  className="w-full h-9 px-2 rounded-md border border-nude-200 bg-white text-sm"
                  data-testid="voice-provider"
                >
                  <option value="openai">OpenAI TTS (grátis · vozes prontas)</option>
                  <option value="elevenlabs" disabled={!cfg.elevenlabs_api_key}>
                    ElevenLabs (voz clonada ou pré-feita)
                    {!cfg.elevenlabs_api_key ? " — cole API key primeiro" : ""}
                  </option>
                </select>
                {cfg.voice_provider === "elevenlabs" && !cfg.elevenlabs_voice_id && (
                  <p className="text-[10px] text-orange-700 mt-1 leading-snug">
                    ⚠️ Você selecionou ElevenLabs mas ainda não escolheu uma voz.
                    <strong> Clone uma voz abaixo</strong> OU cole um <code>voice_id</code> de
                    uma voz da sua biblioteca em elevenlabs.io/app/voice-library.
                  </p>
                )}
              </div>
              <div>
                  <Label className="text-xs">ElevenLabs API Key</Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    type="password"
                    placeholder="sk_xxxxxxxxxxxxxxxxxxxx"
                    value={cfg.elevenlabs_api_key || ""}
                    onChange={(e) => up("elevenlabs_api_key", e.target.value)}
                    data-testid="elevenlabs-api-key"
                    className="h-9 flex-1"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      if (!cfg.elevenlabs_api_key) {
                        toast.error("Cole a API key primeiro.");
                        return;
                      }
                      // Sanity checks no formato da key
                      const k = (cfg.elevenlabs_api_key || "").trim();
                      const looksOk = (k.startsWith("sk_") && k.length >= 32) || (/^[a-f0-9]{32,}$/i.test(k));
                      if (!looksOk) {
                        toast.error(
                          `Formato suspeito — keys do ElevenLabs começam com "sk_" e têm 40+ chars. Sua key tem ${k.length} chars começa com "${k.slice(0,4)}...". Verifique se não tem espaços/quebras no início ou fim.`,
                          { duration: 8000 }
                        );
                        return;
                      }
                      // Salva config antes de validar
                      try {
                        const cfgPayload = { ...cfg, elevenlabs_api_key: k };
                        delete cfgPayload.owner_id;
                        delete cfgPayload.updated_at;
                        await api.put("/whatsapp/config", cfgPayload);
                        const { data } = await api.get("/whatsapp/elevenlabs/voices");
                        if (data?.ok) {
                          toast.success(`✅ API key válida! ${data.voices?.length || 0} vozes disponíveis na sua conta.`);
                        } else {
                          // Exibe erro detalhado (multi-linha)
                          const detail = data?.error || "verifique se copiou correto";
                          toast.error(`❌ ${detail}`, { duration: 12000 });
                          // Print raw error pra console pra debug
                          if (data?.raw_error) {
                            console.warn("[ElevenLabs raw error]", data.raw_error);
                          }
                        }
                      } catch (e) {
                        toast.error("Erro ao validar: " + (e?.response?.data?.detail || e.message));
                      }
                    }}
                    data-testid="elevenlabs-validate-btn"
                    className="h-9 whitespace-nowrap w-full sm:w-auto"
                  >
                    Validar key
                  </Button>
                </div>
                <p className="text-[10px] text-nude-400 mt-1">
                  💡 Cole sua key e clique <strong>"Validar key"</strong> — confirma se está correta antes de clonar.
                </p>
              </div>
            </div>

            {cfg.elevenlabs_voice_id ? (
              <div className="bg-gold-50 border border-gold-200 rounded-md p-3 mb-3" data-testid="cloned-voice-card">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-sm flex-1">
                    <div className="font-semibold text-gold-900">
                      ✅ Voz selecionada: {cfg.elevenlabs_voice_name || "(personalizada)"}
                    </div>
                    <div className="text-xs text-gold-700/80 font-mono mt-0.5 break-all">
                      voice_id: {cfg.elevenlabs_voice_id}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          const cfgPayload = { ...cfg };
                          delete cfgPayload.owner_id;
                          delete cfgPayload.updated_at;
                          await api.put("/whatsapp/config", cfgPayload);
                          const fd = new FormData();
                          fd.append("text", "Olá! Esta é a minha voz falando aqui no WhatsApp do escritório. Tudo certo?");
                          const { data } = await api.post("/whatsapp/elevenlabs/test", fd);
                          if (data?.audio_base64) {
                            const bin = atob(data.audio_base64);
                            const bytes = new Uint8Array(bin.length);
                            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                            const blob = new Blob([bytes], { type: "audio/mpeg" });
                            new Audio(URL.createObjectURL(blob)).play();
                            toast.success("Reproduzindo voz...");
                          }
                        } catch (e) {
                          toast.error("Erro ao testar voz: " + (e?.response?.data?.detail || e.message));
                        }
                      }}
                      data-testid="test-cloned-voice-btn"
                    >
                      🔊 Testar voz
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-700 border-red-300 hover:bg-red-50"
                      onClick={async () => {
                        try {
                          const cfgPayload = { ...cfg, elevenlabs_voice_id: null, elevenlabs_voice_name: null, voice_provider: "openai" };
                          delete cfgPayload.owner_id;
                          delete cfgPayload.updated_at;
                          await api.put("/whatsapp/config", cfgPayload);
                          toast.success("Voz removida — voltou pra OpenAI TTS");
                          await load();
                        } catch (e) {
                          toast.error("Erro: " + e.message);
                        }
                      }}
                      data-testid="remove-cloned-voice-btn"
                    >
                      Remover
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}

            {/* === ESCOLHER VOZ EXISTENTE DA BIBLIOTECA ELEVENLABS === */}
            {cfg.elevenlabs_api_key && (
              <div className="bg-blue-50 border border-blue-200 rounded-md p-3 mb-3">
                <Label className="text-xs font-semibold mb-2 block">
                  🎵 OU escolher uma voz EXISTENTE da sua biblioteca ElevenLabs
                </Label>
                <div className="grid md:grid-cols-3 gap-2 items-end">
                  <div className="md:col-span-2">
                    <Label className="text-[11px] text-nude-500">Voice ID (cole de elevenlabs.io/app/voice-library)</Label>
                    <Input
                      placeholder="ex: 21m00Tcm4TlvDq8ikWAM"
                      value={cfg.elevenlabs_voice_id || ""}
                      onChange={(e) => {
                        up("elevenlabs_voice_id", e.target.value);
                        if (e.target.value && !cfg.elevenlabs_voice_name) {
                          up("elevenlabs_voice_name", "Voz personalizada");
                        }
                      }}
                      data-testid="elevenlabs-manual-voice-id"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        const cfgPayload = { ...cfg };
                        delete cfgPayload.owner_id;
                        delete cfgPayload.updated_at;
                        await api.put("/whatsapp/config", cfgPayload);
                        const { data } = await api.get("/whatsapp/elevenlabs/voices");
                        if (data?.ok && data.voices?.length) {
                          const list = data.voices
                            .map((v) => `${v.name || "(sem nome)"} → ${v.voice_id}`)
                            .join("\n");
                          alert("Vozes disponíveis na sua conta ElevenLabs:\n\n" + list + "\n\nCopie o voice_id desejado e cole no campo ao lado.");
                        } else {
                          toast.error("Sem vozes ou erro: " + (data?.error || "verifique key"));
                        }
                      } catch (e) {
                        toast.error("Erro: " + e.message);
                      }
                    }}
                    className="h-9"
                    data-testid="elevenlabs-list-voices-btn"
                  >
                    Listar vozes
                  </Button>
                </div>
                <p className="text-[10px] text-blue-600 mt-1 leading-snug">
                  💡 Útil se você já tem uma voz pronta no ElevenLabs (criada antes ou comprada na Voice Library).
                  Não precisa clonar de novo — só cola o ID e salva.
                </p>
              </div>
            )}

            <div className="bg-nude-50 border border-dashed border-nude-300 rounded-md p-3">
              <Label className="text-xs font-semibold mb-1 block">
                {cfg.elevenlabs_voice_id ? "Substituir voz clonada (re-treinar):" : "Clonar voz da Dra. Kênia:"}
              </Label>
              <div className="grid md:grid-cols-3 gap-2 items-end">
                <div className="md:col-span-1">
                  <Label className="text-[11px] text-nude-500">Nome da voz</Label>
                  <Input
                    placeholder="Dra. Kênia Garcia"
                    value={voiceCloneName}
                    onChange={(e) => setVoiceCloneName(e.target.value)}
                    data-testid="voice-clone-name"
                    className="h-9"
                  />
                </div>
                <div className="md:col-span-1">
                  <Label className="text-[11px] text-nude-500">
                    Áudio (.mp3 / .wav / .m4a · 30-90s)
                  </Label>
                  <Input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => setVoiceCloneFile(e.target.files?.[0] || null)}
                    data-testid="voice-clone-file"
                    className="h-9 text-xs"
                  />
                </div>
                <Button
                  onClick={async () => {
                    if (!cfg.elevenlabs_api_key) {
                      toast.error("Cole sua ElevenLabs API key primeiro.");
                      return;
                    }
                    if (!voiceCloneFile) {
                      toast.error("Selecione um arquivo de áudio.");
                      return;
                    }
                    if (!voiceCloneName.trim()) {
                      toast.error("Dê um nome para a voz (ex: Dra. Kênia Garcia).");
                      return;
                    }
                    setCloning(true);
                    try {
                      // FIX: salva a config ANTES de chamar /clone — o backend
                      // /elevenlabs/clone lê a api_key do MongoDB, e se o usuario
                      // só colou a key na UI sem clicar "Salvar" no topo, a key
                      // ainda não foi persistida e o endpoint rejeita.
                      const cfgPayload = { ...cfg };
                      delete cfgPayload.owner_id;
                      delete cfgPayload.updated_at;
                      await api.put("/whatsapp/config", cfgPayload);

                      const fd = new FormData();
                      fd.append("voice_name", voiceCloneName);
                      fd.append("description", `Voz clonada — ${voiceCloneName}`);
                      fd.append("audio_file", voiceCloneFile);
                      const { data } = await api.post("/whatsapp/elevenlabs/clone", fd);
                      toast.success(`Voz clonada! voice_id: ${data.voice_id.slice(0, 14)}...`);
                      await load();
                      setVoiceCloneFile(null);
                    } catch (e) {
                      const detail = e?.response?.data?.detail || e.message;
                      toast.error("Erro ao clonar: " + detail, { duration: 7000 });
                    } finally {
                      setCloning(false);
                    }
                  }}
                  disabled={cloning}
                  className="bg-gold-600 hover:bg-gold-700 text-white h-9"
                  data-testid="voice-clone-submit-btn"
                >
                  {cloning ? <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Clonando...</> : "🎤 Clonar voz"}
                </Button>
              </div>
              <p className="text-[10px] text-nude-400 mt-2 leading-relaxed">
                ⚠️ Por questões éticas, só clone vozes com <strong>autorização expressa</strong> da pessoa.
                Áudios curtos (&lt;30s) ou com ruído reduzem a qualidade do clone.
                A clonagem usa créditos da sua conta ElevenLabs.
              </p>
            </div>
          </div>
        </Card>

        <Card className="border-nude-200 p-5">
          <h3 className="font-display font-semibold text-base mb-1 flex items-center gap-2">
            <Send className="w-4 h-4 text-gold-600" /> Envio de teste
          </h3>
          <p className="text-sm text-nude-500 mb-4">
            Use para validar o provedor selecionado.
          </p>
          <div className="grid md:grid-cols-3 gap-3">
            <div className="md:col-span-1">
              <Label>Telefone (com DDD)</Label>
              <Input placeholder="11988887777" value={sendTest.phone} onChange={(e) => setSendTest({ ...sendTest, phone: e.target.value })} data-testid="test-phone" />
            </div>
            <div className="md:col-span-2">
              <Label>Mensagem</Label>
              <Input value={sendTest.text} onChange={(e) => setSendTest({ ...sendTest, text: e.target.value })} data-testid="test-text" />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button onClick={doSendTest} disabled={sendingTest} className="bg-gold-600 hover:bg-gold-700" data-testid="test-send">
              {sendingTest ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Enviando...</> : <><Send className="w-4 h-4 mr-2" />Enviar teste</>}
            </Button>
          </div>
        </Card>

        {!isBaileys && (
          <Card className="border-nude-200 p-5">
            <div className="flex flex-col sm:flex-row items-start gap-3 mb-4">
              <div className="flex-1 min-w-0">
                <h3 className="font-display font-semibold text-base mb-1">Webhooks (recebimento)</h3>
                <p className="text-sm text-nude-500">Configure a URL correspondente no painel do provedor para receber mensagens e ativar o robô.</p>
              </div>
              {cfg.provider === "zapi" && (
                <Button onClick={autoSetupWebhook} disabled={settingWebhook} className="bg-gold-600 hover:bg-gold-700 w-full sm:w-auto" data-testid="wa-auto-webhook">
                  {settingWebhook ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Configurando...</> : <><Zap className="w-4 h-4 mr-2" />Configurar Z-API automaticamente</>}
                </Button>
              )}
            </div>
            <div className="space-y-2">
              {[
                { p: "zapi", label: "Z-API" },
                { p: "evolution", label: "Evolution" },
                { p: "meta", label: "Meta" },
              ].map((w) => (
                <div key={w.p} className="flex flex-col sm:flex-row items-start sm:items-center gap-2">
                  <Badge variant="outline" className="w-full sm:w-24 justify-center shrink-0">{w.label}</Badge>
                  <code className="flex-1 text-xs bg-nude-100 px-3 py-1.5 rounded-md font-mono break-all sm:truncate w-full sm:w-auto">{`${webhookBase}/${w.p}`}</code>
                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 self-end sm:self-auto" onClick={() => copyHook(w.p)}>
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
