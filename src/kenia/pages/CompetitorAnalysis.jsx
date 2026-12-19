import { useState, useEffect } from "react";
import { Card } from "@/kenia/components/ui/card";
import { Button } from "@/kenia/components/ui/button";
import { Badge } from "@/kenia/components/ui/badge";
import { Input } from "@/kenia/components/ui/input";
import { Label } from "@/kenia/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/kenia/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/kenia/components/ui/dialog";
import {
  TrendingUp, BarChart3,
  Sparkles, Loader2, Trash2, Plus, Eye, Heart, MessageCircle,
  Share2, Instagram, Target, Zap, AlertTriangle, CheckCircle2, X,
  Download, Copy, Image, Video, FileText, Maximize2,
  Users, Award, TrendingUp as TrendingUpIcon, Table,
  Facebook, Linkedin, Twitter, Youtube, KeyRound,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line,
  RadialBarChart, RadialBar,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const STORAGE_KEY = "dstboard:competitors.v1";
const ANALYSIS_KEY = "dstboard:competitor-analysis.v1";
const IG_SESSION_KEY = "dstboard:instagram-sessionid.v1";

const readIgSessionId = () => {
  try { return localStorage.getItem(IG_SESSION_KEY) || ""; } catch { return ""; }
};

const formatNumber = (n) => {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(n);
};

const readCompetitors = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
};
const writeCompetitors = (list) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch {}
};
const readAnalysis = () => {
  try { return JSON.parse(localStorage.getItem(ANALYSIS_KEY) || "{}"); } catch { return {}; }
};
const writeAnalysis = (obj) => {
  try { localStorage.setItem(ANALYSIS_KEY, JSON.stringify(obj)); } catch {}
};

export default function CompetitorAnalysis() {
  const [competitors, setCompetitors] = useState(readCompetitors);
  const [analysis, setAnalysis] = useState(readAnalysis);
  const [loading, setLoading] = useState(null);
  const [formHandle, setFormHandle] = useState("");
  const [formName, setFormName] = useState("");
  const [formNiche, setFormNiche] = useState(" advocacia");
  const [showForm, setShowForm] = useState(false);
  const [igSessionId, setIgSessionId] = useState(readIgSessionId);
  const [igLoginOpen, setIgLoginOpen] = useState(false);
  const [igSessionInput, setIgSessionInput] = useState(readIgSessionId);

  const saveIgSession = (valueOverride) => {
    const value = (typeof valueOverride === "string" ? valueOverride : igSessionInput || "").trim();
    try {
      if (value) localStorage.setItem(IG_SESSION_KEY, value);
      else localStorage.removeItem(IG_SESSION_KEY);
    } catch {}
    setIgSessionId(value);
    setIgSessionInput(value);
    setIgLoginOpen(false);
    if (value) toast.success("Instagram conectado no modo fácil!");
    else toast.info("Sessão do Instagram removida.");
  };

  useEffect(() => { writeCompetitors(competitors); }, [competitors]);
  useEffect(() => { writeAnalysis(analysis); }, [analysis]);

  const addCompetitor = () => {
    const handle = formHandle.replace("@", "").trim();
    if (!handle) { toast.error("Informe o @ do Instagram"); return; }
    if (competitors.length >= 4) { toast.error("Máximo de 4 concorrentes"); return; }
    if (competitors.find((c) => c.handle === handle)) { toast.error("Concorrente já adicionado"); return; }
    const newComp = {
      id: `comp-${Date.now()}`,
      handle,
      name: formName || handle,
      niche: formNiche,
      added_at: new Date().toISOString(),
    };
    setCompetitors((prev) => [...prev, newComp]);
    setFormHandle("");
    setFormName("");
    setShowForm(false);
    toast.success(`@${handle} adicionado`);
  };

  const removeCompetitor = (id) => {
    if (!confirm("Remover este concorrente?")) return;
    setCompetitors((prev) => prev.filter((c) => c.id !== id));
    setAnalysis((prev) => { const next = { ...prev }; delete next[id]; return next; });
    toast.success("Concorrente removido");
  };

  const runAnalysis = async (comp) => {
    setLoading(comp.id);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;
      const supaUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      const headers = {
        "Content-Type": "application/json",
        apikey: anonKey || "",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      let posts = [];
      try {
        const mediaResp = await fetch(`${supaUrl}/functions/v1/fetch-instagram-media`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            username: comp.handle,
            limit: 25,
            ...(igSessionId ? { session_id: igSessionId } : {}),
          }),
        });
        if (mediaResp.ok) {
          const mediaData = await mediaResp.json();
          posts = mediaData.media || [];
        }
      } catch {}

      const resp = await fetch(`${supaUrl}/functions/v1/competitor-analysis`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          handle: comp.handle,
          name: comp.name,
          niche: comp.niche,
          posts: posts.map((p) => ({
            type: p.media_type,
            caption: p.caption,
            timestamp: p.timestamp,
            likes: p.like_count,
            comments: p.comments_count,
            permalink: p.permalink,
          })),
        }),
      });

      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.analysis) {
        throw new Error(data?.error || `HTTP ${resp.status}`);
      }

      setAnalysis((prev) => ({
        ...prev,
        [comp.id]: { ...data.analysis, analyzed_at: new Date().toISOString() },
      }));
      toast.success(`Análise de @${comp.handle} concluída!`);
    } catch (e) {
      toast.error("Erro na análise: " + (e?.message || "falha"));
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 bg-white border-b border-nude-200 flex items-center justify-between shrink-0">
        <div>
          <div className="text-xs tracking-widest uppercase text-gold-600 font-semibold flex items-center gap-1.5">
            <Target className="w-3 h-3" /> Inteligência Competitiva
          </div>
          <h2 className="font-serif text-xl sm:text-2xl text-nude-900 mt-1">Análise de Concorrentes</h2>
          <div className="text-xs text-nude-500 mt-0.5">Analise perfis de concorrentes no Instagram e descubra oportunidades</div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="bg-gold-50 text-gold-700 border border-gold-200 text-xs">
            {competitors.length}/4 concorrentes
          </Badge>
          <Button
            size="sm"
            variant="outline"
            className={`gap-1.5 text-xs ${igSessionId ? "border-emerald-300 text-emerald-700 bg-emerald-50" : ""}`}
            onClick={() => { setIgSessionInput(igSessionId); setIgLoginOpen(true); }}
            data-testid="ig-easy-login-btn"
          >
            {igSessionId ? <CheckCircle2 className="w-3.5 h-3.5" /> : <KeyRound className="w-3.5 h-3.5" />}
            {igSessionId ? "Instagram conectado" : "Login fácil Instagram"}
          </Button>
          <Button
            size="sm"
            className="bg-nude-900 hover:bg-nude-800 gap-1.5 text-xs"
            onClick={() => setShowForm(true)}
            data-testid="add-competitor-btn"
          >
            <Plus className="w-3.5 h-3.5" /> Adicionar
          </Button>
        </div>
      </div>

      {/* Add competitor form */}
      {showForm && (
        <div className="px-6 py-4 bg-gold-50 border-b border-gold-200 shrink-0">
          <div className="flex items-center gap-2 mb-3">
            <Instagram className="w-4 h-4 text-pink-600" />
            <span className="text-sm font-semibold text-nude-800">Novo Concorrente</span>
            <Button variant="ghost" size="sm" className="ml-auto h-7 w-7 p-0" onClick={() => setShowForm(false)}>
              <X className="w-4 h-4" />
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[180px]">
              <Label className="text-xs">@ Instagram</Label>
              <Input
                placeholder="ex: escritorio_exemplo"
                value={formHandle}
                onChange={(e) => setFormHandle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCompetitor()}
                data-testid="competitor-handle"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <Label className="text-xs">Nome (opcional)</Label>
              <Input
                placeholder="Ex: Escritório Souza & Associados"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
              />
            </div>
            <div className="min-w-[160px]">
              <Label className="text-xs">Segmento</Label>
              <Select value={formNiche} onValueChange={setFormNiche}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value=" advocacia">Advocacia</SelectItem>
                  <SelectItem value=" direito civil">Direito Civil</SelectItem>
                  <SelectItem value=" direito trabalhista">Direito Trabalhista</SelectItem>
                  <SelectItem value=" direito penal">Direito Penal</SelectItem>
                  <SelectItem value=" direito de família">Direito de Família</SelectItem>
                  <SelectItem value=" direito tributário">Direito Tributário</SelectItem>
                  <SelectItem value=" marketing digital">Marketing Digital</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              className="bg-gold-600 hover:bg-gold-700 text-white gap-1.5"
              onClick={addCompetitor}
              data-testid="submit-competitor"
            >
              <Plus className="w-4 h-4" /> Adicionar
            </Button>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        {competitors.length === 0 ? (
          <EmptyState onAdd={() => setShowForm(true)} />
        ) : (
          <div className="space-y-6 max-w-6xl mx-auto">
            {competitors.map((comp) => (
              <CompetitorCard
                key={comp.id}
                competitor={comp}
                result={analysis[comp.id]}
                loading={loading === comp.id}
                onAnalyze={() => runAnalysis(comp)}
                onRemove={() => removeCompetitor(comp.id)}
                igSessionId={igSessionId}
                onNeedLogin={() => setIgLoginOpen(true)}
              />
            ))}
            {/* Comparison Charts Section */}
            {competitors.filter(c => analysis[c.id]).length >= 2 && (
              <ComparisonCharts competitors={competitors} analysis={analysis} />
            )}
          </div>
        )}
      </div>

      {/* Login fácil do Instagram (cookie sessionid) */}
      <Dialog open={igLoginOpen} onOpenChange={setIgLoginOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Instagram className="w-5 h-5 text-pink-600" /> Conectar Instagram (modo fácil)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <p className="text-nude-600">
              Sem criar app no Meta. Você só cola o cookie <code>sessionid</code> da sua conta —
              ele fica salvo apenas neste navegador.
            </p>
            <ol className="list-decimal pl-5 space-y-1.5 text-nude-700">
              <li>Abra <strong>instagram.com</strong> no computador e faça login.</li>
              <li>Pressione <strong>F12</strong> → aba <strong>Application</strong> → <strong>Cookies</strong> → <strong>https://www.instagram.com</strong>.</li>
              <li>Copie o valor da linha <code>sessionid</code>.</li>
              <li>Cole no campo abaixo e clique em <strong>Salvar</strong>.</li>
            </ol>
            <div>
              <Label>Cookie sessionid</Label>
              <Input
                type="password"
                value={igSessionInput}
                onChange={(e) => setIgSessionInput(e.target.value)}
                placeholder="cole aqui o valor do sessionid"
                data-testid="ig-sessionid-input"
              />
            </div>
            <div className="text-[11px] text-nude-500 bg-nude-50 border border-nude-200 rounded p-2">
              Modo não oficial para uso pessoal. Se a sessão expirar, repita o processo.
              A alternativa oficial é o OAuth via Meta (página Criativos).
            </div>
          </div>
          <DialogFooter className="gap-2">
            {igSessionId && (
              <Button variant="outline" onClick={() => saveIgSession("")}>
                Desconectar
              </Button>
            )}
            <Button onClick={() => saveIgSession()} className="bg-nude-900 hover:bg-nude-800" data-testid="ig-sessionid-save">
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmptyState({ onAdd }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center py-20">
      <div className="w-16 h-16 rounded-2xl bg-gold-100 flex items-center justify-center mb-4">
        <Target className="w-8 h-8 text-gold-600" />
      </div>
      <h3 className="font-display font-semibold text-lg text-nude-800 mb-2">
        Analise seus concorrentes
      </h3>
      <p className="text-sm text-nude-500 max-w-md mb-6">
        Adicione perfis de Instagram de concorrentes e gere uma análise completa com insights estratégicos,
        métricas de engajamento e recomendações.
      </p>
      <Button className="bg-gold-600 hover:bg-gold-700 gap-1.5" onClick={onAdd}>
        <Plus className="w-4 h-4" /> Adicionar Concorrente
      </Button>
    </div>
  );
}

function CompetitorCard({ competitor, result, loading, onAnalyze, onRemove, igSessionId, onNeedLogin }) {
  const [expanded, setExpanded] = useState(true);
  const [showInstagramMedia, setShowInstagramMedia] = useState(false);
  const [instagramMedia, setInstagramMedia] = useState([]);
  const [loadingMedia, setLoadingMedia] = useState(false);

  const handleFetchInstagramMedia = async () => {
    if (showInstagramMedia) {
      setShowInstagramMedia(false);
      return;
    }

    setLoadingMedia(true);
    try {
      const supaUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token;

      const resp = await fetch(`${supaUrl}/functions/v1/fetch-instagram-media`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: anonKey || "",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          username: competitor.handle,
          limit: 25,
          ...(igSessionId ? { session_id: igSessionId } : {}),
        }),
      });

      const data = await resp.json();

      if (!resp.ok) {
        throw new Error(data.error || "Erro ao buscar mídia do Instagram");
      }

      if (data.media && data.media.length > 0) {
        setInstagramMedia(data.media);
        setShowInstagramMedia(true);
        toast.success(`${data.media.length} posts encontrados!`);
      } else {
        toast.info("Nenhum post encontrado ou perfil privado");
      }
    } catch (e) {
      const msg = String(e?.message || "falha");
      toast.error("Erro ao buscar mídia: " + msg);
      if (/não conectado|sess[ãa]o/i.test(msg)) onNeedLogin?.();
    } finally {
      setLoadingMedia(false);
    }
  };

  const handleDownloadImage = (url, filename) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    a.click();
    toast.success('Download iniciado!');
  };

  return (
    <Card className="border-nude-200 overflow-hidden" data-testid={`competitor-${competitor.id}`}>
      {/* Header */}
      <div className="px-5 py-4 bg-white border-b border-nude-100 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
          {competitor.handle[0].toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-nude-900 truncate">@{competitor.handle}</div>
          <div className="text-xs text-nude-500">{competitor.name}{competitor.niche ? ` · ${competitor.niche}` : ""}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {result?.overall_score && (
            <Badge className={`text-xs font-bold ${
              result.overall_score >= 70 ? "bg-emerald-100 text-emerald-700" :
              result.overall_score >= 40 ? "bg-gold-100 text-gold-700" :
              "bg-rose-100 text-rose-700"
            }`}>
              {result.overall_score}/100
            </Badge>
          )}
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 h-8 text-xs"
            disabled={loading}
            onClick={onAnalyze}
            data-testid={`analyze-${competitor.id}`}
          >
            {loading ? (
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Analisando…</>
            ) : (
              <><Sparkles className="w-3.5 h-3.5" /> {result ? "Reanalisar" : "Analisar"}</>
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 h-8 text-xs"
            disabled={loadingMedia}
            onClick={handleFetchInstagramMedia}
          >
            {loadingMedia ? (
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Carregando…</>
            ) : showInstagramMedia ? (
              <><Eye className="w-3.5 h-3.5" /> Ocultar Posts</>
            ) : (
              <><Download className="w-3.5 h-3.5" /> Baixar Posts</>
            )}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 w-8 p-0 text-nude-400 hover:text-rose-500"
            onClick={onRemove}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Instagram Media Gallery */}
      {showInstagramMedia && instagramMedia.length > 0 && (
        <div className="bg-nude-50 border-t border-nude-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-nude-800 flex items-center gap-2">
              <Instagram className="w-4 h-4 text-pink-600" />
              Posts do Instagram (@{competitor.handle})
            </h4>
            <Button variant="ghost" size="sm" onClick={() => setShowInstagramMedia(false)}>
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 max-h-96 overflow-auto">
            {instagramMedia.map((media, idx) => (
              <div key={media.id} className="group relative bg-white rounded-lg border border-nude-200 overflow-hidden hover:shadow-md transition-shadow">
                {media.media_type === 'CAROUSEL_ALBUM' && media.children && media.children.length > 0 ? (
                  <div className="relative aspect-square">
                    <img
                      src={media.children[0].media_url || media.children[0].thumbnail_url}
                      alt={`${competitor.handle} post ${idx}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="text-white text-sm font-medium">Carrossel ({media.children.length})</span>
                    </div>
                  </div>
                ) : (
                  <div className="relative aspect-square">
                    <img
                      src={media.media_url || media.thumbnail_url}
                      alt={`${competitor.handle} post ${idx}`}
                      className="w-full h-full object-cover"
                    />
                    {media.media_type === 'VIDEO' && (
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="text-white text-lg">▶</span>
                      </div>
                    )}
                  </div>
                )}
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <div className="flex items-center justify-between">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 bg-white/20 text-white hover:bg-white/30 rounded-full"
                      onClick={() => handleDownloadImage(
                        media.media_url || media.thumbnail_url,
                        `${competitor.handle}-post-${idx}.${media.media_type === 'VIDEO' ? 'mp4' : 'jpg'}`
                      )}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 p-0 bg-white/20 text-white hover:bg-white/30 rounded-full"
                      onClick={() => window.open(media.permalink, '_blank')}
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {instagramMedia.length === 0 && (
            <div className="text-center py-8 text-nude-500 text-sm">
              Nenhum post público encontrado
            </div>
          )}
        </div>
      )}

      {result ? (
        <div className="bg-nude-50">
          {/* Score + Verdict */}
          <div className="px-5 py-4 border-b border-nude-100">
            <div className="flex items-start gap-4">
              <ScoreCircle score={result.overall_score} />
              <div className="flex-1">
                <div className="text-sm font-semibold text-nude-800 mb-1">Veredicto</div>
                <div className="text-sm text-nude-600 leading-relaxed">{result.verdict}</div>
                {result.analyzed_at && (
                  <div className="text-[10px] text-nude-400 mt-2">
                    Analisado em {new Date(result.analyzed_at).toLocaleString("pt-BR")}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick stats */}
          {result.profile && (
            <div className="px-5 py-3 border-b border-nude-100 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatItem icon={<Eye className="w-3.5 h-3.5" />} label="Seguidores" value={formatNumber(result.profile.followers)} />
              <StatItem icon={<BarChart3 className="w-3.5 h-3.5" />} label="Posts" value={formatNumber(result.profile.posts_count)} />
              <StatItem icon={<Heart className="w-3.5 h-3.5" />} label="Curtidas médias" value={formatNumber(result.engagement?.avg_likes)} />
              <StatItem icon={<MessageCircle className="w-3.5 h-3.5" />} label="Comentários" value={formatNumber(result.engagement?.avg_comments)} />
            </div>
          )}

          {/* Expandable sections */}
          <div className="divide-y divide-nude-100">
            <CollapsibleSection title="Estratégia de Conteúdo" defaultOpen>
              <ContentStrategy data={result.content_strategy} />
            </CollapsibleSection>

            <CollapsibleSection title="Melhores Posts">
              <PostsRanking posts={result.top_posts} type="best" />
            </CollapsibleSection>

            <CollapsibleSection title="Piores Posts">
              <PostsRanking posts={result.worst_posts} type="worst" />
            </CollapsibleSection>

            <CollapsibleSection title="Fraquezas e Oportunidades">
              <SWOTAnalysis weaknesses={result.weaknesses} opportunities={result.opportunities} />
            </CollapsibleSection>

            <CollapsibleSection title="Recomendações Estratégicas" defaultOpen>
              <Recommendations items={result.recommendations} />
            </CollapsibleSection>

            {result.engagement && (
              <CollapsibleSection title="Métricas de Engajamento">
                <EngagementMetrics data={result.engagement} />
              </CollapsibleSection>
            )}
          </div>
        </div>
      ) : (
        <div className="px-5 py-8 text-center text-sm text-nude-400">
          Clique em "Analisar" para gerar a inteligência competitiva
        </div>
      )}
    </Card>
  );
}

function ScoreCircle({ score }) {
  const color = score >= 70 ? "text-emerald-600" : score >= 40 ? "text-gold-600" : "text-rose-600";
  const bg = score >= 70 ? "bg-emerald-100" : score >= 40 ? "bg-gold-100" : "bg-rose-100";
  return (
    <div className={`w-16 h-16 rounded-full ${bg} flex flex-col items-center justify-center shrink-0`}>
      <span className={`text-xl font-bold ${color}`}>{score}</span>
      <span className="text-[9px] text-nude-500 -mt-0.5">/100</span>
    </div>
  );
}

function StatItem({ icon, label, value }) {
  return (
    <div className="bg-white rounded-lg border border-nude-200 px-3 py-2">
      <div className="flex items-center gap-1.5 text-nude-500 mb-0.5">
        {icon}
        <span className="text-[10px] uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-sm font-bold text-nude-900">{value}</div>
    </div>
  );
}

function CollapsibleSection({ title, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-5 py-3 flex items-center justify-between hover:bg-nude-100 transition-colors text-left"
      >
        <span className="text-sm font-semibold text-nude-800">{title}</span>
        <span className="text-nude-400">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="px-5 pb-4">{children}</div>}
    </div>
  );
}

function ContentStrategy({ data }) {
  if (!data) return null;
  const formats = data.formats || {};
  const formatEntries = Object.entries(formats).sort((a, b) => b[1] - a[1]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-lg border border-nude-200 p-3">
          <div className="text-[10px] uppercase tracking-wider text-nude-500 mb-1">Posts por semana</div>
          <div className="text-lg font-bold text-nude-900">{data.posts_per_week}</div>
        </div>
        <div className="bg-white rounded-lg border border-nude-200 p-3">
          <div className="text-[10px] uppercase tracking-wider text-nude-500 mb-1">Melhores horários</div>
          <div className="text-sm font-semibold text-nude-900">{(data.best_times || []).join(", ") || "—"}</div>
        </div>
      </div>

      <div>
        <div className="text-xs font-semibold text-nude-600 mb-2">Formatos Utilizados</div>
        <div className="space-y-1.5">
          {formatEntries.map(([fmt, pct]) => (
            <div key={fmt} className="flex items-center gap-2">
              <span className="text-xs text-nude-600 w-20 capitalize">{fmt}</span>
              <div className="flex-1 h-3 bg-nude-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-gold-500 to-gold-600 rounded-full transition-all"
                  style={{ width: `${Math.min(pct, 100)}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-nude-700 w-10 text-right">{pct}%</span>
            </div>
          ))}
        </div>
      </div>

      {data.content_themes?.length > 0 && (
        <div>
          <div className="text-xs font-semibold text-nude-600 mb-2">Temas de Conteúdo</div>
          <div className="flex flex-wrap gap-1.5">
            {data.content_themes.map((t, i) => (
              <Badge key={i} variant="secondary" className="text-[10px]">{t}</Badge>
            ))}
          </div>
        </div>
      )}

      {data.best_days?.length > 0 && (
        <div>
          <div className="text-xs font-semibold text-nude-600 mb-2">Melhores Dias</div>
          <div className="flex flex-wrap gap-1.5">
            {data.best_days.map((d, i) => (
              <Badge key={i} className="bg-gold-100 text-gold-700 text-[10px] capitalize">{d}</Badge>
            ))}
          </div>
        </div>
      )}

      {data.hashtag_strategy && (
        <div className="bg-white rounded-lg border border-nude-200 p-3">
          <div className="text-[10px] uppercase tracking-wider text-nude-500 mb-1">Estratégia de Hashtags</div>
          <div className="text-xs text-nude-700 leading-relaxed">{data.hashtag_strategy}</div>
        </div>
      )}

      {data.caption_style && (
        <div className="bg-white rounded-lg border border-nude-200 p-3">
          <div className="text-[10px] uppercase tracking-wider text-nude-500 mb-1">Estilo das Legendas</div>
          <div className="text-xs text-nude-700 leading-relaxed">{data.caption_style}</div>
        </div>
      )}
    </div>
  );
}

function PostsRanking({ posts, type }) {
  if (!posts?.length) return <div className="text-xs text-nude-400">Nenhum post encontrado</div>;

  const [generatingImage, setGeneratingImage] = useState(null);
  const [generatedImages, setGeneratedImages] = useState({});
  const [openCreative, setOpenCreative] = useState({});
  const [imageFormat, setImageFormat] = useState("instagram");

  const formatOptions = [
    { value: "instagram", label: "Instagram (4:5)", icon: Instagram, desc: "Post/Reels vertical 1080x1350" },
    { value: "instagram_story", label: "Instagram Story (9:16)", icon: Instagram, desc: "Story/Reels 1080x1920" },
    { value: "facebook", label: "Facebook (1.91:1)", icon: Facebook, desc: "Feed post 1200x630" },
    { value: "facebook_story", label: "Facebook Story (9:16)", icon: Facebook, desc: "Story 1080x1920" },
    { value: "linkedin", label: "LinkedIn (1.91:1)", icon: Linkedin, desc: "Feed post 1200x627" },
    { value: "twitter", label: "Twitter/X (16:9)", icon: Twitter, desc: "Tweet image 1600x900" },
    { value: "tiktok", label: "TikTok (9:16)", icon: Youtube, desc: "Video cover 1080x1920" },
    { value: "youtube", label: "YouTube Thumbnail (16:9)", icon: Youtube, desc: "Thumbnail 1280x720" },
  ];

  const getFormatConfig = (fmt) => {
    const configs = {
      instagram: { aspect: "4:5", width: 1024, height: 1280, desc: "Instagram post/Reels vertical" },
      instagram_story: { aspect: "9:16", width: 1024, height: 1820, desc: "Instagram Story/Reels" },
      facebook: { aspect: "1.91:1", width: 1200, height: 630, desc: "Facebook feed post" },
      facebook_story: { aspect: "9:16", width: 1080, height: 1920, desc: "Facebook Story" },
      linkedin: { aspect: "1.91:1", width: 1200, height: 627, desc: "LinkedIn feed post" },
      twitter: { aspect: "16:9", width: 1600, height: 900, desc: "Twitter/X tweet image" },
      tiktok: { aspect: "9:16", width: 1080, height: 1920, desc: "TikTok video cover" },
      youtube: { aspect: "16:9", width: 1280, height: 720, desc: "YouTube thumbnail" },
    };
    return configs[fmt] || configs.instagram;
  };

  const handleCopy = (text, label) => {
    navigator.clipboard.writeText(text).then(() => toast.success(`${label} copiado!`));
  };

  const handleGenerateImage = async (post, index) => {
    const creative = post.creative || {};
    const imageId = `${post.type}-${index}`;

    if (generatedImages[imageId]) {
      // Already generated, just return
      return;
    }

    setGeneratingImage(imageId);
    try {
      const supaUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

      // Build prompt from media_description
      const prompt = creative.media_description || `${post.type} sobre ${post.theme} para ${imageFormat}, escritório de advocacia, profissional`;
      const fmtConfig = getFormatConfig(imageFormat);

      const resp = await fetch(`${supaUrl}/functions/v1/generate-cover-image`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: anonKey || "",
        },
        body: JSON.stringify({
          prompt: `${prompt}. ${fmtConfig.desc}, ${fmtConfig.aspect} aspect ratio, professional legal marketing photography`,
          format: imageFormat,
          network: imageFormat.split("_")[0],
          case_type: "advocacia",
          output_width: fmtConfig.width,
          output_height: fmtConfig.height,
        }),
      });

      if (!resp.ok) {
        const errorText = await resp.text().catch(() => "");
        throw new Error(`HTTP ${resp.status}: ${errorText}`);
      }

      const data = await resp.json();
      // generate-cover-image returns image_data_url or b64_json
      const b64 = data.b64_json || (data.image_data_url ? data.image_data_url.split(',')[1] : null);
      if (b64) {
        setGeneratedImages(prev => ({ ...prev, [imageId]: `data:image/png;base64,${b64}` }));
        toast.success('Imagem gerada com sucesso!');
      } else {
        console.error('Unexpected response format:', data);
        throw new Error(data.error || 'Formato de resposta inesperado');
      }
    } catch (e) {
      console.error('Image generation error:', e);
      toast.error('Erro ao gerar imagem: ' + (e?.message || 'falha'));
      // Fallback: use a placeholder image from picsum
      const fallbackUrl = `https://picsum.photos/seed/${post.type}-${post.theme.replace(/\s+/g, '-')}-${index}/800/1000`;
      setGeneratedImages(prev => ({ ...prev, [imageId]: fallbackUrl }));
      toast.info('Usando imagem de placeholder (serviço de IA indisponível)');
    } finally {
      setGeneratingImage(null);
    }
  };

  const handleDownload = (post, index) => {
    const creative = post.creative || {};
    const content = `POST PARA CLONAR - @${post.handle || 'concorrente'}
${'='.repeat(50)}

TIPO: ${post.type.toUpperCase()}
TEMA: ${post.theme}
ENGAGEMENT: ${post.engagement}
CURTIDAS: ${formatNumber(post.likes)}
COMENTÁRIOS: ${formatNumber(post.comments)}

${'='.repeat(50)}
LEGENDA COMPLETA:
${creative.caption || 'Não disponível'}

${'='.repeat(50)}
HASHTAGS:
${(creative.hashtags || []).join(' ')}

${'='.repeat(50)}
DESCRIÇÃO DO MÍDIA (${creative.media_type || 'image'}):
${creative.media_description || 'Não disponível'}

${creative.hook ? `${'='.repeat(50)}\nHOOK (primeiros 3s):\n${creative.hook}\n` : ''}
${creative.cta ? `${'='.repeat(50)}\nCTA:\n${creative.cta}\n` : ''}
${creative.duration_seconds ? `${'='.repeat(50)}\nDURAÇÃO: ${creative.duration_seconds}s\n` : ''}
${creative.music_trend ? `${'='.repeat(50)}\nMÚSICA/TENDÊNCIA: ${creative.music_trend}\n` : ''}
${creative.issues ? `${'='.repeat(50)}\nPROBLEMAS IDENTIFICADOS:\n${creative.issues.map(i => `• ${i}`).join('\n')}\n` : ''}

${'='.repeat(50)}
POR QUE ${type === 'best' ? 'FUNCIONOU' : 'FALHOU'}:
${type === 'best' ? post.why_it_works : post.why_it_failed}

Gerado em: ${new Date().toLocaleString('pt-BR')}
`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `post-clone-${post.type}-${index + 1}-${post.theme.replace(/\s+/g, '-').toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Post baixado para clonar!');
  };

  return (
    <div className="space-y-3">
      {posts.map((p, i) => {
        const creative = p.creative || {};
        const isVideo = creative.media_type === 'video';
        const isOpen = openCreative[i] || false;
        return (
          <div
            key={i}
            className={`rounded-lg border overflow-hidden ${
              type === "best" ? "bg-emerald-50 border-emerald-200" : "bg-rose-50 border-rose-200"
            }`}
          >
            {/* Header */}
            <div className={`flex items-center gap-3 p-3 ${
              type === "best" ? "bg-emerald-100" : "bg-rose-100"
            }`}>
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                type === "best" ? "bg-emerald-200 text-emerald-800" : "bg-rose-200 text-rose-800"
              }`}>
                {i + 1}
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-[10px] capitalize">{p.type}</Badge>
                <span className="text-xs font-medium text-nude-800">{p.theme}</span>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                  p.engagement === 'alto' ? 'bg-emerald-200 text-emerald-700' :
                  p.engagement === 'médio' ? 'bg-gold-200 text-gold-700' :
                  'bg-rose-200 text-rose-700'
                }`}>{p.engagement}</span>
              </div>
              <div className="flex-1 text-right text-[10px] text-nude-500">
                <span className="flex items-center gap-0.5"><Heart className="w-2.5 h-2.5" /> {formatNumber(p.likes)}</span>
                <span className="flex items-center gap-0.5 ml-2"><MessageCircle className="w-2.5 h-2.5" /> {formatNumber(p.comments)}</span>
              </div>
            </div>

            {/* Creative Content - Collapsible (using button + state like CollapsibleSection) */}
            <div className="p-3 space-y-3">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setOpenCreative(prev => ({ ...prev, [i]: !prev[i] }));
                }}
                className="w-full flex items-center gap-2 text-left px-2 py-2 rounded hover:bg-nude-100 transition-colors focus:outline-none focus:ring-2 focus:ring-gold-500"
                style={{ cursor: 'pointer' }}
              >
                <span style={{ flexShrink: 0 }}>{isVideo ? <Video className="w-3.5 h-3.5" /> : <Image className="w-3.5 h-3.5" />}</span>
                <span className="text-xs font-semibold text-nude-700">Ver criativo completo para clonar</span>
                <span className="ml-auto text-nude-400">{isOpen ? '−' : '+'}</span>
              </button>
              {isOpen && (
                <div className="mt-3 space-y-3 pt-3 border-t border-nude-200 animate-fade-in">

                  {/* Media Description + Generated Image */}
                  {creative.media_description && (
                    <div className="bg-white border border-nude-200 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          {isVideo ? <Video className="w-3.5 h-3.5 text-purple-600" /> : <Image className="w-3.5 h-3.5 text-blue-600" />}
                          <span className="text-[10px] uppercase tracking-wider text-nude-500">Descrição do Mídia</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {/* Format Selector */}
                          <Select value={imageFormat} onValueChange={setImageFormat}>
                            <SelectTrigger className="h-6 w-36 text-[10px]">
                              <SelectValue placeholder="Formato" />
                            </SelectTrigger>
                            <SelectContent>
                              {formatOptions.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  <div className="flex items-center gap-2">
                                    <opt.icon className="w-3.5 h-3.5" />
                                    <span>{opt.label}</span>
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-6 text-[10px] gap-1"
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleGenerateImage(p, i); }}
                            disabled={generatingImage === `${p.type}-${i}`}
                          >
                            {generatingImage === `${p.type}-${i}` ? (
                              <>
                                <Loader2 className="w-3 h-3 animate-spin" />
                                Gerando...
                              </>
                            ) : generatedImages[`${p.type}-${i}`] ? (
                              <>
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                Gerada
                              </>
                            ) : (
                              <>
                                <Image className="w-3 h-3" />
                                Gerar Imagem
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      {/* Generated Image Display - with fallback placeholder */}
                      <div className="mb-3 relative">
                        {generatedImages[`${p.type}-${i}`] ? (
                          <>
                            <img
                              src={generatedImages[`${p.type}-${i}`]}
                              alt={`${p.type} ${p.theme}`}
                              className="w-full max-h-64 object-cover rounded-lg border border-nude-200 cursor-zoom-in"
                              onClick={(e) => {
                                window.open(e.currentTarget.src, '_blank');
                              }}
                            />
                            <div className="absolute top-2 right-2 flex gap-1">
                              <Button variant="ghost" size="sm" className="h-6 w-6 p-0 bg-white/90 rounded-full"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const a = document.createElement('a');
                                  a.href = generatedImages[`${p.type}-${i}`];
                                  a.download = `creative-${p.type}-${i}-${p.theme.replace(/\s+/g, '-')}.png`;
                                  a.click();
                                }}
                                title="Baixar imagem"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-6 w-6 p-0 bg-white/90 rounded-full"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  window.open(generatedImages[`${p.type}-${i}`], '_blank');
                                }}
                                title="Abrir em nova aba"
                              >
                                <Maximize2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </>
                        ) : (
                          // Placeholder before generation
                          <div className="w-full aspect-[4/5] bg-gradient-to-br from-nude-100 to-nude-200 rounded-lg border border-nude-200 flex flex-col items-center justify-center p-4">
                            <Image className="w-12 h-12 text-nude-300 mb-2" />
                            <p className="text-xs text-nude-500 text-center mb-2">Imagem não gerada ainda</p>
                            <p className="text-[10px] text-nude-400 text-center">Clique em "Gerar Imagem" para criar visualização</p>
                          </div>
                        )}
                      </div>

                      <p className="text-xs text-nude-700 leading-relaxed whitespace-pre-wrap">{creative.media_description}</p>
                      <div className="flex gap-1.5 mt-2">
                        <Button variant="ghost" size="sm" className="h-6 text-[10px] gap-1" onClick={() => handleCopy(creative.media_description, 'Descrição')}>
                          <Copy className="w-3 h-3" /> Copiar
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Caption */}
                  {creative.caption && (
                    <div className="bg-white border border-nude-200 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-indigo-600" />
                          <span className="text-[10px] uppercase tracking-wider text-nude-500">Legenda Completa</span>
                        </div>
                      </div>
                      <p className="text-xs text-nude-700 leading-relaxed whitespace-pre-wrap bg-nude-50 rounded p-2 mb-2">{creative.caption}</p>
                      <div className="flex gap-1.5">
                        <Button variant="ghost" size="sm" className="h-6 text-[10px] gap-1" onClick={() => handleCopy(creative.caption, 'Legenda')}>
                          <Copy className="w-3 h-3" /> Copiar legenda
                        </Button>
                        <Button variant="ghost" size="sm" className="h-6 text-[10px] gap-1" onClick={() => handleDownload({...p, handle: ''}, i)}>
                          <Download className="w-3 h-3" /> Baixar completo
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Hashtags */}
                  {creative.hashtags?.length && (
                    <div className="bg-white border border-nude-200 rounded-lg p-3">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase tracking-wider text-nude-500">Hashtags ({creative.hashtags.length})</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1 mb-2">
                        {creative.hashtags.map((h, idx) => (
                          <span key={idx} className="text-xs bg-gold-50 text-gold-700 px-2 py-0.5 rounded" onClick={() => handleCopy(h, 'Hashtag')}>{h}</span>
                        ))}
                      </div>
                      <Button variant="ghost" size="sm" className="h-6 text-[10px] gap-1" onClick={() => handleCopy(creative.hashtags.join(' '), 'Hashtags')}>
                        <Copy className="w-3 h-3" /> Copiar todas
                      </Button>
                    </div>
                  )}

                  {/* Hook & CTA */}
                  {(creative.hook || creative.cta) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {creative.hook && (
                        <div className="bg-white border border-nude-200 rounded-lg p-3">
                          <div className="flex items-center gap-1.5 mb-1">
                            <Zap className="w-3.5 h-3.5 text-orange-600" />
                            <span className="text-[10px] uppercase tracking-wider text-nude-500">Hook (3s iniciais)</span>
                          </div>
                          <p className="text-xs text-nude-700 leading-relaxed bg-orange-50 rounded p-2 mb-1">{creative.hook}</p>
                          <Button variant="ghost" size="sm" className="h-6 text-[10px] gap-1" onClick={() => handleCopy(creative.hook, 'Hook')}>
                            <Copy className="w-3 h-3" /> Copiar
                          </Button>
                        </div>
                      )}
                      {creative.cta && (
                        <div className="bg-white border border-nude-200 rounded-lg p-3">
                          <div className="flex items-center gap-1.5 mb-1">
                            <Target className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-[10px] uppercase tracking-wider text-nude-500">CTA</span>
                          </div>
                          <p className="text-xs text-nude-700 leading-relaxed bg-emerald-50 rounded p-2 mb-1">{creative.cta}</p>
                          <Button variant="ghost" size="sm" className="h-6 text-[10px] gap-1" onClick={() => handleCopy(creative.cta, 'CTA')}>
                            <Copy className="w-3 h-3" /> Copiar
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Extra info */}
                  {(creative.duration_seconds || creative.music_trend || creative.issues) && (
                    <div className="bg-white border border-nude-200 rounded-lg p-3 space-y-2">
                      {creative.duration_seconds && (
                        <div className="flex items-center gap-2 text-xs text-nude-600">
                          <span className="text-[10px] uppercase tracking-wider text-nude-500">Duração:</span>
                          <span className="font-medium">{creative.duration_seconds}s</span>
                        </div>
                      )}
                      {creative.music_trend && (
                        <div className="flex items-center gap-2 text-xs text-nude-600">
                          <span className="text-[10px] uppercase tracking-wider text-nude-500">Música/Tendência:</span>
                          <span className="font-medium">{creative.music_trend}</span>
                          <Button variant="ghost" size="sm" className="h-5 text-[10px] gap-1 ml-auto" onClick={() => handleCopy(creative.music_trend, 'Música')}>
                            <Copy className="w-2.5 h-2.5" />
                          </Button>
                        </div>
                      )}
                      {creative.issues?.length && (
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-rose-500 mb-1">Problemas Identificados:</div>
                          <ul className="text-xs text-nude-700 space-y-0.5">
                            {creative.issues.map((issue, idx) => (
                              <li key={idx} className="flex items-start gap-1.5 bg-rose-50 rounded p-1.5">
                                <span className="text-rose-400 mt-0.5">•</span> {issue}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Why it worked/failed */}
                  <div className="bg-white border border-nude-200 rounded-lg p-3">
                    <div className="flex items-center gap-1.5 mb-1">
                      {type === 'best' ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />}
                      <span className="text-[10px] uppercase tracking-wider text-nude-500">
                        Por que {type === 'best' ? 'funcionou' : 'falhou'}
                      </span>
                    </div>
                    <p className="text-xs text-nude-700 leading-relaxed italic">
                      {type === 'best' ? p.why_it_works : p.why_it_failed}
                    </p>
                  </div>

                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SWOTAnalysis({ weaknesses, opportunities }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
          <span className="text-xs font-semibold text-rose-700">Fraquezas</span>
        </div>
        <div className="space-y-1.5">
          {(weaknesses || []).map((w, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-nude-700 bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1.5">
              <span className="text-rose-400 mt-0.5">•</span> {w}
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          <Zap className="w-3.5 h-3.5 text-emerald-500" />
          <span className="text-xs font-semibold text-emerald-700">Oportunidades</span>
        </div>
        <div className="space-y-1.5">
          {(opportunities || []).map((o, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-nude-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
              <span className="text-emerald-400 mt-0.5">•</span> {o}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Recommendations({ items }) {
  if (!items?.length) return null;
  return (
    <div className="space-y-2">
      {items.map((r, i) => (
        <div key={i} className="flex items-start gap-3 bg-white border border-nude-200 rounded-lg px-3 py-2.5">
          <div className="w-6 h-6 rounded-full bg-gold-100 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-gold-600" />
          </div>
          <div className="text-xs text-nude-700 leading-relaxed">{r}</div>
        </div>
      ))}
    </div>
  );
}

function EngagementMetrics({ data }) {
  if (!data) return null;
  const metrics = [
    { label: "Curtidas médias", value: formatNumber(data.avg_likes), icon: <Heart className="w-3.5 h-3.5" /> },
    { label: "Comentários", value: formatNumber(data.avg_comments), icon: <MessageCircle className="w-3.5 h-3.5" /> },
    { label: "Compartilhamentos", value: formatNumber(data.avg_shares), icon: <Share2 className="w-3.5 h-3.5" /> },
    { label: "Salvamentos", value: formatNumber(data.avg_saves), icon: <Eye className="w-3.5 h-3.5" /> },
    { label: "Taxa de engajamento", value: data.engagement_rate, icon: <TrendingUp className="w-3.5 h-3.5" /> },
    { label: "Alcance médio", value: formatNumber(data.reach_avg), icon: <Target className="w-3.5 h-3.5" /> },
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
      {metrics.map((m, i) => (
        <div key={i} className="bg-white border border-nude-200 rounded-lg px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-nude-500 mb-0.5">
            {m.icon}
            <span className="text-[10px] uppercase tracking-wider">{m.label}</span>
          </div>
          <div className="text-sm font-bold text-nude-900">{m.value}</div>
        </div>
      ))}
    </div>
  );
}

// ============================================
// COMPARISON CHARTS COMPONENT
// ============================================

const CHART_COLORS = [
  "#2563eb", // blue
  "#7c3aed", // purple
  "#059669", // emerald
  "#ea580c", // orange
  "#db2777", // pink
  "#0891b2", // cyan
];

const formatChartNumber = (n) => {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return (n / 1000).toFixed(1) + "K";
  return String(n);
};

const parseEngagementRate = (str) => {
  if (!str) return 0;
  const num = parseFloat(str.replace("%", "").replace(",", "."));
  return isNaN(num) ? 0 : num;
};

function ComparisonCharts({ competitors, analysis }) {
  // Filter competitors that have analysis
  const analyzedCompetitors = competitors.filter(c => analysis[c.id] && analysis[c.id].profile);

  if (analyzedCompetitors.length < 2) return null;

  // Prepare data for charts
  const profileData = analyzedCompetitors.map((comp, idx) => {
    const a = analysis[comp.id];
    return {
      name: `@${comp.handle}`,
      handle: comp.handle,
      color: CHART_COLORS[idx % CHART_COLORS.length],
      followers: a.profile?.followers || 0,
      following: a.profile?.following || 0,
      posts_count: a.profile?.posts_count || 0,
      avg_likes: a.engagement?.avg_likes || 0,
      avg_comments: a.engagement?.avg_comments || 0,
      avg_shares: a.engagement?.avg_shares || 0,
      avg_saves: a.engagement?.avg_saves || 0,
      engagement_rate: parseEngagementRate(a.engagement?.engagement_rate),
      reach_avg: a.engagement?.reach_avg || 0,
      overall_score: a.overall_score || 0,
    };
  });

  // Chart 1: Followers Comparison (Bar Chart)
  const followersChartData = profileData.map(d => ({
    name: `@${d.handle}`,
    followers: d.followers,
    fullName: d.name,
    color: d.color,
  }));

  // Chart 2: Engagement Rate Comparison (Bar Chart)
  const engagementChartData = profileData.map(d => ({
    name: `@${d.handle}`,
    taxa: d.engagement_rate,
    fullName: d.name,
    color: d.color,
  }));

  // Chart 3: Overall Score (Radial Bar Chart)
  const scoreChartData = profileData.map(d => ({
    name: `@${d.handle}`,
    score: d.overall_score,
    color: d.color,
  }));

  // Chart 4: Content Performance (Grouped Bar - Likes, Comments, Shares)
  const performanceChartData = profileData.map(d => ({
    name: `@${d.handle}`,
    Curtidas: d.avg_likes,
    Comentários: d.avg_comments,
    Compartilhamentos: d.avg_shares,
    Salvamentos: d.avg_saves,
    color: d.color,
  }));

  // Chart 5: Posts vs Followers (Scatter-like via Bar)
  const activityChartData = profileData.map(d => ({
    name: `@${d.handle}`,
    Posts: d.posts_count,
    Seguidores: d.followers,
    color: d.color,
  }));

  // Chart 6: Engagement Breakdown (Pie Chart for top competitor)
  const topCompetitor = profileData.reduce((max, d) => d.engagement_rate > max.engagement_rate ? d : max, profileData[0]);
  const engagementBreakdown = [
    { name: "Curtidas", value: topCompetitor.avg_likes, color: "#2563eb" },
    { name: "Comentários", value: topCompetitor.avg_comments, color: "#7c3aed" },
    { name: "Compartilhamentos", value: topCompetitor.avg_shares, color: "#059669" },
    { name: "Salvamentos", value: topCompetitor.avg_saves, color: "#ea580c" },
  ].filter(d => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="px-5 py-4 bg-white border-b border-nude-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gold-100 flex items-center justify-center">
            <BarChart3 className="w-5 h-5 text-gold-600" />
          </div>
          <div>
            <h3 className="font-semibold text-nude-900">Comparativo entre Concorrentes</h3>
            <p className="text-xs text-nude-500">{analyzedCompetitors.length} perfis analisados</p>
          </div>
        </div>
        <Badge variant="secondary" className="text-xs">
          {analyzedCompetitors.length} concorrentes
        </Badge>
      </div>

      {/* Chart Grid */}
      <div className="px-5 pb-5 space-y-6">

        {/* Row 1: Followers & Engagement Rate */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Followers Bar Chart */}
          <Card className="border-nude-200">
            <div className="p-4 border-b border-nude-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-nude-600" />
                  <h4 className="font-semibold text-nude-800">Seguidores</h4>
                </div>
                <span className="text-xs text-nude-400">Total de seguidores</span>
              </div>
            </div>
            <div className="p-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={followersChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis type="number" tickFormatter={formatChartNumber} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} axisLine={false} tickLine={false} width={80} />
                  <Tooltip
                    formatter={(value) => [formatChartNumber(value), "Seguidores"]}
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                    labelFormatter={(name) => name}
                  />
                  <Legend />
                  <Bar dataKey="followers" name="Seguidores" radius={[0, 4, 4, 0]}>
                    {followersChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Engagement Rate Bar Chart */}
          <Card className="border-nude-200">
            <div className="p-4 border-b border-nude-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUpIcon className="w-4 h-4 text-nude-600" />
                  <h4 className="font-semibold text-nude-800">Taxa de Engajamento</h4>
                </div>
                <span className="text-xs text-nude-400">% de engajamento médio</span>
              </div>
            </div>
            <div className="p-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={engagementChartData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis type="number" tickFormatter={(v) => v + "%"} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} axisLine={false} tickLine={false} width={80} />
                  <Tooltip
                    formatter={(value) => [value.toFixed(2) + "%", "Taxa de Engajamento"]}
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                    labelFormatter={(name) => name}
                  />
                  <Legend />
                  <Bar dataKey="taxa" name="Taxa (%)" radius={[0, 4, 4, 0]}>
                    {engagementChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Row 2: Overall Score (Radial) & Performance Grouped Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Overall Score Radial Bars */}
          <Card className="border-nude-200">
            <div className="p-4 border-b border-nude-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-nude-600" />
                  <h4 className="font-semibold text-nude-800">Score Geral</h4>
                </div>
                <span className="text-xs text-nude-400">Pontuação 0-100</span>
              </div>
            </div>
            <div className="p-4">
              <ResponsiveContainer width="100%" height={280}>
                <RadialBarChart cx="50%" cy="50%" innerRadius={50} outerRadius={80} data={scoreChartData}>
                  {scoreChartData.map((entry, index) => (
                    <RadialBar
                      key={entry.name}
                      dataKey="score"
                      name={entry.name}
                      minAngle={15}
                      background={{ fill: "#f1f5f9" }}
                      stroke={entry.color}
                      strokeWidth={10}
                    >
                      <LabelList
                        dataKey="score"
                        position="inside"
                        formatter={(value) => value + "/100"}
                        fontSize={12}
                        fontWeight={600}
                        fill="#0f172a"
                      />
                    </RadialBar>
                  ))}
                  <Legend
                    layout="vertical"
                    align="right"
                    verticalAlign="bottom"
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ paddingTop: 20 }}
                  />
                </RadialBarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Performance Grouped Bar Chart */}
          <Card className="border-nude-200">
            <div className="p-4 border-b border-nude-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-nude-600" />
                  <h4 className="font-semibold text-nude-800">Performance por Métrica</h4>
                </div>
                <span className="text-xs text-nude-400">Médias por post</span>
              </div>
            </div>
            <div className="p-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={performanceChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={formatChartNumber} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value) => [formatChartNumber(value), "Média"]}
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  />
                  <Legend layout="horizontal" align="center" verticalAlign="bottom" iconType="circle" iconSize={8} />
                  {["Curtidas", "Comentários", "Compartilhamentos", "Salvamentos"].map((key, index) => (
                    <Bar
                      key={key}
                      dataKey={key}
                      name={key}
                      stackId="a"
                      radius={[4, 4, 0, 0]}
                    >
                      {performanceChartData.map((entry, i) => (
                        <Cell key={`${key}-${i}`} fill={entry.color} opacity={index === 0 ? 1 : 0.6 + index * 0.1} />
                      ))}
                    </Bar>
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>

        {/* Row 3: Activity vs Reach & Top Performer Engagement Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Posts vs Followers */}
          <Card className="border-nude-200">
            <div className="p-4 border-b border-nude-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-nude-600" />
                  <h4 className="font-semibold text-nude-800">Atividade vs Alcance</h4>
                </div>
                <span className="text-xs text-nude-400">Posts vs Seguidores</span>
              </div>
            </div>
            <div className="p-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activityChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={formatChartNumber} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value, name) => [formatChartNumber(value), name]}
                    contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  />
                  <Legend layout="horizontal" align="center" verticalAlign="bottom" iconType="circle" iconSize={8} />
                  <Bar dataKey="Posts" name="Posts" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Seguidores" name="Seguidores" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Top Performer Engagement Breakdown - Pie Chart */}
          <Card className="border-nude-200">
            <div className="p-4 border-b border-nude-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Heart className="w-4 h-4 text-nude-600" />
                  <h4 className="font-semibold text-nude-800">Engajamento do Líder</h4>
                </div>
                <span className="text-xs text-nude-400">@{topCompetitor.handle}</span>
              </div>
            </div>
            <div className="p-4 h-64">
              {engagementBreakdown.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={engagementBreakdown}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      fill="#8884d8"
                      paddingAngle={2}
                      dataKey="value"
                      nameKey="name"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={false}
                    >
                      {engagementBreakdown.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => [formatChartNumber(value), "Interações"]}
                      contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                    />
                    <Legend layout="vertical" align="right" verticalAlign="middle" iconType="circle" iconSize={8} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-nude-400 text-sm">
                  Sem dados de engajamento
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Summary Table */}
        <Card className="border-nude-200">
          <div className="p-4 border-b border-nude-100">
            <h4 className="font-semibold text-nude-800 flex items-center gap-2">
              <Table className="w-4 h-4 text-nude-600" />
              Resumo Comparativo
            </h4>
          </div>
          <div className="p-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-nude-200">
                  <th className="text-left pb-2 font-semibold text-nude-600">Perfil</th>
                  <th className="text-right pb-2 font-semibold text-nude-600">Seguidores</th>
                  <th className="text-right pb-2 font-semibold text-nude-600">Posts</th>
                  <th className="text-right pb-2 font-semibold text-nude-600">Curtidas/Post</th>
                  <th className="text-right pb-2 font-semibold text-nude-600">Comentários/Post</th>
                  <th className="text-right pb-2 font-semibold text-nude-600">Engajamento</th>
                  <th className="text-right pb-2 font-semibold text-nude-600">Score</th>
                </tr>
              </thead>
              <tbody>
                {profileData.map((d, idx) => (
                  <tr key={d.handle} className="border-b border-nude-100 last:border-0 hover:bg-nude-50">
                    <td className="py-2 font-medium text-nude-900 flex items-center gap-2">
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold"
                        style={{ backgroundColor: d.color }}
                      >
                        {d.handle[0].toUpperCase()}
                      </span>
                      @{d.handle}
                    </td>
                    <td className="py-2 text-right text-nude-700">{formatChartNumber(d.followers)}</td>
                    <td className="py-2 text-right text-nude-700">{formatChartNumber(d.posts_count)}</td>
                    <td className="py-2 text-right text-nude-700">{formatChartNumber(d.avg_likes)}</td>
                    <td className="py-2 text-right text-nude-700">{formatChartNumber(d.avg_comments)}</td>
                    <td className="py-2 text-right font-semibold" style={{ color: d.engagement_rate >= 3 ? "#059669" : d.engagement_rate >= 1.5 ? "#d97706" : "#dc2626" }}>
                      {d.engagement_rate.toFixed(2)}%
                    </td>
                    <td className="py-2 text-right font-bold" style={{
                      color: d.overall_score >= 70 ? "#059669" : d.overall_score >= 40 ? "#d97706" : "#dc2626"
                    }}>
                      {d.overall_score}/100
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

      </div>
    </div>
  );
}
