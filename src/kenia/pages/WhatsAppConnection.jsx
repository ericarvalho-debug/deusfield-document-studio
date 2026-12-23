import { useEffect, useRef, useState, useCallback } from "react";
import { Card } from "@/kenia/components/ui/card";
import { Button } from "@/kenia/components/ui/button";
import { Input } from "@/kenia/components/ui/input";
import { Label } from "@/kenia/components/ui/label";
import { Badge } from "@/kenia/components/ui/badge";
import { toast } from "sonner";
import { BACKEND_URL, BAILEYS_URL } from "@/kenia/lib/api";
import {
  CheckCircle2, XCircle, Loader2, QrCode, LogOut, RefreshCw, AlertTriangle, Smartphone,
  Info, ExternalLink, Wrench, Database,
} from "lucide-react";

const LS_BASE = "wa_conn_base_url";
const LS_TOKEN = "wa_conn_token";
const LS_INSTANCE = "wa_conn_instance";

// Endpoints reais do backend Baileys WhatsApp
const EP_STATUS = "/api/whatsapp/baileys/status";
const EP_QR = "/api/whatsapp/baileys/qr";
const EP_RESTART = "/api/whatsapp/baileys/reconnect";
const EP_LOGOUT = "/api/whatsapp/baileys/logout";

const DEFAULT_BASE = BAILEYS_URL;

// Verifica se está em modo estático (sem backend real)
const isStaticMode = () => {
  const url = localStorage.getItem(LS_BASE) || BACKEND_URL;
  if (!url) return true;
  if (url.includes("localhost") || url.includes("127.0.0.1")) return true;
  // Se a URL parece válida (https://...), assumimos que NÃO é estático
  // A verificação real de conectividade será feita via testConnection / fetchStatus
  return false;
};

export default function WhatsAppConnection() {
  const [baseUrl, setBaseUrl] = useState(() => localStorage.getItem(LS_BASE) || DEFAULT_BASE);
  const [token, setToken] = useState(() => localStorage.getItem(LS_TOKEN) || "");
  const [instance, setInstance] = useState(() => localStorage.getItem(LS_INSTANCE) || "");
  const [status, setStatus] = useState(null); // { connected, ... }
  const [qr, setQr] = useState(null);
  const [loading, setLoading] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [lostAlert, setLostAlert] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [lastError, setLastError] = useState(null);
  const prevConnectedRef = useRef(false);

  const headers = useCallback(
    () => ({
      "x-internal-token": token,
      "Content-Type": "application/json",
      ...(instance ? { "x-baileys-instance": instance } : {}),
    }),
    [token, instance]
  );

  const callApi = useCallback(
    async (path, method = "GET", body) => {
      if (!baseUrl) throw new Error("Configure a URL base do backend.");
      const url = `${baseUrl.replace(/\/$/, "")}${path}`;
      const opts = { method, headers: headers() };
      if (body) opts.body = JSON.stringify(body);
      console.log(`[WhatsApp] ${method} ${url}`, { hasToken: !!token, instance });
      const res = await fetch(url, opts);
      const ct = res.headers.get("content-type") || "";
      const raw = ct.includes("application/json") ? await res.json() : await res.text();
      console.log(`[WhatsApp] Response ${res.status}:`, raw);
      if (!res.ok) {
        if (typeof raw === "string" && /Cannot (POST|GET)/i.test(raw)) {
          throw new Error(`Endpoint ${method} ${path} não existe no backend (${res.status}). Verifique se a URL base aponta para o servidor Kenia WhatsApp.`);
        }
        const msg = typeof raw === "string" ? raw.slice(0, 180) : raw?.error || raw?.message || `HTTP ${res.status}`;
        throw new Error(msg);
      }
      return raw;
    },
    [baseUrl, headers]
  );

  const fetchStatus = useCallback(async (silent = false) => {
    try {
      const data = await callApi(EP_STATUS, "GET");
      const connected = !!(data?.connected ?? data?.state?.connected ?? data?.ready);
      setStatus({ ...(data || {}), connected });
      setLastError(null);
      return { ...(data || {}), connected };
    } catch (e) {
      const msg = e?.message || String(e);
      console.error("[WhatsApp] fetchStatus error:", msg);
      setStatus({ connected: false, error: msg });
      setLastError(msg);
      if (!silent) toast.error(`Erro ao buscar status: ${msg}`);
      return null;
    }
  }, [callApi]);

  const fetchQr = useCallback(async () => {
    try {
      const data = await callApi(EP_QR, "GET");
      const qrVal = data?.qr || data?.dataURL || data?.image || null;
      if (qrVal) setQr(qrVal);
      setLastError(null);
      return { qr: qrVal };
    } catch (e) {
      const msg = e?.message || String(e);
      console.error("[WhatsApp] fetchQr error:", msg);
      setLastError(msg);
      toast.error(`Erro ao buscar QR: ${msg}`);
      return null;
    }
  }, [callApi]);

  const saveConfig = () => {
    if (!/^https?:\/\//i.test(baseUrl.trim())) {
      toast.error("URL base inválida. Use o endereço completo do backend, ex.: https://meu-backend.onrender.com");
      return;
    }
    localStorage.setItem(LS_BASE, baseUrl.trim());
    localStorage.setItem(LS_TOKEN, token);
    localStorage.setItem(LS_INSTANCE, instance.trim());
    toast.success("Configuração salva");
    // Força refresh imediato
    fetchStatus();
    if (!status?.connected) fetchQr();
  };

  const testConnection = async () => {
    if (!/^https?:\/\//i.test(baseUrl.trim())) {
      toast.error("URL base inválida");
      return;
    }
    setLoading(true);
    try {
      // Testa se o backend responde
      const url = `${baseUrl.replace(/\/$/, "")}/api/health`;
      const res = await fetch(url, { method: "GET" });
      if (res.ok) {
        toast.success("Backend acessível ✓");
      } else {
        toast.warning(`Backend respondeu HTTP ${res.status}`);
      }
    } catch (e) {
      toast.error(`Não foi possível alcançar o backend: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const refreshQrOnly = async () => {
    if (!baseUrl) {
      toast.error("Informe a URL base do backend primeiro");
      return;
    }
    setLoading(true);
    try {
      const got = await fetchQr();
      if (got?.qr) {
        toast.success("QR atualizado");
      } else {
        toast.warning("QR não disponível no momento. Tente 'Gerar Novo QR Code' para forçar reinício.");
      }
    } catch (e) {
      toast.error(`Erro ao buscar QR: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const generateQr = async () => {
    if (!baseUrl) {
      toast.error("Informe a URL base do backend primeiro");
      return;
    }
    if (!/^https?:\/\//i.test(baseUrl)) {
      toast.error("URL base inválida — deve começar com http(s)://");
      return;
    }
    if (isStaticMode()) {
      toast.error("Modo estático detectado. Configure VITE_BACKEND_URL no deploy ou use uma URL de backend real (Render/Railway/VPS).");
      return;
    }
    setRestarting(true);
    setQr(null);
    try {
      await callApi(EP_RESTART, "POST", { instance: instance.trim() || undefined });
      toast.success("Reinício solicitado — aguardando QR...");
      let got = null;
      for (let i = 0; i < 5 && !got?.qr; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        got = await fetchQr();
      }
      if (!got?.qr) toast.warning("QR ainda não disponível. Verifique se o backend Baileys está rodando e tente novamente.");
    } catch (e) {
      toast.error(`Falha ao reiniciar: ${e.message}`);
    } finally {
      setRestarting(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm("Deseja realmente desconectar o WhatsApp?")) return;
    setLoggingOut(true);
    try {
      await callApi(EP_LOGOUT, "POST");
      toast.success("WhatsApp desconectado");
      setStatus({ connected: false });
      setQr(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoggingOut(false);
    }
  };


  // Initial fetch on mount + when baseUrl/token change
  useEffect(() => {
    if (!baseUrl) return;
    fetchStatus();
    if (!status?.connected) fetchQr();
  }, [baseUrl, token]);

  // Polling QR a cada 20s enquanto desconectado
  useEffect(() => {
    if (!baseUrl) return;
    if (status?.connected) return;
    const t = setInterval(() => fetchQr(), 20000);
    return () => clearInterval(t);
  }, [baseUrl, token, status?.connected, fetchQr]);

  // Monitor de status a cada 30s + detecção de perda de sessão
  useEffect(() => {
    if (!baseUrl) return;
    const t = setInterval(async () => {
      const s = await fetchStatus(true);
      if (s && !s.connected && prevConnectedRef.current) {
        setLostAlert(true);
        toast.warning("A sessão do WhatsApp foi perdida. Gere um novo QR Code.");
      }
      if (s) prevConnectedRef.current = !!s.connected;
    }, 30000);
    return () => clearInterval(t);
  }, [baseUrl, token, fetchStatus]);

  // Quando conectado, limpa QR
  useEffect(() => {
    if (status?.connected) {
      setQr(null);
      setLostAlert(false);
    }
  }, [status?.connected]);

  const renderStatusBadge = () => {
    if (!status) return <Badge variant="outline" className="bg-nude-100 text-nude-600"><Loader2 className="w-3 h-3 mr-1 animate-spin" />Carregando status...</Badge>;
    if (status.connected) return <Badge className="bg-emerald-600"><CheckCircle2 className="w-3 h-3 mr-1" />Conectado ✅</Badge>;
    return <Badge variant="destructive"><XCircle className="w-3 h-3 mr-1" />Desconectado ❌</Badge>;
  };

  const manualRefresh = async () => {
    setLoading(true);
    await fetchStatus();
    if (!status?.connected) await fetchQr();
    setLoading(false);
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs tracking-widest uppercase text-gold-600 font-semibold">Admin</div>
          <h1 className="font-display font-bold text-2xl flex items-center gap-2">
            <Smartphone className="w-6 h-6" /> WhatsApp Connection
          </h1>
        </div>
        <Button variant="outline" onClick={manualRefresh} disabled={loading}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
          Atualizar
        </Button>
      </div>

      <Card className="p-5 space-y-3">
        <h3 className="font-semibold">Configuração do Backend (Baileys)</h3>

        {isStaticMode() && (
          <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <strong>Modo estático detectado.</strong> O QR Code não funcionará sem um backend Baileys real.
              <br />
              <ul className="mt-1 list-disc list-inside space-y-1 text-xs">
                <li>Deploy do backend: <a href="https://github.com/erijohnsondesousa/kenia-whatsapp-backend" target="_blank" rel="noopener noreferrer" className="underline">kenia-whatsapp-backend</a> (Render/Railway/VPS)</li>
                <li>Configure <code className="px-1 bg-amber-100 rounded">VITE_BACKEND_URL=https://seu-backend.onrender.com</code> no deploy do frontend</li>
                <li>Ou insira a URL e token abaixo e salve</li>
              </ul>
            </div>
          </div>
        )}
        {baseUrl && baseUrl !== DEFAULT_BASE && isStaticMode() && (
          <div className="p-3 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-sm flex items-start gap-2">
            <Info className="w-4 h-4 mt-0.5 shrink-0" />
            <div>
              <strong>URL personalizada detectada.</strong> Clique em "Salvar configuração" para usar seu backend <code>{baseUrl}</code>.
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <Label>URL base do Backend</Label>
            <Input
              placeholder="https://seu-backend.onrender.com"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              disabled={isStaticMode() && !baseUrl.includes("localhost")}
            />
          </div>
          <div>
            <Label>x-internal-token</Label>
            <Input
              type="password"
              placeholder="seu token interno"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </div>
          <div>
            <Label>Instância Baileys (opcional)</Label>
            <Input
              placeholder="ex: kenia-main"
              value={instance}
              onChange={(e) => setInstance(e.target.value)}
            />
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={saveConfig} className="bg-nude-900 hover:bg-nude-800 flex-1" disabled={isStaticMode() && baseUrl === DEFAULT_BASE}>
            <Database className="w-4 h-4 mr-2" /> Salvar configuração
          </Button>
          <Button variant="outline" onClick={testConnection} disabled={loading} className="border-sky-700/50 text-sky-300 hover:bg-sky-500/10">
            <Wrench className="w-4 h-4 mr-2" /> Testar conexão
          </Button>
          <Button variant="outline" onClick={() => setShowHelp(!showHelp)} className="border-gold-700/50 text-gold-200">
            <Info className="w-4 h-4 mr-2" /> Ajuda
          </Button>
        </div>
      </Card>

      {showHelp && (
        <Card className="p-4 space-y-3 border-gold-700/30 bg-nude-900/40">
          <h4 className="font-semibold text-gold-200 flex items-center gap-2">
            <Info className="w-4 h-4" /> Como conectar o WhatsApp (Baileys)
          </h4>
          <div className="space-y-2 text-sm text-nude-300">
            <p><strong>1. Backend Baileys necessário:</strong> O painel precisa de um servidor Node.js rodando o <code>@whiskeysockets/baileys</code>.</p>
            <p><strong>2. Deploy rápido (Render):</strong></p>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li>Fork/clone: <a href="https://github.com/erijohnsondesousa/kenia-whatsapp-backend" target="_blank" rel="noopener" className="underline text-gold-400">github.com/erijohnsondesousa/kenia-whatsapp-backend</a></li>
              <li>New Web Service no Render → conecte o repo</li>
              <li>Build: <code className="px-1 bg-nude-800 rounded">npm install</code></li>
              <li>Start: <code className="px-1 bg-nude-800 rounded">node server.js</code></li>
              <li>Env vars: <code>INTERNAL_TOKEN</code> (gere um segredo), <code>PORT=10000</code></li>
            </ul>
            <p><strong>3. Configure aqui:</strong></p>
            <ul className="list-disc list-inside space-y-1 ml-4">
              <li>URL base: <code>https://seu-backend.onrender.com</code></li>
              <li>Token: o mesmo <code>INTERNAL_TOKEN</code> do backend</li>
              <li>Instância: nome da instância (ex: <code>kenia-main</code>) — opcional se usar só uma</li>
            </ul>
            <p><strong>4. Gere o QR:</strong> Clique em "Gerar Novo QR Code", escaneie no WhatsApp → Dispositivos conectados.</p>
            <p className="text-xs text-nude-500">Endpoints esperados no backend: <code>/api/whatsapp/baileys/status</code>, <code>/api/whatsapp/baileys/qr</code>, <code>/api/whatsapp/baileys/reconnect</code>, <code>/api/whatsapp/baileys/logout</code></p>
          </div>
        </Card>
      )}

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Status</h3>
          {renderStatusBadge()}
        </div>

        {lostAlert && !status?.connected && (
          <div className="flex items-start gap-2 p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-sm">
            <AlertTriangle className="w-4 h-4 mt-0.5" />
            A sessão do WhatsApp foi perdida. Gere um novo QR Code.
          </div>
        )}

        {lastError && !status?.connected && (
          <div className="flex items-start gap-2 p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-900 text-sm">
            <AlertTriangle className="w-4 h-4 mt-0.5" />
            <div>
              <strong>Erro na conexão:</strong>
              <pre className="mt-1 text-xs font-mono whitespace-pre-wrap bg-rose-100 p-2 rounded">{lastError}</pre>
              <p className="mt-1 text-xs">Verifique se o token está correto e se os endpoints existem no backend.</p>
            </div>
          </div>
        )}

        {status?.connected ? (
          <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900">
            WhatsApp conectado com sucesso
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <Button
                onClick={refreshQrOnly}
                disabled={restarting || !baseUrl}
                variant="secondary"
                className="flex-1"
              >
                <RefreshCw className="w-4 h-4 mr-2" /> Atualizar QR (sem reiniciar)
              </Button>
              <Button onClick={generateQr} disabled={restarting || !baseUrl} className="flex-1">
                {restarting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Reiniciando...</> : <><QrCode className="w-4 h-4 mr-2" />Gerar Novo QR Code (reinicia)</>}
              </Button>
            </div>
            {qr && (
              <div className="flex flex-col items-center gap-2 p-4 border rounded-md bg-white">
                <img src={qr} alt="WhatsApp QR Code" className="w-64 h-64" />
                <p className="text-xs text-nude-500">Escaneie no WhatsApp → Dispositivos conectados</p>
                <p className="text-xs text-amber-600">⚠️ QR expira em ~15 min. Se der "não é possível conectar", desconecte um aparelho no celular.</p>
              </div>
            )}
            {!qr && (
              <p className="text-center text-nude-500 text-sm">Clique em "Atualizar QR" para buscar o código atual</p>
            )}
          </div>
        )}

        {status?.connected && (
          <Button variant="destructive" onClick={disconnect} disabled={loggingOut}>
            {loggingOut ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <LogOut className="w-4 h-4 mr-2" />}
            Desconectar WhatsApp
          </Button>
        )}
      </Card>
    </div>
  );
}
