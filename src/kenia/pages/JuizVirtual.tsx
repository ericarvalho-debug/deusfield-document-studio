import { useRef, useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import {
  Gavel,
  Loader2,
  Paperclip,
  Send,
  X,
  FileText,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  Scale,
  Shield,
  Building2,
  Users,
  Landmark,
  Briefcase,
  Home,
  Zap,
  TreePine,
  Globe,
  Heart,
  FileCheck,
  Banknote,
  GraduationCap,
  Sparkles,
  Edit3,
  Copy,
  CheckCircle2,
  Wand2,
  RefreshCw,
  Brain,
} from "lucide-react";
import { Button } from "@/kenia/components/ui/button";
import { Textarea } from "@/kenia/components/ui/textarea";
import { Card } from "@/kenia/components/ui/card";
import { Badge } from "@/kenia/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/kenia/components/ui/tabs";
import AutoImprovePanel from "@/kenia/components/AutoImprovePanel";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_JUDGE_MODEL, requestJudgeReply, resolveJudgeModel } from "../lib/judge-response";
import { requestJudgeAction, type JudgeAction } from "../lib/judge-actions";
import { withBackendFallback } from "../lib/ai-fallback";

const ANON = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const aiFetch = withBackendFallback(() => toast.info("Modelo da nuvem indisponível: respondido pelo Gemini.", { id: "ia-reserva" }));

type Attachment = { name: string; mime: string; dataUrl: string; kind: "image" | "pdf" };
type Msg = { role: "user" | "assistant"; content: string; attachments?: Attachment[] };

const MAX_FILE_MB = 15;

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

const PROVIDER_COLORS: Record<string, string> = {
  openai: "bg-emerald-50 text-emerald-700 border-emerald-200",
  google: "bg-blue-50 text-blue-700 border-blue-200",
  anthropic: "bg-violet-50 text-violet-700 border-violet-200",
  zen: "bg-yellow-50 text-yellow-700 border-yellow-200",
};

const PROVIDER_LABELS: Record<string, string> = {
  openai: "OpenAI",
  google: "Google",
  anthropic: "Anthropic",
  zen: "OpenCode Zen",
};

const AGENTS = [
  { id: "big-pickle", label: "OpenCode Zen", desc: "Gratuito, sem limite, prioridade máxima", provider: "zen" },
  { id: "openai/gpt-5.5", label: "GPT-5.5", desc: "Máximo rigor técnico", provider: "openai" },
  { id: "openai/gpt-5.4", label: "GPT-5.4", desc: "Raciocínio previdenciário avançado", provider: "openai" },
  { id: "openai/gpt-5.2", label: "GPT-5.2", desc: "Análise complexa", provider: "openai" },
  { id: "openai/gpt-5-mini", label: "GPT-5 mini", desc: "Equilibrado", provider: "openai" },
  { id: "openai/gpt-5", label: "GPT-5", desc: "Máxima qualidade OpenAI", provider: "openai" },
  { id: "google/gemini-2.5-flash", label: "Gemini 2.5 Flash", desc: "Rápido e econômico", provider: "google" },
  { id: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro", desc: "Análise jurídica detalhada", provider: "google" },
  { id: "google/gemini-3.5-flash", label: "Gemini 3.5 Flash", desc: "Gemini moderno e eficiente", provider: "google" },
  { id: "google/gemini-3.1-pro-preview", label: "Gemini 3.1 Pro", desc: "Raciocínio Gemini premium", provider: "google" },
  { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", desc: "Raciocínio jurídico premium", provider: "anthropic" },
  { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", desc: "Claude rápido e barato", provider: "anthropic" },
] as const;

const AREAS = [
  { id: "", label: "Geral", desc: "Todas as áreas do direito", icon: Scale },
  { id: "penal", label: "Penal", desc: "CP, CPP, crimes e dosimetria", icon: Shield },
  { id: "civel", label: "Cível", desc: "CC, CPC, contratos e responsabilidade", icon: FileCheck },
  { id: "trabalhista", label: "Trabalhista", desc: "CLT, vínculo e verbas rescisórias", icon: Briefcase },
  { id: "familia", label: "Família", desc: "Divórcio, guarda, pensão e inventário", icon: Heart },
  { id: "previdenciario", label: "Previdenciário", desc: "Aposentadoria, benefícios e EC 103", icon: Landmark },
  { id: "tributario", label: "Tributário", desc: "CTN, tributos e execução fiscal", icon: Banknote },
  { id: "administrativo", label: "Administrativo", desc: "Servidores, licitação e improbidade", icon: Building2 },
  { id: "constitucional", label: "Constitucional", desc: "CF/88, direitos fundamentais e STF", icon: GraduationCap },
  { id: "empresarial", label: "Empresarial", desc: "Sociedades, falência e recuperação", icon: Briefcase },
  { id: "consumidor", label: "Consumidor", desc: "CDC, vícios e cláusulas abusivas", icon: Users },
  { id: "ambiental", label: "Ambiental", desc: "Licenciamento, APP e crimes ambientais", icon: TreePine },
  { id: "eleitoral", label: "Eleitoral", desc: "Candidatura, propaganda e Ficha Limpa", icon: Vote },
  { id: "internacional", label: "Internacional", desc: "Tratados, extradição e cooperação", icon: Globe },
  { id: "sucessoes", label: "Sucessões", desc: "Inventário, testamento e partilha", icon: Home },
] as const;

function Vote(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
      <path d="M10 9H8" />
    </svg>
  );
}

function groupBy<T>(arr: T[], key: (item: T) => string): { label: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const item of arr) {
    const k = key(item);
    if (!map.has(k)) map.set(k, []);
    map.get(k)?.push(item);
  }
  return Array.from(map.entries()).map(([label, items]) => ({ label, items }));
}

export default function JuizVirtual() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [model, setModel] = useState<string>(() => {
    const stored = localStorage.getItem("juiz_model") || "";
    return resolveJudgeModel(stored, AGENTS.map((agent) => agent.id));
  });
  const [area, setArea] = useState<string>(() => {
    const stored = localStorage.getItem("juiz_area") || "";
    return stored;
  });
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Improve sentence / Generate prompt states
  const [improvingSentence, setImprovingSentence] = useState(false);
  const [improvedSentence, setImprovedSentence] = useState<string | null>(null);
  const [showImprovedSentence, setShowImprovedSentence] = useState(false);
  const [improvingPrompt, setImprovingPrompt] = useState(false);
  const [improvedPromptData, setImprovedPromptData] = useState<{ improved_prompt: string; changes?: any[]; reasoning?: string } | null>(null);
  const [showImprovedPrompt, setShowImprovedPrompt] = useState(false);

  const changeModel = (m: string) => {
    setModel(m);
    localStorage.setItem("juiz_model", m);
  };

  const changeArea = (a: string) => {
    setArea(a);
    localStorage.setItem("juiz_area", a);
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: Attachment[] = [];
    for (const file of Array.from(files)) {
      const isImage = file.type.startsWith("image/");
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (!isImage && !isPdf) {
        toast.error(`${file.name}: apenas imagens ou PDF são aceitos.`);
        continue;
      }
      if (file.size > MAX_FILE_MB * 1024 * 1024) {
        toast.error(`${file.name}: excede ${MAX_FILE_MB}MB.`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        added.push({
          name: file.name,
          mime: isPdf ? "application/pdf" : file.type,
          dataUrl,
          kind: isPdf ? "pdf" : "image",
        });
      } catch {
        toast.error(`Falha ao ler ${file.name}.`);
      }
    }
    if (added.length) setAttachments((prev) => [...prev, ...added]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeAttachment = (idx: number) =>
    setAttachments((prev) => prev.filter((_, i) => i !== idx));

  const buildOutgoingMessages = (history: Msg[]) =>
    history.map((m) => {
      if (m.role !== "user" || !m.attachments?.length) {
        return { role: m.role, content: m.content };
      }
      const parts: any[] = [{ type: "text", text: m.content || "Analise os documentos anexados." }];
      for (const a of m.attachments) {
        if (a.kind === "image") {
          parts.push({ type: "image_url", image_url: { url: a.dataUrl } });
        } else {
          parts.push({ type: "file", file: { filename: a.name, file_data: a.dataUrl } });
        }
      }
      return { role: "user", content: parts };
    });

  const send = async () => {
    const text = input.trim();
    if ((!text && attachments.length === 0) || loading || sendingRef.current || actionInFlight.current) return;
    sendingRef.current = true;
    setRequestError(null);
    const userMsg: Msg = { role: "user", content: text, attachments: attachments.length ? attachments : undefined };
    const next: Msg[] = [...messages, userMsg, { role: "assistant", content: "" }];
    setMessages(next);
    setInput("");
    setAttachments([]);
    setLoading(true);

    // Use ref to accumulate streaming content and batch updates
    const streamingContentRef = { current: "" };
    let lastUpdate = 0;
    const UPDATE_INTERVAL_MS = 50; // Batch updates every 50ms

    try {
      const outgoing = buildOutgoingMessages(next.slice(0, -1));
      const { data } = await supabase.auth.getSession();
      const appendDelta = (delta: string) => {
        streamingContentRef.current += delta;
        const now = Date.now();
        if (now - lastUpdate >= UPDATE_INTERVAL_MS) {
          lastUpdate = now;
          setMessages((prev) => {
            const copy = [...prev];
            copy[copy.length - 1] = { role: "assistant", content: streamingContentRef.current };
            return copy;
          });
          queueMicrotask(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }));
        }
      };
      await requestJudgeReply({
        baseUrl: import.meta.env.VITE_SUPABASE_URL,
        authorization: `Bearer ${data.session?.access_token || ANON}`,
        apiKey: ANON, messages: outgoing, model, area, onDelta: appendDelta,
        onReset: () => {
          streamingContentRef.current = "";
          lastUpdate = 0;
          setMessages((prev) => { const copy = [...prev]; copy[copy.length - 1] = { role: "assistant", content: "" }; return copy; });
        },
      }, aiFetch);
      // Final update with complete content
      setMessages((prev) => {
        const copy = [...prev];
        copy[copy.length - 1] = { role: "assistant", content: streamingContentRef.current };
        return copy;
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(msg);
      setRequestError(msg);
      if (!streamingContentRef.current.trim()) {
        setInput(text);
        setAttachments(userMsg.attachments || []);
      }
      setMessages((prev) => {
        if (!streamingContentRef.current.trim()) return prev.slice(0, -2);
        const copy = [...prev];
        copy[copy.length - 1] = { role: "assistant", content: `${streamingContentRef.current}\n\n> Resposta interrompida: ${msg}` };
        return copy;
      });
    } finally {
      sendingRef.current = false;
      setLoading(false);
    }
  };

  const actionInFlight = useRef(false);
  const actionResultRef = useRef<HTMLDivElement>(null);
  const [activeAction, setActiveAction] = useState<{ index: number; action: JudgeAction } | null>(null);
  useEffect(() => {
    if (showImprovedSentence || showImprovedPrompt) actionResultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [showImprovedSentence, showImprovedPrompt, improvedSentence, improvedPromptData]);

  const runJudgeAction = async (action: JudgeAction, index: number) => {
    if (loading || sendingRef.current || actionInFlight.current) return;
    setRequestError(null);
    actionInFlight.current = true;
    setActiveAction({ index, action });
    const prompt = action === "improve_prompt";
    if (prompt) { setImprovingPrompt(true); setShowImprovedPrompt(false); }
    else { setImprovingSentence(true); setShowImprovedSentence(false); }
    try {
      const { data } = await supabase.auth.getSession();
      const result = await requestJudgeAction({
        baseUrl: import.meta.env.VITE_SUPABASE_URL, apiKey: ANON,
        authorization: `Bearer ${data.session?.access_token || ANON}`,
        model, area, action, messages, index,
      }, aiFetch);
      if (prompt) { setImprovedPromptData(result); setShowImprovedPrompt(true); }
      else { setImprovedSentence(result.corrected_response); setShowImprovedSentence(true); }
      toast.success(prompt ? "Prompt melhorado gerado!" : "Sentença melhorada gerada!");
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      toast.error(message);
      setRequestError(message);
    } finally {
      actionInFlight.current = false; setActiveAction(null);
      setImprovingPrompt(false); setImprovingSentence(false);
    }
  };
  const generatePrompt = (index: number) => runJudgeAction("improve_prompt", index);
  const improveSentence = (index: number) => runJudgeAction("improve_judge_sentence", index);

  const selectedAgent = AGENTS.find((a) => a.id === model);
  const selectedArea = AREAS.find((a) => a.id === area);
  const agentGroups = groupBy([...AGENTS], (a) => a.provider);

  return (
    <div className="max-w-5xl mx-auto p-3 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <Gavel className="h-6 w-6 text-primary" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold">Juiz Virtual</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Descreva o caso. O agente emite um parecer imparcial fundamentado no direito brasileiro.
          </p>
        </div>
      </div>

      {/* Config Panel — collapsible */}
      <div className="rounded-xl border border-border bg-card overflow-hidden transition-all duration-300 ease-in-out">
        <button
          type="button"
          onClick={() => setConfigOpen((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-muted/50 transition-colors"
        >
          <div className="flex items-center gap-2">
            <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-300 ${configOpen ? "rotate-180" : ""}`} />
            <span className="text-muted-foreground">Configuração</span>
            <Badge variant="secondary" className="text-[10px] font-normal gap-1">
              {selectedAgent?.label || DEFAULT_JUDGE_MODEL}
              <span className="text-muted-foreground">·</span>
              {selectedArea?.label || "Geral"}
            </Badge>
          </div>
        </button>

        <div
          className="grid transition-all duration-300 ease-in-out"
          style={{
            gridTemplateRows: configOpen ? "1fr" : "0fr",
            opacity: configOpen ? 1 : 0,
          }}
        >
          <div className="overflow-hidden">
            <div className="px-4 pb-4 border-t border-border">
              <Tabs defaultValue="agents" className="mt-3">
                <TabsList className="w-full sm:w-auto">
                  <TabsTrigger value="agents">Agentes Virtuais</TabsTrigger>
                  <TabsTrigger value="areas">Área de Especialização</TabsTrigger>
                </TabsList>

                <TabsContent value="agents" className="mt-3 space-y-4">
                  {agentGroups.map(({ label, items }) => (
                    <div key={label}>
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="outline" className={`text-[10px] font-semibold uppercase tracking-wider ${PROVIDER_COLORS[label] || ""}`}>
                          {PROVIDER_LABELS[label] || label}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                        {items.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => changeModel(a.id)}
                            className={`text-left rounded-lg border p-2.5 transition-all ${
                              model === a.id
                                ? "bg-primary text-primary-foreground border-primary shadow-sm"
                                : "bg-card border-border hover:border-primary/40 hover:bg-muted/50"
                            }`}
                          >
                            <div className="text-xs font-semibold leading-tight">{a.label}</div>
                            <div className={`text-[11px] mt-0.5 leading-snug ${model === a.id ? "opacity-80" : "text-muted-foreground"}`}>
                              {a.desc}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="areas" className="mt-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {AREAS.map((a) => {
                      const Icon = a.icon;
                      const isActive = area === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => changeArea(a.id)}
                          className={`text-left rounded-lg border p-2.5 transition-all group ${
                            isActive
                              ? "bg-primary text-primary-foreground border-primary shadow-sm"
                              : "bg-card border-border hover:border-primary/40 hover:bg-muted/50"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? "text-primary-foreground" : "text-muted-foreground group-hover:text-primary"}`} />
                            <div className="text-xs font-semibold leading-tight">{a.label}</div>
                          </div>
                          <div className={`text-[11px] mt-1 leading-snug ${isActive ? "opacity-80" : "text-muted-foreground"}`}>
                            {a.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </div>
      </div>

      <AutoImprovePanel area={area} />

      {/* Chat area */}
      <Card
        ref={scrollRef}
        className="p-3 sm:p-4 h-[50vh] sm:h-[55vh] overflow-y-auto space-y-4 bg-card"
      >
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center space-y-4 py-8">
            <div className="h-16 w-16 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Scale className="h-8 w-8 text-primary/60" />
            </div>
            <div className="space-y-2 max-w-md">
              <p className="text-sm font-medium text-foreground">Descreva seu caso jurídico</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Anexe documentos (PDF ou imagens) e descreva os fatos. O agente selecionado emitirá um parecer fundamentado no direito brasileiro.
              </p>
            </div>
            <div className="bg-muted/50 rounded-lg px-4 py-3 max-w-sm text-xs text-muted-foreground italic">
              "Trabalhei 3 anos sem carteira assinada, fui demitido sem aviso prévio. Tenho conversas de WhatsApp com o patrão confirmando o contrato. Quais direitos posso cobrar?"
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={`rounded-xl px-3 py-2 max-w-[85%] text-sm ${
                m.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground border border-border"
              }`}
            >
              {m.role === "assistant" ? (
                <div className="space-y-2">
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    <ReactMarkdown>{m.content || "…"}</ReactMarkdown>
                  </div>
                  {/* Action buttons for assistant messages */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/50">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => improveSentence(i)}
                      disabled={improvingSentence || improvingPrompt || loading || !m.content.trim()}
                      className="h-7 text-xs gap-1"
                      title="Melhorar esta sentença com IA"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{activeAction?.index === i && activeAction.action === "improve_judge_sentence" ? "Melhorando…" : "Melhorar sentença"}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => generatePrompt(i)}
                      disabled={improvingSentence || improvingPrompt || loading || !m.content.trim()}
                      className="h-7 text-xs gap-1"
                      title="Gerar prompt melhorado para o Juiz"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{activeAction?.index === i && activeAction.action === "improve_prompt" ? "Gerando…" : "Gerar prompt"}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigator.clipboard.writeText(m.content || "").then(() => toast.success("Copiado!"))}
                      className="h-7 text-xs gap-1 ml-auto"
                      title="Copiar resposta"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {m.content && <div className="whitespace-pre-wrap">{m.content}</div>}
                  {m.attachments?.length ? (
                    <div className="flex flex-wrap gap-2">
                      {m.attachments.map((a, k) =>
                        a.kind === "image" ? (
                          <img key={k} src={a.dataUrl} alt={a.name} className="max-h-32 rounded border border-primary-foreground/20" />
                        ) : (
                          <div key={k} className="flex items-center gap-1 rounded bg-primary-foreground/10 px-2 py-1 text-xs">
                            <FileText className="h-3 w-3" /> {a.name}
                          </div>
                        )
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        ))}
      </Card>

      {/* Improved Sentence Modal */}
      {showImprovedSentence && improvedSentence && (
        <Card ref={actionResultRef} role="status" className="border-primary/50 shadow-lg">
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-primary">
                <Sparkles className="h-4 w-4" />
                Sentença Melhorada
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setShowImprovedSentence(false); setImprovedSentence(null); }}
                className="h-7 w-7"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="prose prose-sm dark:prose-invert max-w-none bg-muted/30 rounded-lg p-3">
              {improvedSentence}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => navigator.clipboard.writeText(improvedSentence).then(() => toast.success("Copiado!"))}
                className="flex-1"
              >
                <Copy className="h-4 w-4 mr-1" /> Copiar sentença melhorada
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => { setShowImprovedSentence(false); setImprovedSentence(null); }}
              >
                Fechar
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Improved Prompt Modal */}
      {showImprovedPrompt && improvedPromptData && (
        <Card ref={actionResultRef} role="status" className="border-amber-200 shadow-lg">
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-700">
                <Sparkles className="h-4 w-4" />
                Prompt Melhorado para o Juiz
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setShowImprovedPrompt(false); setImprovedPromptData(null); }}
                className="h-7 w-7"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {improvedPromptData.changes?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-amber-700">Principais melhorias:</p>
                {improvedPromptData.changes.map((c, i) => (
                  <div key={i} className="p-2 rounded bg-amber-50 border border-amber-200 text-xs">
                    <div className="text-red-600 line-through">{c.original?.slice(0, 100)}...</div>
                    <div className="text-green-600">{c.corrected?.slice(0, 100)}...</div>
                    <div className="text-[10px] text-amber-600 italic mt-0.5">{c.reason}</div>
                  </div>
                ))}
              </div>
            )}
            {improvedPromptData.reasoning && (
              <div className="p-2 rounded bg-amber-50 border border-amber-200">
                <p className="text-[10px] font-medium text-amber-700 mb-1">Raciocínio:</p>
                <p className="text-xs text-amber-800 italic">{improvedPromptData.reasoning}</p>
              </div>
            )}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 max-h-60 overflow-y-auto">
              <pre className="text-[10px] whitespace-pre-wrap font-mono">{improvedPromptData.improved_prompt}</pre>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => navigator.clipboard.writeText(improvedPromptData.improved_prompt).then(() => toast.success("Prompt copiado!"))}
                className="flex-1"
              >
                <Copy className="h-4 w-4 mr-1" /> Copiar prompt
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => { setShowImprovedPrompt(false); setImprovedPromptData(null); }}
              >
                Fechar
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Attachments preview */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((a, i) => (
            <div key={i} className="flex items-center gap-2 rounded-lg border border-border bg-muted px-2 py-1 text-xs">
              {a.kind === "image" ? <ImageIcon className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
              <span className="max-w-[160px] truncate">{a.name}</span>
              <button type="button" onClick={() => removeAttachment(i)} className="opacity-60 hover:opacity-100">
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {requestError && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {requestError}
        </div>
      )}
      {loading && <p role="status" className="text-sm text-muted-foreground">O Juiz Virtual está analisando o caso. Aguarde a conclusão.</p>}

      {/* Input row */}
      <div className="flex gap-2 items-end">
        <Button
          type="button"
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading}
          className="h-[90px] px-4 shrink-0"
          title="Anexar PDF ou imagem"
        >
          <Paperclip className="h-5 w-5" />
        </Button>
        <Textarea
          aria-label="Caso jurídico"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Descreva os fatos, provas e anexe PDF/imagens (Ctrl/Cmd+Enter envia)"
          className="min-h-[60px] sm:min-h-[90px]"
          disabled={loading}
        />
        <Button aria-label="Enviar caso" onClick={send} disabled={loading || (!input.trim() && attachments.length === 0)} className="h-[90px] px-5 shrink-0">
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
        </Button>
      </div>
    </div>
  );
}
