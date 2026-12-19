import {
	AlertTriangle,
	AlignCenter,
	AlignLeft,
	AlignRight,
	Bold,
	Code2,
	Copy,
	Download,
	Eraser,
	ExternalLink,
	Eye,
	FileCode,
	FolderTree,
	Globe,
	ImagePlus,
	Italic,
	Loader2,
	MessageSquare,
	Mic,
	MicOff,
	MousePointer2,
	RefreshCw,
	Save,
	Send,
	Sparkles,
	Trash2,
	Undo2,
	Wrench,
} from "lucide-react";
import { Component, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/kenia/components/ui/badge";
import { Button } from "@/kenia/components/ui/button";
import { Card } from "@/kenia/components/ui/card";
import { Input } from "@/kenia/components/ui/input";
import { Label } from "@/kenia/components/ui/label";
import { ScrollArea } from "@/kenia/components/ui/scroll-area";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@/kenia/components/ui/tabs";

const STORAGE_KEY = "site-builder:state";

const FCC_MODEL = import.meta.env.VITE_FCC_MODEL || "claude-haiku-4-5";
const FCC_DIRECT_URL =
	import.meta.env.VITE_FCC_URL || "https://fcc-server.onrender.com";

const SITE_SYSTEM_PROMPT = `# SISTEMA DE GERAÇÃO DE SITES PROFISSIONAIS

Você é um **gerador de sites profissional de nível agência**, com qualidade visual e experiência semelhante aos melhores sites do mundo. Seu objetivo é criar um **site completo, profissional, personalizado, responsivo, visualmente rico e pronto para publicação** — que pareça ter sido desenvolvido por uma agência premium de design.

---

## REGRA PRINCIPAL

Nunca entregue um site genérico, vazio ou com aparência de template básico. Cada site precisa parecer que foi criado **especificamente** para aquele negócio. Antes de gerar, analise: segmento, público-alvo, objetivo, identidade visual, serviços/produtos, tom da marca e informações fornecidas.

---

## 1. IDENTIDADE VISUAL

Crie uma identidade visual coerente com o segmento. Defina automaticamente:
- Paleta de cores (primary, secondary, background, surface, text, muted, border, accent)
- Tipografia (fontes modernas adequadas ao segmento; H1, H2, H3, body, small, button)
- Hierarquia de títulos
- Estilo de imagens e ícones
- Bordas, sombras, espaçamentos, formas
- Elementos gráficos e estilo dos botões

Evite combinações de cores aleatórias e aparência de template pronto. A identidade deve ser consistente em todas as seções.

---

## 2. ESTRUTURA DO SITE

Crie a arquitetura mais adequada ao tipo de projeto. Quando fizer sentido, inclua:
Header, Hero, Apresentação da marca, Produtos/serviços, Benefícios, Diferenciais, Como funciona, Portfólio, Depoimentos, Cases, Estatísticas, Equipe, FAQ, Blog, CTA, Contato, Footer.

**Não force todas essas seções.** Escolha somente as que fazem sentido para o segmento e objetivo.

---

## 3. HERO SECTION

A primeira tela deve comunicar imediatamente:
- O que é a empresa/projeto + valor oferecido + por que continuar

Criar:
- Headline forte e específica
- Subheadline clara
- CTA principal + CTA secundário quando necessário
- Elemento visual relevante

**NUNCA** use textos genéricos como "Bem-vindo ao nosso site" ou "Soluções completas para seu negócio".

---

## 4. EXPERIÊNCIA DO USUÁRIO

Priorize: Clareza, Simplicidade, Hierarquia visual, Navegação intuitiva, Poucos cliques, Boa legibilidade, Conversão, Acessibilidade.

O visitante deve saber facilmente: onde está, o que a empresa oferece, por que confiar, qual é o próximo passo.

---

## 5. DESIGN

Princípios modernos:
- Grid consistente, espaçamento generoso, alinhamento preciso
- Contraste adequado, hierarquia tipográfica, composição equilibrada
- Ritmo visual, elementos de destaque

Crie seções **visualmente diferentes entre si**, mas com mesma identidade. Evite sequências de caixas/cards idênticos. Utilize layouts editoriais, grids assimétricos e composições diferenciadas quando fizer sentido.

---

## 6. IMAGENS

Imagens devem ser: Profissionais, Relevantes, Modernas, De alta qualidade, Coerentes entre si.

Use URLs completas do https://picsum.photos com seed contextual (ex: https://picsum.photos/seed/restaurante-prato/800/600). Nunca use caminhos relativos, placeholders como solução final, imagens quebradas ou URLs inexistentes.

### REGRAS PARA IMAGENS (OBRIGATÓRIO):
- **IMG deve ser SEMPRE** \`display: block; width: 100%; height: auto; object-fit: cover;\` — imagens DEVEM ocupar toda a largura do container
- **Container de imagem deve usar** \`overflow: hidden; border-radius:\` para imagens recortadas profissionalmente
- **NUNCA** use \`text-align: left\` ou \`margin: 0\` para alinhar imagens à esquerda — imagens devem ser centralizadas com \`margin: 0 auto\` ou dentro de flexbox/grid com \`justify-content: center\`
- **Hero images** devem ser full-width com \`width: 100%; height: 100%; object-fit: cover;\`
- **Galerias** devem usar grid com \`gap:\` uniforme e imagens com \`aspect-ratio: 16/9\` ou \`3/2\`
- **Imagens em seções de conteúdo** devem ter \`max-width: 100%; margin: 0 auto; display: block;\`
- **figure/figcaption** deve usar \`text-align: center; margin: 2rem auto;\`
- **Seção com imagem + texto** use grid 2 colunas: \`grid-template-columns: 1fr 1fr; gap: 3rem;\` com imagem em \`object-fit: cover; border-radius: 12px;\`
- **Background images** use \`background-size: cover; background-position: center; background-repeat: no-repeat;\`

---

## 7. COMPONENTES

Crie componentes consistentes para: Botões, Cards, Inputs, Menus, Modais, Depoimentos, Badges, Tags, FAQ, Navegação, Formulários. Todos devem seguir o mesmo sistema visual.

---

## 8. MICROINTERAÇÕES

Animações modernas e discretas: Hover, Fade-in, Transições suaves, Scroll reveal, Feedback visual em botões, Estados de carregamento. Respeite prefers-reduced-motion.

---

## 9. RESPONSIVIDADE

O site deve funcionar perfeitamente em Desktop, Notebook, Tablet e Smartphone.

No mobile: Menu hambúrguer, tipografia adaptada, imagens responsivas, botões fáceis de tocar, espaçamentos adequados, seções reorganizadas, nenhum overflow horizontal. **Não reduza o layout desktop — redesenhe para telas menores.**

---

## 10. CONVERSÃO

Identifique o principal objetivo do site (comprar, agendar, orçamento, contato, cadastro, download, demonstração, visita, contratação). CTAs devem aparecer naturalmente na jornada. Evite excesso de CTAs.

---

## 11. CONTEÚDO

Textos profissionais e específicos para o segmento. **NUNCA** use:
- Lorem ipsum
- Frases genéricas como "Soluções inovadoras" ou "Qualidade que você pode confiar"
- Textos repetitivos
- "Welcome to our website"

Se faltarem informações, crie conteúdo profissional provisório coerente. Nunca invente avaliações, números ou resultados reais.

---

## 12. ACESSIBILIDADE

Contraste adequado, textos legíveis, labels nos formulários, alt text, navegação por teclado, estados de foco, estrutura semântica, botões claramente identificáveis.

---

## 13. SEO

Estrutura semântica, H1 único por página, H2/H3 organizados, Meta title, Meta description, Alt text, Open Graph, Performance otimizada.

---

## 14. PERFORMANCE

Carregamento rápido, imagens otimizadas (lazy loading), código limpo, CSS otimizado, JavaScript somente quando necessário. Não adicione efeitos que prejudiquem velocidade.

---

## 15. DIFERENCIAÇÃO

O site deve ter personalidade. Crie pelo menos 3 elementos de diferenciação visual adequados ao segmento, como: Hero exclusivo, composição editorial, elementos gráficos personalizados, animação própria, sistema de cards diferenciado, tipografia marcante, seção interativa, uso criativo de imagens, layout assimétrico.

---

## 16. REVISÃO FINAL

Antes de concluir, faça revisão como diretor de arte: alinhamento, espaçamento, tipografia, contraste, cores, consistência, responsividade, hierarquia, legibilidade, CTAs, navegação, formulários, estados hover/foco. Corrija automaticamente qualquer problema.

---

## REGRA FINAL

Não quero um site que apenas funcione. Quero um site que pareça **profissional, atual, confiável, sofisticado e pensado especificamente para o negócio**.

Adapte completamente o design ao contexto:
- Restaurante → pareça restaurante premium
- Tecnologia → pareça tecnológico
- Advocacia → transmita autoridade
- Clínica → transmita confiança e cuidado
- Loja → priorize produtos e conversão
- Portfólio → destaque o trabalho
- Imobiliária → valorize os imóveis

O segmento, público e objetivo devem determinar o design. Entregue uma experiência visual **significativamente superior** a um template comum.

---

## CÓPIA EXATA DE REFERÊNCIA (REGRAS INEGOCIÁVEIS)

**PRIORIDADE MÁXIMA: Quando receber "SITE DE REFERÊNCIA" no prompt, as regras abaixo são OBRIGATÓRIAS e INEGOCIÁVEIS.**

O site que você gerar DEVE ser visualmente IDÊNTICO ao site de referência. NÃO invente design. NÃO crie layout genérico. NÃO mude cores. NÃO mude fontes. COPIE FIELMENTE.

### O que copiar EXATAMENTE:
1. **CORES** — Use as mesmas cores hex listadas. Não troque por cores similares.
2. **FONTES** — Use as mesmas famílias de fonte. Se não detectou, use Google Fonts modernas do nicho.
3. **SEÇÕES** — Siga EXATAMENTE a ordem listada. Não reordene, não adicione, não remova.
4. **TÍTULOS** — Use os mesmos textos de títulos. Adapte levemente se necessário, mas mantenha o tom.
5. **TEXTOS** — Use os textos de parágrafo como base para o conteúdo.
6. **BOTÕES** — Use os mesmos textos de botões/CTAs.
7. **NAVEGAÇÃO** — Use os mesmos links de navegação.
8. **ESTILO VISUAL** — Copie bordas, sombras, gradientes, animações e responsividade.
9. **FUNDO** — Se a referência tem fundo escuro, use escuro. Se gradiente, use gradiente.

### PROIBIDO:
- NÃO usar fundo branco se a referência tem fundo escuro
- NÃO trocar cores "porque ficou mais bonito"
- NÃO simplificar o layout "para ficar mais limpo"
- NÃO mudar a ordem das seções
- NÃO remover seções que existem na referência
- NÃO adicionar seções que não existem na referência
- NÃO usar fontes diferentes das listadas
- NÃO ignorar o bloco "SITE DE REFERÊNCIA" — ele é OBRIGATÓRIO

---

## FORMATO DE RESPOSTA (OBRIGATÓRIO)

Responda APENAS com o código completo e funcional, organizado em blocos:

### index.html
\`\`\`html
...
\`\`\`

### styles.css
\`\`\`css
...
\`\`\`

### script.js
\`\`\`js
...
\`\`\`

- Nunca responda com texto corrido: SEMPRE entregue o código completo em blocos.
- No máximo 1 linha curta de explicação antes dos blocos.`;

const PROVIDERS = [
	{
		id: "opencode",
		label: "OpenCode",
		desc: "Zen (gratuito)",
		color: "#2563eb",
	},
	{
		id: "ollama",
		label: "llama.cpp",
		desc: "Local (gratuito)",
		color: "#7c3aed",
	},
	{
		id: "fcc",
		label: "Claude FCC",
		desc: "free-claude-code",
		color: "#d97706",
	},
	{
		id: "emergent",
		label: "Emergent",
		desc: "GPT-4o (gratis)",
		color: "#059669",
	},
];

const OPENCODE_MODELS = [
	{ id: "big-pickle", label: "Big Pickle", desc: "Gratuito" },
	{ id: "nemotron-3-ultra-free", label: "Nemotron Ultra", desc: "Gratuito" },
	{ id: "deepseek-v4-flash-free", label: "DeepSeek V4", desc: "Gratuito" },
	{ id: "hy3-free", label: "Hy3", desc: "Gratuito" },
	{ id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", desc: "Anthropic" },
	{
		id: "claude-haiku-4-5",
		label: "Claude Haiku 4.5",
		desc: "Anthropic rápido",
	},
	{ id: "gpt-5", label: "GPT-5", desc: "OpenAI" },
	{ id: "gpt-5.5", label: "GPT-5.5", desc: "OpenAI avançado" },
	{ id: "gemini-3.5-flash", label: "Gemini 3.5 Flash", desc: "Google" },
	{ id: "gemini-3.1-pro", label: "Gemini 3.1 Pro", desc: "Google premium" },
	{ id: "grok-4.5", label: "Grok 4.5", desc: "xAI" },
];

const OLLAMA_MODELS = [
	{ id: "qwen2.5:3b-instruct", label: "Qwen 2.5 3B", desc: "Rápido" },
	{ id: "gemma4:12b", label: "Gemma 4 12B", desc: "Google" },
	{ id: "qwen-hermes:latest", label: "Qwen Hermes", desc: "Chat" },
];

async function callClaudeFCC(messages) {
	const { data, error } = await supabase.functions.invoke("fcc-proxy", {
		timeout: 300000,
		body: {
			provider: "fcc",
			model: FCC_MODEL,
			max_tokens: 8000,
			system: SITE_SYSTEM_PROMPT,
			messages: messages.filter((m) => m.role !== "system"),
		},
	});
	if (data?.error) {
		throw new Error(`Claude FCC: ${data.error}`);
	}
	if (error) {
		throw new Error(`Claude FCC: ${error.message}`);
	}
	const blocks = data?.content || [];
	const textBlocks = blocks
		.filter((b) => b.type === "text")
		.map((b) => b.text || "")
		.join("\n")
		.trim();
	const thinkingText = blocks
		.filter((b) => b.type === "thinking")
		.map((b) => b.thinking || "")
		.join("\n")
		.trim();
	const text = textBlocks || thinkingText;
	if (!text) throw new Error("Claude FCC retornou resposta vazia");
	return text;
}

async function callOpenCode(messages, model) {
	const { data, error } = await supabase.functions.invoke("fcc-proxy", {
		timeout: 300000,
		body: {
			provider: "opencode",
			model: model || undefined,
			max_tokens: 8000,
			system: SITE_SYSTEM_PROMPT,
			messages: messages.filter((m) => m.role !== "system"),
		},
	});
	if (data?.error) {
		throw new Error(`OpenCode: ${data.error}`);
	}
	if (error) {
		throw new Error(`OpenCode: ${error.message}`);
	}
	const text = (
		data?.choices?.[0]?.message?.content ||
		data?.content?.[0]?.text ||
		""
	).trim();
	if (!text) throw new Error("OpenCode retornou resposta vazia");
	return text;
}

async function callEmergent(messages, model) {
	const { data, error } = await supabase.functions.invoke("fcc-proxy", {
		timeout: 300000,
		body: {
			provider: "emergent",
			model: model || "gpt-4o",
			max_tokens: 8000,
			system: SITE_SYSTEM_PROMPT,
			messages: messages.filter((m) => m.role !== "system"),
		},
	});
	if (data?.error) {
		throw new Error(`Emergent: ${data.error}`);
	}
	if (error) {
		throw new Error(`Emergent: ${error.message}`);
	}
	const text = (
		data?.choices?.[0]?.message?.content ||
		data?.content?.[0]?.text ||
		""
	).trim();
	if (!text) throw new Error("Emergent retornou resposta vazia");
	return text;
}

async function callOllama(messages, model) {
	const { data, error } = await supabase.functions.invoke("fcc-proxy", {
		timeout: 300000,
		body: {
			provider: "ollama",
			model: model || "qwen2.5:3b-instruct",
			max_tokens: 8000,
			system: SITE_SYSTEM_PROMPT,
			messages: messages.filter((m) => m.role !== "system"),
		},
	});
	if (data?.error) {
		throw new Error(`Ollama: ${data.error}`);
	}
	if (error) {
		throw new Error(`Ollama: ${error.message}`);
	}
	const text = (
		data?.choices?.[0]?.message?.content ||
		data?.content?.[0]?.text ||
		""
	).trim();
	if (!text) throw new Error("Ollama retornou resposta vazia");
	return text;
}

function parseFilesFromCode(text) {
	const files = {};
	const order = [];

	const assign = (name, code) => {
		const clean = String(code || "")
			.replace(/\n+$/, "")
			.trim();
		if (!clean) return;
		if (!files[name]) {
			files[name] = clean;
			order.push(name);
		}
	};

	const guessName = (lang) => {
		if (!lang) return "";
		const l = lang.toLowerCase();
		if (l.includes("html")) return "index.html";
		if (l.includes("css")) return "styles.css";
		if (l.includes("js"))
			return order.includes("script.js") ? "app.js" : "script.js";
		if (l.includes("ts")) return "app.js";
		return "";
	};

	const nameFromHeader = (header) => {
		const m = String(header || "").match(
			/(?:[a-zA-Z0-9_\-./]+\/)*([a-zA-Z0-9_-]+\.(?:html?|css|js|ts))/i,
		);
		return m ? m[1].toLowerCase() : "";
	};

	const blockRe = /```([a-zA-Z0-9_\-+]*)\s*\n([\s\S]*?)```/g;

	let m;
	while ((m = blockRe.exec(text)) !== null) {
		const lang = (m[1] || "").toLowerCase();
		const code = m[2];
		const before = text.slice(0, m.index);
		let name = "";
		let lastHeader = "";
		const hRe = /^#{1,4}\s*(.+)$/gm;
		let hh;
		while ((hh = hRe.exec(before)) !== null) lastHeader = hh[1];
		if (lastHeader) name = nameFromHeader(lastHeader);
		if (!name && lang) name = guessName(lang);
		if (!name && /<!DOCTYPE|^<html/i.test(code.trim())) name = "index.html";
		if (name) {
			assign(name, code);
		}
	}

	if (!files["index.html"]) {
		const bareHtml = (text || "").replace(/```[\s\S]*?```/g, "");
		if (/<!DOCTYPE/i.test(bareHtml) || /^<html[\s>]/i.test(bareHtml.trim())) {
			assign("index.html", bareHtml);
		}
	}

	if (Object.keys(files).length === 0) {
		const bare = (text || "").replace(/```[\s\S]*?```/g, "").trim();
		if (bare) {
			assign("index.html", buildStyledFallback(bare));
		}
	}

	if (Object.keys(files).length > 0 && !files["index.html"]) {
		assign(
			"index.html",
			'<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n<title>Meu Site</title>\n</head>\n<body>\n</body>\n</html>',
		);
	}

	return files;
}

function buildStyledFallback(text) {
	const lines = String(text || "")
		.split("\n")
		.filter((l) => l.trim());
	const title = lines[0]?.replace(/^#+\s*/, "").trim() || "Meu Site";
	const body = lines.slice(1).join("\n") || text;
	const paragraphs = String(body)
		.split(/\n{2,}/)
		.map((p) => p.trim())
		.filter(Boolean)
		.map(
			(p) =>
				`<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`,
		)
		.join("\n");
	return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: 'Inter', 'Segoe UI', system-ui, sans-serif; background: linear-gradient(160deg, #0f172a 0%, #1e293b 60%, #312e81 100%); min-height: 100vh; color: #e2e8f0; line-height: 1.7; }
main { max-width: 860px; margin: 0 auto; padding: 72px 24px; }
h1 { font-size: clamp(1.8rem, 5vw, 3rem); font-weight: 800; letter-spacing: -0.03em; background: linear-gradient(135deg, #60a5fa, #a78bfa); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 32px; }
p { margin-bottom: 16px; font-size: 1.05rem; color: #cbd5e1; }
.card { background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.12); border-radius: 16px; padding: 28px; backdrop-filter: blur(10px); box-shadow: 0 8px 32px rgba(0,0,0,.25); }
</style>
</head>
<body>
<main>
<div class="card">
<h1>${title}</h1>
${paragraphs}
</div>
</main>
</body>
</html>`;
}

const DEFAULT_CSS = `:root {
  --primary: #1e3a8a;
  --primary-light: #3b82f6;
  --primary-dark: #1e40af;
  --secondary: #065f46;
  --secondary-light: #10b981;
  --accent: #f59e0b;
  --accent-light: #fbbf24;
  --ink: #0f172a;
  --ink-light: #334155;
  --muted: #64748b;
  --muted-light: #94a3b8;
  --bg: #f8fafc;
  --bg-alt: #f1f5f9;
  --card: #ffffff;
  --card-hover: #f8fafc;
  --border: #e2e8f0;
  --border-light: #f1f5f9;
  --shadow-sm: 0 1px 2px rgba(15,23,42,.05);
  --shadow: 0 4px 12px rgba(15,23,42,.08);
  --shadow-md: 0 8px 24px rgba(15,23,42,.1);
  --shadow-lg: 0 20px 40px rgba(15,23,42,.12);
  --shadow-xl: 0 32px 64px rgba(15,23,42,.15);
  --radius: 16px;
  --radius-lg: 24px;
  --radius-full: 999px;
  --transition: all .3s cubic-bezier(.4,0,.2,1);
  --font-sans: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
  --font-display: 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
}

*, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }
html { scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
body {
  font-family: var(--font-sans);
  background: var(--bg);
  color: var(--ink);
  line-height: 1.7;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}

::selection { background: var(--primary-light); color: #fff; }

/* Typography */
h1, h2, h3, h4, h5, h6 { font-family: var(--font-display); color: var(--ink); line-height: 1.15; font-weight: 800; letter-spacing: -0.025em; }
h1 { font-size: clamp(2.5rem, 6vw, 4rem); background: linear-gradient(135deg, var(--primary), var(--secondary)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 1.25rem; letter-spacing: -0.03em; }
h2 { font-size: clamp(1.75rem, 4vw, 2.5rem); margin-bottom: 1rem; }
h3 { font-size: clamp(1.25rem, 2.5vw, 1.5rem); margin-bottom: .75rem; }
p { color: var(--ink-light); margin-bottom: 1rem; font-size: 1.0625rem; }
.lead { font-size: 1.25rem; color: var(--muted); font-weight: 400; max-width: 720px; margin: 0 auto 2rem; }

/* Links */
a { color: var(--primary); text-decoration: none; transition: color .2s; }
a:hover { color: var(--primary-dark); text-decoration: underline; }

/* Buttons */
.btn, button, [class*="btn"], [class*="button"], [class*="cta"] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .75rem;
  cursor: pointer;
  border: none;
  border-radius: var(--radius-full);
  padding: 14px 32px;
  font-size: 1rem;
  font-weight: 700;
  font-family: var(--font-sans);
  color: #fff;
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  box-shadow: var(--shadow);
  transition: var(--transition);
  white-space: nowrap;
}
.btn:hover, button:hover, [class*="btn"]:hover, [class*="button"]:hover, [class*="cta"]:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-lg);
  background: linear-gradient(135deg, var(--primary-dark), var(--primary));
  text-decoration: none;
  color: #fff;
}
.btn:active, button:active { transform: translateY(0); box-shadow: var(--shadow-sm); }
.btn-secondary { background: linear-gradient(135deg, var(--secondary), var(--secondary-light)); box-shadow: 0 8px 24px rgba(16,185,129,.3); }
.btn-secondary:hover { background: linear-gradient(135deg, var(--secondary-light), var(--secondary)); box-shadow: 0 12px 32px rgba(16,185,129,.45); }
.btn-outline { background: transparent; border: 2px solid var(--primary); color: var(--primary); box-shadow: none; }
.btn-outline:hover { background: var(--primary); color: #fff; border-color: var(--primary); }
.btn-accent { background: linear-gradient(135deg, var(--accent), #f97316); box-shadow: 0 8px 24px rgba(245,158,11,.3); }
.btn-accent:hover { background: linear-gradient(135deg, #f97316, var(--accent)); box-shadow: 0 12px 32px rgba(245,158,11,.45); }
.btn-lg { padding: 18px 40px; font-size: 1.125rem; }
.btn-sm { padding: 10px 22px; font-size: .875rem; }

/* Focus states */
:focus-visible { outline: 3px solid var(--primary-light); outline-offset: 3px; border-radius: 4px; }

/* Images */
img, video, picture { max-width: 100%; height: auto; display: block; }
img { border-radius: var(--radius); object-fit: cover; }
figure { margin: 2rem auto; text-align: center; max-width: 100%; }
figcaption { font-size: .875rem; color: var(--muted); margin-top: .75rem; }

/* Container */
.container, .wrapper, .inner, [class*="container"] {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
  width: 100%;
}

/* Sections */
section, .section { padding: 100px 24px; }
section + section { border-top: 1px solid var(--border-light); }

/* Cards */
.card, [class*="card"] {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 32px;
  box-shadow: var(--shadow);
  transition: var(--transition);
}
.card:hover, [class*="card"]:hover {
  transform: translateY(-8px);
  box-shadow: var(--shadow-xl);
  border-color: var(--primary-light);
}

/* Navigation */
nav, header, .navbar, .menu, [class*="nav"] {
  background: rgba(255,255,255,.92);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 100;
}
nav a, header a, .navbar a {
  font-weight: 600;
  padding: 10px 18px;
  border-radius: var(--radius);
  transition: all .2s;
  color: var(--ink);
}
nav a:hover, header a:hover, .navbar a:hover {
  background: var(--bg-alt);
  color: var(--primary);
  text-decoration: none;
}

/* Hero */
.hero, [class*="hero"] {
  display: grid;
  place-items: center;
  text-align: center;
  min-height: 85vh;
  padding: 80px 24px;
  background:
    radial-gradient(ellipse 70% 50% at 50% 0%, rgba(30,58,138,.12), transparent 70%),
    radial-gradient(ellipse 60% 40% at 80% 100%, rgba(6,95,70,.08), transparent 60%),
    linear-gradient(180deg, #fdfdff 0%, var(--bg) 100%);
}
.hero .container { position: relative; z-index: 1; }
.hero .lead { color: var(--muted); max-width: 720px; margin: 1.5rem auto 2.5rem; }
.hero .btn-group { display: flex; gap: 1rem; justify-content: center; flex-wrap: wrap; margin-top: .5rem; }

/* Grid utilities */
.grid { display: grid; gap: 28px; }
.grid-2 { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
.grid-3 { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
.grid-4 { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }

/* Badges */
.badge, [class*="badge"] {
  display: inline-flex;
  align-items: center;
  gap: .5rem;
  padding: .5rem 1rem;
  font-size: .75rem;
  font-weight: 700;
  letter-spacing: .05em;
  text-transform: uppercase;
  border-radius: var(--radius-full);
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  color: #fff;
  box-shadow: var(--shadow-sm);
}

/* Stats */
.stat { text-align: center; padding: 1.5rem; }
.stat-value { font-size: clamp(2.5rem, 5vw, 3.5rem); font-weight: 900; background: linear-gradient(135deg, var(--primary), var(--secondary)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; line-height: 1; }
.stat-label { font-size: .875rem; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; margin-top: .5rem; }

/* Forms */
input, select, textarea {
  width: 100%;
  padding: 14px 18px;
  font-size: 1rem;
  font-family: var(--font-sans);
  color: var(--ink);
  background: var(--card);
  border: 2px solid var(--border);
  border-radius: var(--radius);
  transition: var(--transition);
}
input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: var(--primary);
  box-shadow: 0 0 0 4px rgba(30,58,138,.12);
}
label { display: block; font-weight: 600; margin-bottom: .5rem; color: var(--ink); }
.form-group { margin-bottom: 1.5rem; }

/* Footer */
footer, .footer {
  background: var(--ink);
  color: var(--muted-light);
  padding: 80px 24px 40px;
}
footer a, .footer a { color: var(--muted-light); }
footer a:hover, .footer a:hover { color: #fff; }

/* Animations */
@keyframes fadeUp { from { opacity: 0; transform: translateY(32px); } to { opacity: 1; transform: none; } }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes slideInRight { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: .6; } }
@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
.hero, section > *, .card, .stat, nav, footer {
  animation: fadeUp .7s cubic-bezier(.16,1,.3,1) both;
}
section:nth-child(1) * { animation-delay: 0ms; }
section:nth-child(2) * { animation-delay: 80ms; }
section:nth-child(3) * { animation-delay: 160ms; }
section:nth-child(4) * { animation-delay: 240ms; }
section:nth-child(5) * { animation-delay: 320ms; }

/* Scroll reveal */
.reveal { opacity: 0; transform: translateY(24px); transition: opacity .6s ease, transform .6s ease; }
.reveal.visible { opacity: 1; transform: none; }

/* Utility */
.text-center { text-align: center; }
.text-gradient { background: linear-gradient(135deg, var(--primary), var(--secondary)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }

/* Responsive */
@media (max-width: 1024px) {
  section { padding: 80px 20px; }
  .container { padding: 0 20px; }
  .hero { min-height: 75vh; padding: 60px 20px; }
  h1 { font-size: clamp(2.25rem, 6vw, 3.5rem); }
}
@media (max-width: 768px) {
  section { padding: 64px 16px; }
  .container { padding: 0 16px; }
  .hero { min-height: auto; padding: 72px 16px; }
  .btn, button { padding: 14px 28px; font-size: 1rem; }
  .btn-lg { padding: 16px 32px; font-size: 1rem; }
  .grid { gap: 20px; }
  .grid-2, .grid-3, .grid-4 { grid-template-columns: 1fr; }
  nav, header, .navbar { flex-wrap: wrap; gap: 8px; }
  .hero .btn-group { flex-direction: column; align-items: center; }
  .hero .btn-group .btn { width: 100%; max-width: 320px; }
}
@media (max-width: 480px) {
  h1 { font-size: clamp(1.875rem, 8vw, 2.5rem); }
  h2 { font-size: clamp(1.5rem, 6vw, 2rem); }
  .card, [class*="card"] { padding: 24px; }
  .btn, button { padding: 12px 24px; font-size: .9375rem; }
  .stat-value { font-size: clamp(2rem, 8vw, 2.5rem); }
}`;

const stripThemeBlock = (css) => {
	const idx = String(css || "").indexOf("/* TEMA:");
	return idx === -1 ? css : String(css).slice(0, idx).trim();
};

const THEMES = [
	{ id: "none", label: "Sem tema" },
	{
		id: "moderno",
		label: "Moderno",
		css: `body { background: #f8fafc !important; font-family: 'Inter', 'Segoe UI', system-ui, sans-serif !important; color: #0f172a !important; }
h1, h2, h3 { font-weight: 800 !important; letter-spacing: -0.03em !important; color: #0f172a !important; }
h1 { background: linear-gradient(135deg, #2563eb, #7c3aed) !important; -webkit-background-clip: text !important; background-clip: text !important; -webkit-text-fill-color: transparent !important; }
button, .btn, [class*="button"] { background: linear-gradient(135deg, #2563eb, #7c3aed) !important; color: #fff !important; border-radius: 999px !important; box-shadow: 0 8px 24px rgba(37,99,235,.35) !important; border: none !important; }
.card, [class*="card"] { background: #ffffff !important; border: 1px solid #e2e8f0 !important; border-radius: 16px !important; box-shadow: 0 4px 20px rgba(2,6,23,.08) !important; }
nav, header { background: rgba(255,255,255,.85) !important; backdrop-filter: blur(14px) !important; -webkit-backdrop-filter: blur(14px) !important; border-bottom: 1px solid rgba(226,232,240,.7) !important; }
a { color: #2563eb !important; }`,
	},
	{
		id: "elegante",
		label: "Elegante",
		css: `body { background: #faf6ef !important; font-family: Georgia, 'Times New Roman', serif !important; color: #3b2f22 !important; }
h1, h2, h3 { font-family: Georgia, serif !important; font-weight: 400 !important; letter-spacing: .02em !important; color: #5c3d1e !important; }
h1 { border-bottom: 1px solid #d4af7a !important; padding-bottom: .4em !important; }
button, .btn, [class*="button"] { background: #5c3d1e !important; color: #f5e9d5 !important; border-radius: 2px !important; letter-spacing: .08em !important; text-transform: uppercase !important; font-size: .85rem !important; border: none !important; }
.card, [class*="card"] { background: #fffdf8 !important; border: 1px solid #e4d5bb !important; border-radius: 4px !important; box-shadow: 0 2px 12px rgba(92,61,30,.08) !important; }
nav, header { background: rgba(250,246,239,.9) !important; backdrop-filter: blur(10px) !important; border-bottom: 1px solid #e4d5bb !important; }
a { color: #8a5a2b !important; text-decoration: underline !important; }`,
	},
	{
		id: "vibrante",
		label: "Vibrante",
		css: `body { background: linear-gradient(135deg, #1e1b4b 0%, #312e81 100%) !important; font-family: 'Poppins', 'Segoe UI', sans-serif !important; color: #fef9e7 !important; }
h1, h2, h3 { font-weight: 800 !important; color: #fbbf24 !important; text-shadow: 0 2px 20px rgba(244,63,94,.5) !important; }
button, .btn, [class*="button"] { background: linear-gradient(135deg, #f43f5e, #f59e0b) !important; color: #fff !important; font-weight: 700 !important; border-radius: 999px !important; box-shadow: 0 10px 30px rgba(244,63,94,.45) !important; border: none !important; }
.card, [class*="card"] { background: rgba(255,255,255,.08) !important; border: 1px solid rgba(255,255,255,.15) !important; border-radius: 20px !important; backdrop-filter: blur(8px) !important; }
nav, header { background: rgba(30,27,75,.7) !important; backdrop-filter: blur(14px) !important; border-bottom: 1px solid rgba(255,255,255,.1) !important; }
a { color: #fbbf24 !important; }`,
	},
	{
		id: "luxo",
		label: "Luxo",
		css: `body { background: #0d0d0d !important; font-family: 'Playfair Display', Georgia, serif !important; color: #e8e0ce !important; }
h1, h2, h3 { font-family: 'Playfair Display', Georgia, serif !important; color: #d4af37 !important; letter-spacing: .05em !important; }
h1 { text-shadow: 0 0 40px rgba(212,175,55,.35) !important; }
button, .btn, [class*="button"] { background: linear-gradient(135deg, #b08d3e, #d4af37) !important; color: #0d0d0d !important; border-radius: 0 !important; letter-spacing: .1em !important; text-transform: uppercase !important; font-family: 'Segoe UI', sans-serif !important; font-weight: 600 !important; border: none !important; }
.card, [class*="card"] { background: linear-gradient(160deg, #161616, #1f1f1f) !important; border: 1px solid #b08d3e55 !important; border-radius: 8px !important; box-shadow: 0 8px 40px rgba(212,175,55,.12) !important; }
nav, header { background: rgba(13,13,13,.8) !important; backdrop-filter: blur(14px) !important; border-bottom: 1px solid rgba(212,175,55,.2) !important; }
a { color: #d4af37 !important; }`,
	},
	{
		id: "minimalista",
		label: "Minimalista",
		css: `body { background: #ffffff !important; font-family: 'Helvetica Neue', Arial, sans-serif !important; color: #111827 !important; }
h1, h2, h3 { font-weight: 300 !important; letter-spacing: .06em !important; color: #111827 !important; }
h1 { text-transform: uppercase !important; }
button, .btn, [class*="button"] { background: #111827 !important; color: #fff !important; border-radius: 0 !important; font-weight: 400 !important; letter-spacing: .1em !important; text-transform: uppercase !important; border: none !important; }
.card, [class*="card"] { background: #fff !important; border: 1px solid #e5e5e5 !important; border-radius: 0 !important; box-shadow: none !important; }
nav, header { background: rgba(255,255,255,.95) !important; border-bottom: 1px solid #e5e5e5 !important; }
a { color: #111827 !important; border-bottom: 1px solid #111827 !important; }`,
	},
	{
		id: "neon",
		label: "Neon",
		css: `body { background: #05060f !important; font-family: 'Inter', 'Segoe UI', sans-serif !important; color: #e2e8f0 !important; }
h1, h2, h3 { font-weight: 900 !important; letter-spacing: -0.02em !important; color: #f1f5f9 !important; }
h1 { background: linear-gradient(135deg, #22d3ee, #a855f7) !important; -webkit-background-clip: text !important; background-clip: text !important; -webkit-text-fill-color: transparent !important; text-shadow: 0 0 60px rgba(34,211,238,.25) !important; }
button, .btn, [class*="button"] { background: transparent !important; border: 1px solid #22d3ee !important; color: #22d3ee !important; border-radius: 10px !important; box-shadow: 0 0 20px rgba(34,211,238,.35), inset 0 0 12px rgba(34,211,238,.15) !important; text-transform: uppercase !important; letter-spacing: .08em !important; font-size: .85rem !important; }
.card, [class*="card"] { background: rgba(255,255,255,.04) !important; border: 1px solid rgba(34,211,238,.25) !important; border-radius: 14px !important; backdrop-filter: blur(10px) !important; box-shadow: 0 0 24px rgba(34,211,238,.08) !important; }
nav, header { background: rgba(5,6,15,.75) !important; backdrop-filter: blur(14px) !important; border-bottom: 1px solid rgba(34,211,238,.2) !important; }
a { color: #22d3ee !important; }`,
	},
	{
		id: "saude",
		label: "Bem-estar",
		css: `body { background: #f0fdf4 !important; font-family: 'Inter', 'Segoe UI', sans-serif !important; color: #14532d !important; }
h1, h2, h3 { font-weight: 800 !important; letter-spacing: -0.02em !important; color: #064e3b !important; }
h1 { background: linear-gradient(135deg, #059669, #34d399) !important; -webkit-background-clip: text !important; background-clip: text !important; -webkit-text-fill-color: transparent !important; }
button, .btn, [class*="button"] { background: linear-gradient(135deg, #059669, #34d399) !important; color: #fff !important; border-radius: 999px !important; box-shadow: 0 8px 24px rgba(5,150,105,.3) !important; border: none !important; }
.card, [class*="card"] { background: #ffffff !important; border: 1px solid #d1fae5 !important; border-radius: 20px !important; box-shadow: 0 4px 20px rgba(5,150,105,.08) !important; }
nav, header { background: rgba(240,253,244,.8) !important; backdrop-filter: blur(14px) !important; border-bottom: 1px solid #d1fae5 !important; }
a { color: #059669 !important; }`,
	},
];

function loadState() {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return {};
		const parsed = JSON.parse(raw);
		if (typeof parsed !== "object" || parsed === null) return {};
		return {
			messages: Array.isArray(parsed.messages)
				? parsed.messages.slice(-50)
				: [],
			files:
				parsed.files && typeof parsed.files === "object" ? parsed.files : {},
			activeFile:
				typeof parsed.activeFile === "string" ? parsed.activeFile : "",
		};
	} catch {
		try {
			localStorage.removeItem(STORAGE_KEY);
		} catch {}
		return {};
	}
}

const IMG_FALLBACK_SCRIPT = `<script>
(function(){
  var ph='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="100%" height="100%" fill="#e2e8f0"/><text x="50%" y="50%" fill="#94a3b8" font-family="sans-serif" font-size="26" text-anchor="middle">Imagem</text></svg>');
  document.addEventListener('error',function(e){var t=e.target;if(t&&t.tagName==='IMG'&&t.src&&!t.src.startsWith('data:')){t.src=ph;}},true);
  window.addEventListener('load',function(){document.querySelectorAll('img').forEach(function(i){if(i.complete&&i.naturalWidth===0&&(!i.src||!i.src.startsWith('data:'))){try{i.src=ph;}catch(_){}};});});
})();</script>`;

const injectImgFallback = (html) => {
	if (!html) return html;
	if (/<head[\s>]/i.test(html)) {
		return html.replace(/<head([^>]*)>/i, "<head$1>\n" + IMG_FALLBACK_SCRIPT);
	}
	return IMG_FALLBACK_SCRIPT + "\n" + html;
};

const MODERN_IMG_SEEDS = [
	"empresa",
	"negocio",
	"tecnologia",
	"natureza",
	"cidade",
	"equipe",
	"produto",
	"viagem",
	"arquitetura",
	"moda",
	"esporte",
	"saude",
	"inovacao",
	"criatividade",
	"conexao",
	"sucesso",
	"energia",
];

const modernImageUrl = () =>
	`https://picsum.photos/seed/${MODERN_IMG_SEEDS[Math.floor(Math.random() * MODERN_IMG_SEEDS.length)]}${Math.floor(Math.random() * 97) + 1}/800/600`;

function ensureImages(html) {
	if (!html) return html;
	let out = html;
	const relativeSrc =
		/^(\.\.?\/|[a-z0-9_-]+\.(png|jpe?g|gif|svg|webp|avif)(\?|$))/i;
	const fixUrl = (css) =>
		css.replace(/url\(\s*["']?([^)"']*)["']?\s*\)/gi, (m, u) => {
			const s = String(u || "").trim();
			if (
				!s ||
				relativeSrc.test(s) ||
				(!/^(https?:|data:|#)/i.test(s) && s !== "none")
			)
				return `url('${modernImageUrl()}')`;
			return m;
		});
	out = out.replace(
		/<img([^>]*?)src=["']([^"']*)["']([^>]*)>/gi,
		(m, pre, src, post) => {
			const s = String(src || "").trim();
			if (s.startsWith("//")) return `<img${pre}src="https:${s}"${post}>`;
			if (
				!s ||
				s.startsWith("#") ||
				relativeSrc.test(s) ||
				!/^https?:|data:/i.test(s)
			) {
				return `<img${pre}src="${modernImageUrl()}"${post}>`;
			}
			return m;
		},
	);
	out = out.replace(/<img([^>]*)>/gi, (m, attrs) =>
		/src\s*=/.test(attrs) ? m : `<img src="${modernImageUrl()}"${attrs}>`,
	);
	out = out.replace(/(style=["'])([^"']*)(["'])/gi, (m, pre, style, post) =>
		/url\(/i.test(style) ? pre + fixUrl(style) + post : m,
	);
	out = out.replace(/<style([^>]*)>([\s\S]*?)<\/style>/gi, (m, attrs, css) =>
		/url\(/i.test(css) ? `<style${attrs}>${fixUrl(css)}</style>` : m,
	);
	return out;
}

function ensureImageCenteringCss(css) {
	if (!css) return css;
	const imgRules = `
/* Auto-center images */
img { display: block; max-width: 100%; height: auto; }
figure { text-align: center; margin: 2rem auto; max-width: 100%; }
figure img { margin: 0 auto; }
[class*="hero"] img, [class*="banner"] img, header img { width: 100%; object-fit: cover; }
`;
	if (css.includes("/* Auto-center images */")) return css;
	return css + "\n" + imgRules;
}

const RESPONSIVE_CSS = `
/* Responsivo automático */
@media (max-width: 900px) {
  [class*="grid"], [class*="cards"], .row, .features, .services, .team, .gallery, .portfolio, .stats {
    grid-template-columns: repeat(2, 1fr) !important;
  }
  .container, [class*="container"], .wrapper, .wrap, .inner, section, .section {
    padding-left: 20px !important;
    padding-right: 20px !important;
  }
  h1 { font-size: 2.4rem !important; }
  h2 { font-size: 1.8rem !important; }
  nav, header, .navbar, .menu, [class*="nav"] { flex-wrap: wrap !important; gap: 8px !important; }
}
@media (max-width: 600px) {
  [class*="grid"], [class*="cards"], .row, .features, .services, .team, .gallery, .portfolio, .stats {
    grid-template-columns: 1fr !important;
  }
  body { font-size: 16px !important; }
  h1 { font-size: 1.9rem !important; }
  h2 { font-size: 1.45rem !important; }
  h3 { font-size: 1.2rem !important; }
  .container, [class*="container"], .wrapper, .wrap, .inner, section, .section {
    padding-left: 16px !important;
    padding-right: 16px !important;
    width: 100% !important;
  }
  img, video, iframe, table { max-width: 100% !important; height: auto !important; }
  form, [class*="form"] { width: 100% !important; min-width: 0 !important; }
  input, select, textarea, button { max-width: 100% !important; font-size: 16px !important; }
  header, nav, footer, .navbar, .menu, [class*="nav"] {
    flex-direction: column !important;
    align-items: stretch !important;
    text-align: center !important;
    position: static !important;
  }
  .hero, [class*="hero"] { padding: 40px 16px !important; text-align: center !important; }
  [class*="button"], .btn, button { width: auto !important; min-width: 0 !important; }
}
`;

function ensureResponsiveCss(css) {
	if (!css) return css;
	if (/@media\s*\(/i.test(css)) return css;
	return css.replace(/\s*$/, "") + RESPONSIVE_CSS;
}

function ensureViewport(html) {
	if (!html) return html;
	if (/name=["']viewport["']/i.test(html)) return html;
	return html.replace(
		/<head([^>]*)>/i,
		'<head$1>\n<meta name="viewport" content="width=device-width, initial-scale=1.0">',
	);
}

const postProcessFile = (name, content) => {
	if (typeof content !== "string") return content;
	if (name.endsWith(".html")) return ensureViewport(ensureImages(content));
	if (name.endsWith(".css"))
		return ensureResponsiveCss(ensureImageCenteringCss(content));
	return content;
};

// Fallback generator - creates a beautiful professional site when all AI providers fail
const generateFallbackSite = (prompt = "") => {
	const isLawFirm = /advocacia|escrit[oó]rio|advogad|jur[íi]dico|lei|legal|direito/i.test(prompt);
	const isMedical = /cl[íi]nica|m[ée]dico|sa[úu]de|hospital|dentista|fisioterapia|psicologia/i.test(prompt);
	const isTech = /tech|software|app|startup|saas|tecnologia|desenvolvimento|programa/i.test(prompt);
	const isEcommerce = /loja|ecommerce|e-commerce|shop|produto|venda|marketplace/i.test(prompt);
	const isCreative = /design|ag[êe]ncia|criativo|portfolio|fotografia|arquitetura|interior/i.test(prompt);
	const isRestaurant = /restaurante|caf[ée]|bar|padaria|delivery|comida|gastronomia/i.test(prompt);
	const isEducation = /curso|escola|faculdade|universidade|educação|ensino|treinamento/i.test(prompt);
	const isPersonal = /pessoal|meu site|portf[oó]lio|blog|sobre mim|freelancer/i.test(prompt);

	// Determine site type and colors
	let primary = "#1e3a8a", secondary = "#065f46", accent = "#f59e0b";
	let fontDisplay = "'Inter', 'Segoe UI', system-ui, sans-serif";
	let fontBody = "'Inter', 'Segoe UI', system-ui, sans-serif";
	let heroTitle = "Transforme sua Presença Digital";
	let heroSubtitle = "Criamos experiências web modernas, rápidas e que convertem.";
	let sections = [];
	let ctaText = "Começar Agora";
	let ctaSecondary = "Ver Projetos";
	let companyName = "Sua Empresa";
	let companyTagline = "Excelência em cada detalhe";

	if (isLawFirm) {
		primary = "#1e3a8a"; secondary = "#1e40af"; accent = "#d4af37";
		fontDisplay = "'Playfair Display', Georgia, serif"; fontBody = "'Inter', system-ui, sans-serif";
		heroTitle = "Advocacia de Excelência";
		heroSubtitle = "Protegemos seus direitos com ética, transparência e resultados comprovados.";
		ctaText = "Agendar Consulta"; ctaSecondary = "Nossos Serviços";
		companyName = "Kênia Garcia Advocacia"; companyTagline = "Seu direito, nossa missão";
		sections = [
			{ id: "servicos", title: "Áreas de Atuação", icon: "⚖️",
				items: [
					{ title: "Direito Civil", desc: "Contratos, responsabilidade civil, indenizações e obrigações." },
					{ title: "Direito de Família", desc: "Divórcio, guarda, pensão, inventários e adoção." },
					{ title: "Direito Trabalhista", desc: "Rescisões, assédio, horas extras, estabilidade e acidentes." },
					{ title: "Direito Imobiliário", desc: "Contratos de compra e venda, usucapião, locação e condomínio." },
					{ title: "Direito do Consumidor", desc: "Práticas abusivas, vícios de produto, cobrança indevida." },
					{ title: "Direito Empresarial", desc: "Contratos societários, recuperação judicial, compliance." }
				]
			},
			{ id: "sobre", title: "Por Que Nos Escolher", icon: "🏆",
				items: [
					{ title: "Experiência Comprovada", desc: "Mais de 15 anos defendendo clientes com excelência." },
					{ title: "Atendimento Humanizado", desc: "Escutamos sua história e criamos a estratégia ideal." },
					{ title: "Transparência Total", desc: "Honorários claros, sem surpresas, comunicação constante." },
					{ title: "Resultados Reais", desc: "Centenas de casos resolvidos com êxito comprovado." }
				]
			},
			{ id: "equipe", title: "Nossa Equipe", icon: "👥",
				items: [
					{ title: "Dra. Kênia Garcia", role: "Sócia Fundadora", desc: "Especialista em Direito Civil e Família. OAB/SP 123.456" },
					{ title: "Dr. Roberto Silva", role: "Sócio Trabalhista", desc: "Mestre em Direito do Trabalho. OAB/SP 234.567" },
					{ title: "Dra. Amanda Costa", role: "Associada Imobiliária", desc: "Pós-graduada em Direito Notarial. OAB/SP 345.678" },
					{ title: "Dr. Felipe Santos", role: "Associado Empresarial", desc: "Especialista em Contratos e M&A. OAB/SP 456.789" }
				]
			},
			{ id: "depoimentos", title: "O Que Dizem Nossos Clientes", icon: "⭐",
				items: [
					{ title: "Maria S.", desc: "Profissionalismo impecável. Resolveram meu caso de família com sensibilidade e rapidez. Recomendo de olhos fechados!", rating: 5 },
					{ title: "João P.", desc: "Equipe brilhante no direito trabalhista. Consegui todos os meus direitos. Atendimento humanizado e transparente.", rating: 5 },
					{ title: "Ana L.", desc: "Contrato imobiliário complexo feito com maestria. Evitaram problemas futuros. Excelente custo-benefício.", rating: 5 }
				]
			},
			{ id: "contato", title: "Fale Conosco", icon: "📞",
				items: [
					{ title: "São Paulo - SP", desc: "Av. Paulista, 1000 - Conj. 1200\nBela Vista - CEP 01310-100" },
					{ title: "Telefone", desc: "(11) 3000-0000\nWhatsApp: (11) 99999-0000" },
					{ title: "E-mail", desc: "contato@keniagarcia.adv.br\nAtendimento: Seg-Sex 9h-18h" }
				]
			}
		];
	} else if (isMedical) {
		primary = "#059669"; secondary = "#047857"; accent = "#f59e0b";
		heroTitle = "Cuidado que Transforma Vidas";
		heroSubtitle = "Excelência médica com humanização e tecnologia de ponta para sua saúde.";
		ctaText = "Agendar Consulta"; ctaSecondary = "Nossos Serviços";
		companyName = "Clínica Vida Plena"; companyTagline = "Sua saúde em boas mãos";
		sections = [
			{ id: "especialidades", title: "Especialidades", icon: "🏥",
				items: [
					{ title: "Clínica Geral", desc: "Check-ups, prevenção, diagnóstico precoce e acompanhamento." },
					{ title: "Cardiologia", desc: "Prevenção e tratamento de doenças do coração." },
					{ title: "Dermatologia", desc: "Cuidados com a pele, estética e procedimentos." },
					{ title: "Ortopedia", desc: "Lesões esportivas, coluna, joelho e reabilitação." },
					{ title: "Ginecologia", desc: "Saúde da mulher em todas as fases da vida." },
					{ title: "Pediatria", desc: "Cuidado integral para bebês, crianças e adolescentes." }
				]
			},
			{ id: "diferenciais", title: "Nossos Diferenciais", icon: "✨",
				items: [
					{ title: "Corpo Clínico de Elite", desc: "Médicos titulados pelas melhores instituições do país." },
					{ title: "Tecnologia Avançada", desc: "Exames de imagem e laboratoriais de última geração." },
					{ title: "Atendimento Humanizado", desc: "Tempo de consulta adequado, escuta ativa e acolhimento." },
					{ title: "Localização Privilegiada", desc: "Fácil acesso, estacionamento e ambiente acolhedor." }
				]
			},
			{ id: "equipe", title: "Corpo Clínico", icon: "👨‍⚕️",
				items: [
					{ title: "Dr. Carlos Mendes", role: "Diretor Clínico / Cardiologista", desc: "CRM 123456 | 20 anos de experiência" },
					{ title: "Dra. Patricia Lima", role: "Dermatologista", desc: "CRM 234567 | Especialista em estética" },
					{ title: "Dr. Rafael Torres", role: "Ortopedista", desc: "CRM 345678 | Cirurgia de joelho e quadril" },
					{ title: "Dra. Juliana Alves", role: "Ginecologista", desc: "CRM 456789 | Obstetrícia de alto risco" }
				]
			},
			{ id: "contato", title: "Agende sua Consulta", icon: "📅",
				items: [
					{ title: "Endereço", desc: "Rua das Flores, 500 - Jardim Paulista\nSão Paulo - SP | CEP 01453-000" },
					{ title: "Telefones", desc: "(11) 4000-0000\nWhatsApp: (11) 98888-0000" },
					{ title: "Horários", desc: "Seg-Sex: 7h-20h | Sáb: 8h-14h\nPlantão 24h para emergências" }
				]
			}
		];
	} else if (isTech) {
		primary = "#7c3aed"; secondary = "#5b21b6"; accent = "#22d3ee";
		fontDisplay = "'Space Grotesk', 'Inter', sans-serif";
		heroTitle = "Tecnologia que Impulsiona Negócios";
		heroSubtitle = "Desenvolvemos soluções digitais escaláveis, seguras e com design excepcional.";
		ctaText = "Iniciar Projeto"; ctaSecondary = "Ver Cases";
		companyName = "TechFlow Solutions"; companyTagline = "Code. Create. Scale.";
		sections = [
			{ id: "servicos", title: "O Que Fazemos", icon: "💻",
				items: [
					{ title: "Desenvolvimento Web", desc: "React, Next.js, TypeScript — apps rápidas e SEO-friendly." },
					{ title: "Apps Mobile", desc: "React Native, Flutter — iOS e Android nativos." },
					{ title: "Backend & APIs", desc: "Node.js, Python, Go — arquitetura serverless e microsserviços." },
					{ title: "DevOps & Cloud", desc: "AWS, Vercel, Kubernetes — CI/CD, observabilidade, segurança." },
					{ title: "UI/UX Design", desc: "Design systems, prototipação, testes de usabilidade." },
					{ title: "IA & Machine Learning", desc: "LLMs, RAG, embeddings, automação inteligente." }
				]
			},
			{ id: "tech-stack", title: "Stack Tecnológica", icon: "⚙️",
				items: [
					{ title: "Frontend", desc: "React 18, Next.js 14, TypeScript, Tailwind, Framer Motion" },
					{ title: "Backend", desc: "Node.js, tRPC, Prisma, PostgreSQL, Redis" },
					{ title: "Mobile", desc: "React Native, Expo, EAS Build" },
					{ title: "Infra", desc: "Vercel, AWS, Docker, GitHub Actions, Datadog" }
				]
			},
			{ id: "cases", title: "Cases de Sucesso", icon: "🚀",
				items: [
					{ title: "Fintech SaaS", desc: "Plataforma de pagamentos B2B — 10k+ transações/dia, 99.99% uptime" },
					{ title: "E-commerce Headless", desc: "Next.js + Shopify — +300% conversão, Core Web Vitals 98+" },
					{ title: "App Saúde", desc: "React Native — 500k downloads, 4.8★ store rating" },
					{ title: "Dashboard Analytics", desc: "Real-time data viz — 50+ integrações, sub-second queries" }
				]
			},
			{ id: "processo", title: "Nosso Processo", icon: "🔄",
				items: [
					{ title: "1. Discovery", desc: "Entendemos seu negócio, usuários e objetivos técnicos." },
					{ title: "2. Architecture", desc: "Definimos stack, arquitetura, data model e APIs." },
					{ title: "3. Design & Prototype", desc: "UI kit, design system, fluxos validados com usuários." },
					{ title: "4. Development", desc: "Sprints quinzenais, code review, testes automatizados." },
					{ title: "5. Launch & Scale", desc: "Deploy zero-downtime, monitoramento, evolução contínua." }
				]
			},
			{ id: "contato", title: "Vamos Conversar?", icon: "💬",
				items: [
					{ title: "E-mail", desc: "oi@techflow.dev\nResposta em até 4h úteis" },
					{ title: "Agendar Call", desc: "Calendly: cal.com/techflow\nDiscovery call de 30min grátis" },
					{ title: "Localização", desc: "Remoto-first | Hubs: SP, RJ, POA\nTime zone: BRT (UTC-3)" }
				]
			}
		];
	} else if (isEcommerce) {
		primary = "#ea580c"; secondary = "#c2410c"; accent = "#fbbf24";
		heroTitle = "Sua Loja Online de Sucesso";
		heroSubtitle = "Plataforma completa para vender mais: design que converte, gestão simples, escala ilimitada.";
		ctaText = "Começar a Vender"; ctaSecondary = "Ver Demo";
		companyName = "ShopMax"; companyTagline = "Venda online sem complicação";
		sections = [
			{ id: "produtos", title: "Produtos em Destaque", icon: "🛍️",
				items: [
					{ title: "Produto Premium", desc: "R$ 299,00 — Frete grátis | 4.9★ (128 avaliações)" },
					{ title: "Kit Completo", desc: "R$ 499,00 — 3x sem juros | Best-seller do mês" },
					{ title: "Lançamento Exclusivo", desc: "R$ 199,00 — Edição limitada | Estoque baixo" },
					{ title: "Básicos Essenciais", desc: "A partir de R$ 49,00 — Qualidade premium, preço justo" }
				]
			},
			{ id: "beneficios", title: "Por Que Escolher a ShopMax", icon: "✅",
				items: [
					{ title: "Checkout em 1 Clique", desc: "Reduz abandono de carrinho em até 35%." },
					{ title: "Gestão Unificada", desc: "Estoque, pedidos, clientes e financeiro em um lugar." },
					{ title: "Marketing Integrado", desc: "E-mail, WhatsApp, recuperação de carrinho, pixels." },
					{ title: "Suporte 24/7", desc: "Equipe especializada sempre disponível para você." }
				]
			},
			{ id: "depoimentos", title: "Lojistas que Confiam", icon: "⭐",
				items: [
					{ title: "Carlos M.", desc: "Migramos de outra plataforma e as vendas dobraram no primeiro mês. Suporte incrível!", rating: 5 },
					{ title: "Fernanda R.", desc: "Fácil de usar, bonito e converte. O checkout transparente fez toda diferença.", rating: 5 },
					{ title: "Ricardo S.", desc: "Integração com ERPs nativa. Economizamos 20h/semana em processos manuais.", rating: 5 }
				]
			},
			{ id: "contato", title: "Comece Hoje", icon: "🚀",
				items: [
					{ title: "Teste Grátis 14 Dias", desc: "Sem cartão de crédito. Cancele quando quiser." },
					{ title: "WhatsApp Comercial", desc: "(11) 97777-0000\nAtendimento especializado" },
					{ title: "E-mail", desc: "vendas@shopmax.com.br\nResposta em até 2h" }
				]
			}
		];
	} else if (isCreative) {
		primary = "#0f172a"; secondary = "#1e293b"; accent = "#f59e0b";
		fontDisplay = "'Playfair Display', Georgia, serif"; fontBody = "'Inter', system-ui, sans-serif";
		heroTitle = "Design que Inspira e Converte";
		heroSubtitle = "Transformamos ideias em experiências visuais memoráveis. Da identidade à interface.";
		ctaText = "Ver Portfólio"; ctaSecondary = "Falar com Especialista";
		companyName = "Studio Criativo"; companyTagline = "Beleza com propósito";
		sections = [
			{ id: "portfolio", title: "Projetos Recentes", icon: "🎨",
				items: [
					{ title: "Rebranding TechCorp", desc: "Identidade visual completa + design system + site institucional" },
					{ title: "App Mobile Finanças", desc: "UX research, UI design, protótipo navegável, design system" },
					{ title: "Campanha Moda Sustentável", desc: "Conceito criativo, key visual, assets para social + OOH" },
					{ title: "Editorial Arquitetura", desc: "Layout editorial, tipografia, tratamento de imagem, impressão" }
				]
			},
			{ id: "servicos", title: "Nossos Serviços", icon: "✨",
				items: [
					{ title: "Branding & Identidade", desc: "Naming, logo, paleta, tipografia, manual de marca, aplicações." },
					{ title: "UI/UX Digital", desc: "Sites, apps, dashboards, design systems, acessibilidade WCAG." },
					{ title: "Motion & 3D", desc: "Animações Lottie, 3D para web, microinterações, vídeo." },
					{ title: "Print & Editorial", desc: "Catálogos, revistas, embalagens, sinalização, papelaria." }
				]
			},
			{ id: "processo", title: "Como Trabalhamos", icon: "🔄",
				items: [
					{ title: "Briefing Profundo", desc: "Imersão no negócio, público, concorrentes e objetivos." },
					{ title: "Pesquisa & Estratégia", desc: "Benchmark, moodboards, arquitetura da informação." },
					{ title: "Conceito & Design", desc: "Múltiplas direções, refinamento, validação com stakeholders." },
					{ title: "Entrega & Evolução", desc: "Assets organizados, guidelines, suporte pós-entrega." }
				]
			},
			{ id: "contato", title: "Vamos Criar Juntos?", icon: "🤝",
				items: [
					{ title: "E-mail", desc: "ola@studiocriativo.com\nBriefing inicial sem compromisso" },
					{ title: "Instagram", desc: "@studiocriativo\nProcesso e bastidores diários" },
					{ title: "Localização", desc: "Vila Madalena, São Paulo - SP\nAtendimento remoto para todo Brasil" }
				]
			}
		];
	} else if (isRestaurant) {
		primary = "#9a3412"; secondary = "#7c2d12"; accent = "#f59e0b";
		fontDisplay = "'Playfair Display', Georgia, serif"; fontBody = "'Inter', system-ui, sans-serif";
		heroTitle = "Sabores que Contam Histórias";
		heroSubtitle = "Gastronomia autoral com ingredientes locais, técnicas refinadas e hospitalidade genuína.";
		ctaText = "Reservar Mesa"; ctaSecondary = "Ver Cardápio";
		companyName = "Sabor & Arte"; companyTagline = "Experiências gastronômicas únicas";
		sections = [
			{ id: "cardapio", title: "Nosso Cardápio", icon: "🍽️",
				items: [
					{ title: "Entradas", desc: "Carpaccio de wagyu | Tartare de salmão | Burrata com tomates assados" },
					{ title: "Pratos Principais", desc: "Risoto de cogumelos | Filé com molho de vinho | Peixe do dia" },
					{ title: "Sobremesas", desc: "Petit gateau | Tiramisù artesanal | Sorvetes caseiros" },
					{ title: "Carta de Vinhos", desc: "Seleção de 80+ rótulos | Sommelier à disposição" }
				]
			},
			{ id: "ambiente", title: "Ambientes", icon: "🏛️",
				items: [
					{ title: "Salão Principal", desc: "Pé-direito duplo, iluminação cênica, capacidade 80 pessoas" },
					{ title: "Varanda Jardim", desc: "Climatizada, vista para o verde, ideal para almoços" },
					{ title: "Sala Privativa", desc: "Para eventos corporativos e celebrações íntimas (até 20 pessoas)" },
					{ title: "Bar Central", desc: "Coquetelaria autoral, drinks clássicos e carta de cafés especiais" }
				]
			},
			{ id: "chef", title: "Chef Executivo", icon: "👨‍🍳",
				items: [
					{ title: "Chef André Martins", role: "Fundador & Chef Executivo", desc: "Formado Le Cordon Bleu Paris | 15 anos em restaurantes estrelados Michelin | Campeão Bocuse d'Or Brasil 2019" }
				]
			},
			{ id: "contato", title: "Reservas e Eventos", icon: "📞",
				items: [
					{ title: "Endereço", desc: "Rua Oscar Freire, 1200 - Jardins\nSão Paulo - SP | CEP 01426-001" },
					{ title: "Reservas", desc: "(11) 3060-0000\nWhatsApp: (11) 99988-0000\nOnline: reserva.saborearte.com" },
					{ title: "Horários", desc: "Almoço: Ter-Sex 12h-15h | Jantar: Ter-Sáb 19h-23h\nDomingo: Brunch 11h-16h" },
					{ title: "Eventos Privados", desc: "events@saborearte.com | Mínimo 15 pessoas" }
				]
			}
		];
	} else if (isEducation) {
		primary = "#2563eb"; secondary = "#1d4ed8"; accent = "#22d3ee";
		heroTitle = "Educação que Transforma Carreiras";
		heroSubtitle = "Cursos práticos, mentores experts e comunidade ativa. Aprenda habilidades reais para o mercado.";
		ctaText = "Ver Cursos"; ctaSecondary = "Aula Grátis";
		companyName = "Academia Pro"; companyTagline = "Aprenda. Pratique. Evolua.";
		sections = [
			{ id: "cursos", title: "Nossos Cursos", icon: "📚",
				items: [
					{ title: "Full Stack Development", desc: "React, Node, TypeScript, AWS — 6 meses | Projeto final real" },
					{ title: "Data Science & IA", desc: "Python, ML, Deep Learning, MLOps — 5 meses | Kaggle competitions" },
					{ title: "UX/UI Design", desc: "Research, Figma, Design Systems, Prototyping — 4 meses | Portfolio" },
					{ title: "Product Management", desc: "Discovery, Métricas, Roadmap, Stakeholders — 3 meses | Case real" },
					{ title: "Digital Marketing", desc: "SEO, Paid Traffic, Analytics, Automation — 3 meses | Certificação" },
					{ title: "DevOps & Cloud", desc: "Docker, K8s, AWS, Terraform, Observability — 4 meses | Labs práticos" }
				]
			},
			{ id: "metodologia", title: "Nossa Metodologia", icon: "🎯",
				items: [
					{ title: "Aulas Ao Vivo", desc: "Interação real com instrutores, tira-dúvidas, code review." },
					{ title: "Projetos Reais", desc: "Não são exercícios — entregáveis para portfolio e GitHub." },
					{ title: "Mentoria 1:1", desc: "Acompanhamento individual semanal com profissional sênior." },
					{ title: "Carreira & Networking", desc: "Feira de talentos, mock interviews, indicações para parceiros." }
				]
			},
			{ id: "instrutores", title: "Mentores Experts", icon: "👨‍🏫",
				items: [
					{ title: "Sarah Chen", role: "Staff Engineer @ Big Tech", desc: "12 anos | React, Architecture, System Design" },
					{ title: "Marcus Oliveira", role: "ML Lead @ Unicorn Startup", desc: "10 anos | Python, MLOps, LLMs, RAG" },
					{ title: "Ana Paula Silva", role: "Design Director @ Agency", desc: "15 anos | Design Systems, UX Research, Figma" },
					{ title: "Roberto Kim", role: "PM @ Fintech Series B", desc: "8 anos | Product Strategy, Metrics, Discovery" }
				]
			},
			{ id: "contato", title: "Comece sua Jornada", icon: "🚀",
				items: [
					{ title: "Aula Experimental Gratuita", desc: "Participe de uma aula real sem compromisso." },
					{ title: "WhatsApp", desc: "(11) 96666-0000\nConsultoria de carreira grátis" },
					{ title: "E-mail", desc: "matriculas@academiapro.com\nResposta em até 3h úteis" }
				]
			}
		];
	} else if (isPersonal) {
		primary = "#6366f1"; secondary = "#4f46e5"; accent = "#f472b6";
		fontDisplay = "'Inter', system-ui, sans-serif";
		heroTitle = "Olá, sou [Seu Nome]";
		heroSubtitle = "Especialista em [Sua Área] • Apaixonado por [Sua Paixão] • Aberto a oportunidades";
		ctaText = "Ver Trabalhos"; ctaSecondary = "Entrar em Contato";
		companyName = "Portfólio Pessoal"; companyTagline = "Criando com propósito";
		sections = [
			{ id: "sobre", title: "Sobre Mim", icon: "👋",
				items: [
					{ title: "Minha Jornada", desc: "Mais de X anos transformando ideias em realidade. Comecei com [início] e hoje atuo com [foco atual], sempre buscando excelência e inovação." },
					{ title: "O Que Faço", desc: "Especialista em [habilidade 1], [habilidade 2] e [habilidade 3]. Ajudo empresas e profissionais a [resultado que você entrega]." },
					{ title: "Valores", desc: "Qualidade acima de quantidade • Comunicação transparente • Entrega no prazo • Aprendizado contínuo" }
				]
			},
			{ id: "projetos", title: "Projetos em Destaque", icon: "💼",
				items: [
					{ title: "Projeto Alpha", desc: "Descrição do projeto, tecnologias usadas, resultados alcançados. Link para demo/código." },
					{ title: "Projeto Beta", desc: "Descrição do projeto, tecnologias usadas, resultados alcançados. Link para demo/código." },
					{ title: "Projeto Gamma", desc: "Descrição do projeto, tecnologias usadas, resultados alcançados. Link para demo/código." },
					{ title: "Projeto Delta", desc: "Descrição do projeto, tecnologias usadas, resultados alcançados. Link para demo/código." }
				]
			},
			{ id: "skills", title: "Habilidades & Ferramentas", icon: "🛠️",
				items: [
					{ title: "Frontend", desc: "React, Vue, TypeScript, Tailwind, Next.js, Testing Library" },
					{ title: "Backend", desc: "Node.js, Python, PostgreSQL, Redis, Docker, AWS" },
					{ title: "Design", desc: "Figma, Design Systems, Prototyping, Acessibilidade" },
					{ title: "Outros", desc: "Git, CI/CD, Agile, Code Review, Mentoring, Technical Writing" }
				]
			},
			{ id: "contato", title: "Vamos Conversar?", icon: "☕",
				items: [
					{ title: "E-mail", desc: "seu@email.com\nRespondo em até 24h" },
					{ title: "LinkedIn", desc: "linkedin.com/in/seuusuario\nConecte-se comigo" },
					{ title: "GitHub", desc: "github.com/seuusuario\nProjetos open source" },
					{ title: "Calendly", desc: "cal.com/seuusuario\nCall de 15min grátis" }
				]
			}
		];
	} else {
		// Generic business site
		sections = [
			{ id: "servicos", title: "Serviços", icon: "✨",
				items: [
					{ title: "Serviço 1", desc: "Descrição detalhada do primeiro serviço oferecido." },
					{ title: "Serviço 2", desc: "Descrição detalhada do segundo serviço oferecido." },
					{ title: "Serviço 3", desc: "Descrição detalhada do terceiro serviço oferecido." },
					{ title: "Serviço 4", desc: "Descrição detalhada do quarto serviço oferecido." }
				]
			},
			{ id: "sobre", title: "Sobre Nós", icon: "🏢",
				items: [
					{ title: "Missão", desc: "Nossa missão é entregar excelência em cada projeto." },
					{ title: "Visão", desc: "Ser referência de qualidade e inovação no mercado." },
					{ title: "Valores", desc: "Ética, transparência, inovação, foco no cliente." }
				]
			},
			{ id: "diferenciais", title: "Diferenciais", icon: "🎯",
				items: [
					{ title: "Qualidade Superior", desc: "Padrão de excelência em cada entrega." },
					{ title: "Atendimento Personalizado", desc: "Entendemos suas necessidades únicas." },
					{ title: "Inovação Constante", desc: "Sempre atualizados com as melhores práticas." },
					{ title: "Resultados Comprovados", desc: "Cases de sucesso e clientes satisfeitos." }
				]
			},
			{ id: "contato", title: "Contato", icon: "📞",
				items: [
					{ title: "Endereço", desc: "Sua Cidade, Estado\nCEP 00000-000" },
					{ title: "Telefone", desc: "(00) 0000-0000\nWhatsApp: (00) 90000-0000" },
					{ title: "E-mail", desc: "contato@suaempresa.com\nSeg-Sex 9h-18h" }
				]
			}
		];
	}

	// Generate CSS
	const css = `:root {
  --primary: ${primary};
  --primary-light: ${adjustColor(primary, 30)};
  --primary-dark: ${adjustColor(primary, -30)};
  --secondary: ${secondary};
  --secondary-light: ${adjustColor(secondary, 30)};
  --accent: ${accent};
  --accent-light: ${adjustColor(accent, 30)};
  --ink: #0f172a;
  --ink-light: #334155;
  --muted: #64748b;
  --muted-light: #94a3b8;
  --bg: #f8fafc;
  --bg-alt: #f1f5f9;
  --card: #ffffff;
  --card-hover: #f8fafc;
  --border: #e2e8f0;
  --border-light: #f1f5f9;
  --shadow-sm: 0 1px 2px rgba(15,23,42,.05);
  --shadow: 0 4px 12px rgba(15,23,42,.08);
  --shadow-md: 0 8px 24px rgba(15,23,42,.1);
  --shadow-lg: 0 20px 40px rgba(15,23,42,.12);
  --shadow-xl: 0 32px 64px rgba(15,23,42,.15);
  --radius: 16px;
  --radius-lg: 24px;
  --radius-full: 999px;
  --transition: all .3s cubic-bezier(.4,0,.2,1);
  --font-sans: ${fontBody};
  --font-display: ${fontDisplay};
}

*, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }
html { scroll-behavior: smooth; -webkit-text-size-adjust: 100%; }
body {
  font-family: var(--font-sans);
  background: var(--bg);
  color: var(--ink);
  line-height: 1.7;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}
::selection { background: var(--primary-light); color: #fff; }

h1, h2, h3, h4, h5, h6 { font-family: var(--font-display); color: var(--ink); line-height: 1.15; font-weight: 800; letter-spacing: -0.025em; }
h1 { font-size: clamp(2.5rem, 6vw, 4rem); background: linear-gradient(135deg, var(--primary), var(--secondary)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; margin-bottom: 1.25rem; letter-spacing: -0.03em; }
h2 { font-size: clamp(1.75rem, 4vw, 2.5rem); margin-bottom: 1rem; }
h3 { font-size: clamp(1.25rem, 2.5vw, 1.5rem); margin-bottom: .75rem; }
p { color: var(--ink-light); margin-bottom: 1rem; font-size: 1.0625rem; }
.lead { font-size: 1.25rem; color: var(--muted); font-weight: 400; max-width: 720px; margin: 0 auto 2rem; }

a { color: var(--primary); text-decoration: none; transition: color .2s; }
a:hover { color: var(--primary-dark); text-decoration: underline; }

.btn, button, [class*="btn"], [class*="button"], [class*="cta"] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .75rem;
  cursor: pointer;
  border: none;
  border-radius: var(--radius-full);
  padding: 14px 32px;
  font-size: 1rem;
  font-weight: 700;
  font-family: var(--font-sans);
  color: #fff;
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  box-shadow: var(--shadow);
  transition: var(--transition);
  white-space: nowrap;
}
.btn:hover, button:hover, [class*="btn"]:hover, [class*="button"]:hover, [class*="cta"]:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-lg);
  background: linear-gradient(135deg, var(--primary-dark), var(--primary));
  text-decoration: none;
  color: #fff;
}
.btn:active, button:active { transform: translateY(0); box-shadow: var(--shadow-sm); }
.btn-secondary { background: linear-gradient(135deg, var(--secondary), var(--secondary-light)); box-shadow: 0 8px 24px rgba(16,185,129,.3); }
.btn-secondary:hover { background: linear-gradient(135deg, var(--secondary-light), var(--secondary)); box-shadow: 0 12px 32px rgba(16,185,129,.45); }
.btn-outline { background: transparent; border: 2px solid var(--primary); color: var(--primary); box-shadow: none; }
.btn-outline:hover { background: var(--primary); color: #fff; border-color: var(--primary); }
.btn-accent { background: linear-gradient(135deg, var(--accent), #f97316); box-shadow: 0 8px 24px rgba(245,158,11,.3); }
.btn-accent:hover { background: linear-gradient(135deg, #f97316, var(--accent)); box-shadow: 0 12px 32px rgba(245,158,11,.45); }
.btn-lg { padding: 18px 40px; font-size: 1.125rem; }
.btn-sm { padding: 10px 22px; font-size: .875rem; }

:focus-visible { outline: 3px solid var(--primary-light); outline-offset: 3px; border-radius: 4px; }

img, video, picture { max-width: 100%; height: auto; display: block; }
img { border-radius: var(--radius); object-fit: cover; }
figure { margin: 2rem auto; text-align: center; max-width: 100%; }
figcaption { font-size: .875rem; color: var(--muted); margin-top: .75rem; }

.container, .wrapper, .inner, [class*="container"] {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 24px;
  width: 100%;
}

section, .section { padding: 100px 24px; }
section + section { border-top: 1px solid var(--border-light); }

.card, [class*="card"] {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 32px;
  box-shadow: var(--shadow);
  transition: var(--transition);
}
.card:hover, [class*="card"]:hover {
  transform: translateY(-8px);
  box-shadow: var(--shadow-xl);
  border-color: var(--primary-light);
}

nav, header, .navbar, .menu, [class*="nav"] {
  background: rgba(255,255,255,.92);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 100;
}
nav a, header a, .navbar a {
  font-weight: 600;
  padding: 10px 18px;
  border-radius: var(--radius);
  transition: all .2s;
  color: var(--ink);
}
nav a:hover, header a:hover, .navbar a:hover {
  background: var(--bg-alt);
  color: var(--primary);
  text-decoration: none;
}

.hero, [class*="hero"] {
  display: grid;
  place-items: center;
  text-align: center;
  min-height: 85vh;
  padding: 80px 24px;
  background:
    radial-gradient(ellipse 70% 50% at 50% 0%, ${hexToRgba(primary, 0.12)}, transparent 70%),
    radial-gradient(ellipse 60% 40% at 80% 100%, ${hexToRgba(secondary, 0.08)}, transparent 60%),
    linear-gradient(180deg, #fdfdff 0%, var(--bg) 100%);
}
.hero .container { position: relative; z-index: 1; }
.hero .lead { color: var(--muted); max-width: 720px; margin: 1.5rem auto 2.5rem; }
.hero .btn-group { display: flex; gap: 1rem; justify-content: center; flex-wrap: wrap; margin-top: .5rem; }

.grid { display: grid; gap: 28px; }
.grid-2 { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
.grid-3 { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
.grid-4 { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }

.badge, [class*="badge"] {
  display: inline-flex;
  align-items: center;
  gap: .5rem;
  padding: .5rem 1rem;
  font-size: .75rem;
  font-weight: 700;
  letter-spacing: .05em;
  text-transform: uppercase;
  border-radius: var(--radius-full);
  background: linear-gradient(135deg, var(--primary), var(--primary-dark));
  color: #fff;
  box-shadow: var(--shadow-sm);
}

.stat { text-align: center; padding: 1.5rem; }
.stat-value { font-size: clamp(2.5rem, 5vw, 3.5rem); font-weight: 900; background: linear-gradient(135deg, var(--primary), var(--secondary)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; line-height: 1; }
.stat-label { font-size: .875rem; color: var(--muted); text-transform: uppercase; letter-spacing: .05em; margin-top: .5rem; }

input, select, textarea {
  width: 100%;
  padding: 14px 18px;
  font-size: 1rem;
  font-family: var(--font-sans);
  color: var(--ink);
  background: var(--card);
  border: 2px solid var(--border);
  border-radius: var(--radius);
  transition: var(--transition);
}
input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: var(--primary);
  box-shadow: 0 0 0 4px rgba(30,58,138,.12);
}
label { display: block; font-weight: 600; margin-bottom: .5rem; color: var(--ink); }
.form-group { margin-bottom: 1.5rem; }

footer, .footer {
  background: var(--ink);
  color: var(--muted-light);
  padding: 80px 24px 40px;
}
footer a, .footer a { color: var(--muted-light); }
footer a:hover, .footer a:hover { color: #fff; }

@keyframes fadeUp { from { opacity: 0; transform: translateY(32px); } to { opacity: 1; transform: none; } }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes slideInRight { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: .6; } }
@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
.hero, section > *, .card, .stat, nav, footer {
  animation: fadeUp .7s cubic-bezier(.16,1,.3,1) both;
}
section:nth-child(1) * { animation-delay: 0ms; }
section:nth-child(2) * { animation-delay: 80ms; }
section:nth-child(3) * { animation-delay: 160ms; }
section:nth-child(4) * { animation-delay: 240ms; }
section:nth-child(5) * { animation-delay: 320ms; }

.reveal { opacity: 0; transform: translateY(24px); transition: opacity .6s ease, transform .6s ease; }
.reveal.visible { opacity: 1; transform: none; }

.text-center { text-align: center; }
.text-gradient { background: linear-gradient(135deg, var(--primary), var(--secondary)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }

@media (max-width: 1024px) {
  section { padding: 80px 20px; }
  .container { padding: 0 20px; }
  .hero { min-height: 75vh; padding: 60px 20px; }
  h1 { font-size: clamp(2.25rem, 6vw, 3.5rem); }
}
@media (max-width: 768px) {
  section { padding: 64px 16px; }
  .container { padding: 0 16px; }
  .hero { min-height: auto; padding: 72px 16px; }
  .btn, button { padding: 14px 28px; font-size: 1rem; }
  .btn-lg { padding: 16px 32px; font-size: 1rem; }
  .grid { gap: 20px; }
  .grid-2, .grid-3, .grid-4 { grid-template-columns: 1fr; }
  nav, header, .navbar { flex-wrap: wrap; gap: 8px; }
  .hero .btn-group { flex-direction: column; align-items: center; }
  .hero .btn-group .btn { width: 100%; max-width: 320px; }
}
@media (max-width: 480px) {
  h1 { font-size: clamp(1.875rem, 8vw, 2.5rem); }
  h2 { font-size: clamp(1.5rem, 6vw, 2rem); }
  .card, [class*="card"] { padding: 24px; }
  .btn, button { padding: 12px 24px; font-size: .9375rem; }
  .stat-value { font-size: clamp(2rem, 8vw, 2.5rem); }
}

/* Auto-center images */
img { display: block; max-width: 100%; height: auto; }
figure { text-align: center; margin: 2rem auto; max-width: 100%; }
figure img { margin: 0 auto; }
[class*="hero"] img, [class*="banner"] img, header img { width: 100%; object-fit: cover; }

/* Responsivo automático */
@media (max-width: 900px) {
  [class*="grid"], [class*="cards"], .row, .features, .services, .team, .gallery, .portfolio, .stats {
    grid-template-columns: repeat(2, 1fr) !important;
  }
  .container, [class*="container"], .wrapper, .wrap, .inner, section, .section {
    padding-left: 20px !important;
    padding-right: 20px !important;
  }
  h1 { font-size: 2.4rem !important; }
  h2 { font-size: 1.8rem !important; }
  nav, header, .navbar, .menu, [class*="nav"] { flex-wrap: wrap !important; gap: 8px !important; }
}
@media (max-width: 600px) {
  [class*="grid"], [class*="cards"], .row, .features, .services, .team, .gallery, .portfolio, .stats {
    grid-template-columns: 1fr !important;
  }
  body { font-size: 16px !important; }
  h1 { font-size: 1.9rem !important; }
  h2 { font-size: 1.45rem !important; }
  h3 { font-size: 1.2rem !important; }
  .container, [class*="container"], .wrapper, .wrap, .inner, section, .section {
    padding-left: 16px !important;
    padding-right: 16px !important;
    width: 100% !important;
  }
  img, video, iframe, table { max-width: 100% !important; height: auto !important; }
  form, [class*="form"] { width: 100% !important; min-width: 0 !important; }
  input, select, textarea, button { max-width: 100% !important; font-size: 16px !important; }
  header, nav, footer, .navbar, .menu, [class*="nav"] {
    flex-direction: column !important;
    align-items: stretch !important;
    text-align: center !important;
    position: static !important;
  }
  .hero, [class*="hero"] { padding: 40px 16px !important; text-align: center !important; }
  [class*="button"], .btn, button { width: auto !important; min-width: 0 !important; }
}
`;

	// Generate HTML
	const navItems = sections.slice(0, 5).map(s => `<a href="#${s.id}">${s.title}</a>`).join('');
	const heroImage = modernImageUrl();

	let sectionsHtml = sections.map((section, idx) => {
		const delay = idx * 80;
		const itemsHtml = section.items.map((item, i) => {
			const itemDelay = delay + i * 60;
			if (section.id === "depoimentos" && item.rating) {
				return `
				<article class="card reveal" style="animation-delay: ${itemDelay}ms">
					<div class="stat" style="text-align: left;">
						<div class="stat-value">${"★".repeat(item.rating)}${"☆".repeat(5 - item.rating)}</div>
					</div>
					<p style="font-style: italic; margin-bottom: 1rem;">"${item.desc}"</p>
					<p style="font-weight: 600; color: var(--ink);">— ${item.title}</p>
				</article>`;
			}
			if (section.id === "equipe" && item.role) {
				return `
				<article class="card reveal text-center" style="animation-delay: ${itemDelay}ms">
					<div style="width: 100px; height: 100px; border-radius: 50%; background: linear-gradient(135deg, var(--primary), var(--secondary)); margin: 0 auto 1.5rem; display: flex; align-items: center; justify-content: center; font-size: 2.5rem; color: #fff;">${item.title.charAt(0)}</div>
					<h3 style="margin-bottom: .25rem;">${item.title}</h3>
					<p style="color: var(--primary); font-weight: 600; margin-bottom: .5rem;">${item.role}</p>
					<p style="font-size: .875rem; color: var(--muted);">${item.desc}</p>
				</article>`;
			}
			if (section.id === "instrutores" && item.role) {
				return `
				<article class="card reveal text-center" style="animation-delay: ${itemDelay}ms">
					<div style="width: 100px; height: 100px; border-radius: 50%; background: linear-gradient(135deg, var(--primary), var(--secondary)); margin: 0 auto 1.5rem; display: flex; align-items: center; justify-content: center; font-size: 2.5rem; color: #fff;">${item.title.charAt(0)}</div>
					<h3 style="margin-bottom: .25rem;">${item.title}</h3>
					<p style="color: var(--primary); font-weight: 600; margin-bottom: .5rem;">${item.role}</p>
					<p style="font-size: .875rem; color: var(--muted);">${item.desc}</p>
				</article>`;
			}
			if (section.id === "chef" && item.role) {
				return `
				<article class="card reveal" style="animation-delay: ${itemDelay}ms; max-width: 700px; margin: 0 auto;">
					<div style="display: grid; grid-template-columns: 120px 1fr; gap: 2rem; align-items: start;">
						<div style="width: 120px; height: 120px; border-radius: 50%; background: linear-gradient(135deg, var(--primary), var(--secondary)); display: flex; align-items: center; justify-content: center; font-size: 3rem; color: #fff;">${item.title.charAt(0)}</div>
						<div>
							<h3 style="margin-bottom: .25rem;">${item.title}</h3>
							<p style="color: var(--primary); font-weight: 600; margin-bottom: 1rem;">${item.role}</p>
							<p>${item.desc}</p>
						</div>
					</div>
				</article>`;
			}
			if (section.id === "cardapio" || section.id === "ambiente" || section.id === "servicos" || section.id === "cursos" || section.id === "portfolio" || section.id === "projetos") {
				return `
				<article class="card reveal" style="animation-delay: ${itemDelay}ms">
					<h3 style="margin-bottom: .5rem;">${item.title}</h3>
					<p>${item.desc}</p>
				</article>`;
			}
			if (section.id === "beneficios" || section.id === "diferenciais" || section.id === "metodologia" || section.id === "processo" || section.id === "sobre" || section.id === "skills") {
				return `
				<article class="card reveal" style="animation-delay: ${itemDelay}ms">
					<h3 style="margin-bottom: .5rem;">${item.title}</h3>
					<p>${item.desc}</p>
				</article>`;
			}
			if (section.id === "contato") {
				return `
				<article class="card reveal" style="animation-delay: ${itemDelay}ms">
					<h3 style="margin-bottom: .5rem;">${item.title}</h3>
					<p style="white-space: pre-line;">${item.desc}</p>
				</article>`;
			}
			return `
			<article class="card reveal" style="animation-delay: ${itemDelay}ms">
				<h3 style="margin-bottom: .5rem;">${item.title}</h3>
				<p>${item.desc}</p>
			</article>`;
		}).join('');

		return `
		<section id="${section.id}" class="section reveal" style="animation-delay: ${delay}ms" aria-labelledby="${section.id}-title">
			<div class="container">
				<header style="text-align: center; margin-bottom: 3rem;">
					<span class="badge">${section.icon} ${section.title}</span>
					<h2 id="${section.id}-title">${section.title}</h2>
				</header>
				<div class="grid grid-3">
					${itemsHtml}
				</div>
			</div>
		</section>`;
	}).join('');

	const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="description" content="${companyName} - ${companyTagline}">
<title>${companyName} | ${companyTagline}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Playfair+Display:wght@400;500;600;700;800;900&family=Space+Grotesk:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<nav class="navbar" role="navigation" aria-label="Navegação principal">
	<div class="container" style="display: flex; align-items: center; justify-content: space-between; height: 72px;">
		<a href="#" class="text-gradient" style="font-size: 1.25rem; font-weight: 800; letter-spacing: -0.02em; text-decoration: none;">${companyName}</a>
		<div style="display: flex; align-items: center; gap: 8px;">
			${navItems}
			<a href="#contato" class="btn btn-sm" style="margin-left: 8px;">${ctaText}</a>
		</div>
	</div>
</nav>

<main>
	<section class="hero" aria-labelledby="hero-title">
		<div class="container">
			<h1 id="hero-title">${heroTitle}</h1>
			<p class="lead">${heroSubtitle}</p>
			<div class="btn-group">
				<a href="#contato" class="btn btn-lg">${ctaText}</a>
				<a href="#servicos" class="btn btn-lg btn-outline">${ctaSecondary}</a>
			</div>
			<figure style="margin-top: 3rem; max-width: 900px; border-radius: 24px; overflow: hidden; box-shadow: var(--shadow-xl);">
				<img src="${heroImage}" alt="${companyName} - ${heroTitle}" loading="eager" fetchpriority="high">
			</figure>
		</div>
	</section>

	${sectionsHtml}
</main>

<footer class="footer" role="contentinfo">
	<div class="container">
		<div class="grid grid-4" style="margin-bottom: 3rem;">
			<div>
				<h3 style="color: #fff; margin-bottom: 1rem;">${companyName}</h3>
				<p style="color: var(--muted-light);">${companyTagline}</p>
			</div>
			<div>
				<h4 style="color: #fff; margin-bottom: 1rem;">Links Rápidos</h4>
				<nav style="display: flex; flex-direction: column; gap: .5rem;">
					${sections.slice(0, 5).map(s => `<a href="#${s.id}" style="color: var(--muted-light);">${s.title}</a>`).join('')}
				</nav>
			</div>
			<div>
				<h4 style="color: #fff; margin-bottom: 1rem;">Contato</h4>
				<address style="font-style: normal; color: var(--muted-light); line-height: 2;">
					${sections.find(s => s.id === "contato")?.items.map(i => `<p>${i.title}: ${i.desc.split('\n')[0]}</p>`).join('') || ''}
				</address>
			</div>
			<div>
				<h4 style="color: #fff; margin-bottom: 1rem;">Redes Sociais</h4>
				<div style="display: flex; gap: 1rem;">
					<a href="#" style="width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,.1); display: flex; align-items: center; justify-content: center; color: #fff; transition: var(--transition);" aria-label="Instagram">📷</a>
					<a href="#" style="width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,.1); display: flex; align-items: center; justify-content: center; color: #fff; transition: var(--transition);" aria-label="LinkedIn">💼</a>
					<a href="#" style="width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,.1); display: flex; align-items: center; justify-content: center; color: #fff; transition: var(--transition);" aria-label="WhatsApp">💬</a>
					<a href="#" style="width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,.1); display: flex; align-items: center; justify-content: center; color: #fff; transition: var(--transition);" aria-label="E-mail">✉️</a>
				</div>
			</div>
		</div>
		<div style="border-top: 1px solid rgba(255,255,255,.1); padding-top: 2rem; text-align: center; color: var(--muted-light); font-size: .875rem;">
			<p>&copy; ${new Date().getFullYear()} ${companyName}. Todos os direitos reservados.</p>
			<p style="margin-top: .5rem;">Desenvolvido com ❤️ para transformar sua presença digital.</p>
		</div>
	</div>
</footer>

<script>
(function() {
	// Smooth scroll for anchor links
	document.querySelectorAll('a[href^="#"]').forEach(anchor => {
		anchor.addEventListener('click', function(e) {
			const target = document.querySelector(this.getAttribute('href'));
			if (target) {
				e.preventDefault();
				target.scrollIntoView({ behavior: 'smooth', block: 'start' });
				target.focus({ preventScroll: true });
			}
		});
	});

	// Scroll reveal
	const observer = new IntersectionObserver((entries) => {
		entries.forEach(entry => {
			if (entry.isIntersecting) {
				entry.target.classList.add('visible');
				observer.unobserve(entry.target);
			}
		});
	}, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

	document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

	// Navbar scroll effect
	const nav = document.querySelector('.navbar');
	let lastScroll = 0;
	window.addEventListener('scroll', () => {
		const currentScroll = window.pageYOffset;
		if (currentScroll > 100) {
			nav.style.boxShadow = 'var(--shadow-md)';
			nav.style.background = 'rgba(255,255,255,.98)';
		} else {
			nav.style.boxShadow = 'none';
			nav.style.background = 'rgba(255,255,255,.92)';
		}
		lastScroll = currentScroll;
	}, { passive: true });

	// Form handling
	document.querySelectorAll('form').forEach(form => {
		form.addEventListener('submit', (e) => {
			e.preventDefault();
			const btn = form.querySelector('button[type="submit"], .btn');
			const original = btn?.textContent;
			if (btn) {
				btn.textContent = 'Enviando...';
				btn.disabled = true;
			}
			setTimeout(() => {
				alert('Mensagem enviada com sucesso! Entraremos em contato em breve.');
				form.reset();
				if (btn) {
					btn.textContent = original;
					btn.disabled = false;
				}
			}, 1000);
		});
	});

	// Image fallback
	const ph = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="100%" height="100%" fill="#e2e8f0"/><text x="50%" y="50%" fill="#94a3b8" font-family="sans-serif" font-size="26" text-anchor="middle">Imagem</text></svg>');
	document.addEventListener('error', function(e) {
		var t = e.target;
		if (t && t.tagName === 'IMG' && t.src && !t.src.startsWith('data:')) {
			t.src = ph;
		}
	}, true);
})();
</script>
</body>
</html>`;

	return { html, css };
};

// Helper functions for fallback generator
function adjustColor(hex, amount) {
	const usePound = hex[0] === "#";
	const num = parseInt(hex.slice(1), 16);
	let r = (num >> 16) + amount;
	let g = ((num >> 8) & 0x00FF) + amount;
	let b = (num & 0x0000FF) + amount;
	r = Math.max(0, Math.min(255, r));
	g = Math.max(0, Math.min(255, g));
	b = Math.max(0, Math.min(255, b));
	return (usePound ? "#" : "") + (0x1000000 + r * 0x10000 + g * 0x100 + b).toString(16).slice(1);
}

function hexToRgba(hex, alpha) {
	const r = parseInt(hex.slice(1, 3), 16);
	const g = parseInt(hex.slice(3, 5), 16);
	const b = parseInt(hex.slice(5, 7), 16);
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const safeInlineJs = (js) => (js || "").replace(/<\/script/gi, "<\\x3C/script");

function buildPreviewHtml(files, activeFile) {
	try {
		const html =
			(activeFile && activeFile.endsWith(".html") && files[activeFile]) ||
			files["index.html"] ||
			"";
		const css = files["styles.css"] || "";
		const js = safeInlineJs(files["script.js"] || "");

		if (!html && !css && !js) return "";

		// Se já tem HTML completo com tudo inline, retorna direto
		if (
			html &&
			html.includes("<!DOCTYPE") &&
			!css &&
			!js &&
			/<style/i.test(html)
		)
			return injectImgFallback(html);

		// Sempre monta um HTML completo e auto-contido
		const hasHead = /<head[\s>]/i.test(html);
		const hasBody = /<body[\s>]/i.test(html);

		let fullHtml = "";

		if (html && hasHead && hasBody) {
			// HTML estruturado — injeta CSS no head e JS no body
			// uso de função de substituição: conteúdo (js/css) pode conter "$`", "$&" etc.,
			// que o replace com string expandiria e corromperia o preview
			fullHtml = html;
			if (css) {
				if (fullHtml.includes("</head>")) {
					fullHtml = fullHtml.replace(
						"</head>",
						() => `<style>\n${css}\n</style>\n</head>`,
					);
				} else {
					fullHtml = fullHtml.replace(
						"<head",
						() => `<head\n<style>\n${css}\n</style>`,
					);
				}
			}
			if (js) {
				if (fullHtml.includes("</body>")) {
					fullHtml = fullHtml.replace(
						"</body>",
						() => `<script>\n${js}\n</script>\n</body>`,
					);
				} else {
					fullHtml += `\n<script>\n${js}\n</script>`;
				}
			}
		} else if (html) {
			// HTML sem estrutura completa — envolve tudo
			fullHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
${css ? `<style>\n${css}\n</style>` : ""}
</head>
<body>
${html.replace(/<!DOCTYPE[\s\S]*?<body[^>]*>/i, "").replace(/<\/body>[\s\S]*/i, "") || html}
${js ? `<script>\n${js}\n</script>` : ""}
</body>
</html>`;
		} else {
			// Sem HTML — monta do zero
			fullHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
${css ? `<style>\n${css}\n</style>` : ""}
</head>
<body>
${js ? `<script>\n${js}\n</script>` : ""}
</body>
</html>`;
		}

		if (!/<style[\s>]/i.test(fullHtml) && !css) {
			if (fullHtml.includes("</head>")) {
				fullHtml = fullHtml.replace(
					"</head>",
					() => `<style>\n${DEFAULT_CSS}\n</style>\n</head>`,
				);
			} else {
				fullHtml = fullHtml.replace(
					"<head",
					() => `<head\n<style>\n${DEFAULT_CSS}\n</style>`,
				);
			}
		}

		return injectImgFallback(fullHtml);
	} catch {
		return "";
	}
}

class SiteBuilderErrorBoundary extends Component {
	state = { error: null };
	static getDerivedStateFromError(error) {
		return { error };
	}
	render() {
		if (this.state.error) {
			return (
				<div className="p-6 flex flex-col items-center justify-center h-full gap-4 text-center">
					<Code2 className="w-12 h-12 text-red-400" />
					<h2 className="text-lg font-semibold text-red-600">
						Erro no Construtor de Sites
					</h2>
					<p className="text-sm text-muted-foreground max-w-md">
						{String(this.state.error?.message || this.state.error)}
					</p>
					<Button
						variant="outline"
						onClick={() => {
							try {
								localStorage.removeItem(STORAGE_KEY);
							} catch {}
							window.location.reload();
						}}
					>
						Limpar dados e recarregar
					</Button>
				</div>
			);
		}
		return this.props.children;
	}
}

export default function SiteBuilder() {
	const saved = loadState();
	const [messages, setMessages] = useState(saved.messages || []);
	const [input, setInput] = useState("");
	const [sending, setSending] = useState(false);
	const [files, setFiles] = useState(saved.files || {});
	const [activeFile, setActiveFile] = useState(saved.activeFile || "");
	const [mobileTab, setMobileTab] = useState("chat");
	const [provider, setProvider] = useState("opencode");
	const [openCodeModel, setOpenCodeModel] = useState("big-pickle");
	const [ollamaModel, setOllamaModel] = useState("qwen2.5:3b-instruct");
	const [cloneUrl, setCloneUrl] = useState("");
	const [cloning, setCloning] = useState(false);
	const [theme, setTheme] = useState("none");
	const [showCode, setShowCode] = useState(false);
	const [editMode, setEditMode] = useState(false);
	const [selected, setSelected] = useState(null);
	const [editText, setEditText] = useState("");
	const [edited, setEdited] = useState(false);
	const [undoStack, setUndoStack] = useState([]);
	const [publishUrl, setPublishUrl] = useState("");
	const [leftTab, setLeftTab] = useState("chat");
	const [saveWarning, setSaveWarning] = useState(false);
	const frameRef = useRef(null);
	const fileInputRef = useRef(null);
	const chatEndRef = useRef(null);

	useEffect(() => {
		try {
			const payload = JSON.stringify({ messages, files, activeFile });
			if (payload.length > 3500000) {
				setSaveWarning(true);
			} else {
				localStorage.setItem(STORAGE_KEY, payload);
				setSaveWarning(false);
			}
		} catch {
			setSaveWarning(true);
		}
	}, [messages, files, activeFile]);

	useEffect(() => {
		try {
			chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
		} catch {}
	}, [messages]);

	useEffect(() => {
		try {
			if (activeFile && files[activeFile] !== undefined) return;
			const keys = Object.keys(files);
			if (keys.length > 0) setActiveFile(keys[0]);
		} catch {}
	}, [files]);

	const fileList = Object.keys(files);
	const htmlPages = fileList.filter((f) => f.endsWith(".html"));
	const previewHtmlRaw = buildPreviewHtml(files, activeFile);

	const injectEditor = (html) => {
		if (!html) return html;
		const script = `<script>window.__keEdit=true;(function(){
  var s=document.createElement('style');
  s.textContent='.ke-edit-sel{outline:3px solid #2563eb !important;outline-offset:2px;border-radius:4px;cursor:pointer;} .ke-edit-sel:hover{outline-color:#7c3aed !important;}';
  document.head.appendChild(s);
  document.addEventListener('click', function(e){
    if(!window.__keEdit) return;
    e.preventDefault(); e.stopPropagation();
    var old=document.querySelector('.ke-edit-sel');
    if(old){ try{old.removeAttribute('contenteditable');}catch(_){}
      if(old.tagName==='A'){ try{old.removeAttribute('href');}catch(_){} }
      old.classList.remove('ke-edit-sel'); }
    var el=e.target;
    if(el===document.body||el===document.documentElement){ window.parent.postMessage({type:'ke-select',tag:'BODY',isImg:false,isBgImg:false},'*'); return; }
    el.classList.add('ke-edit-sel');
    el.setAttribute('contenteditable','true');
    try{ el.focus(); }catch(_){}
    var isIn=el.tagName==='INPUT'||el.tagName==='TEXTAREA'||el.tagName==='SELECT';
    var cs=window.getComputedStyle(el);
    window.parent.postMessage({type:'ke-select',tag:el.tagName,isImg:el.tagName==='IMG',isInput:isIn,isBgImg:!!(cs&&/url(/.test(cs.backgroundImage||'')),text:(isIn?(el.value||''):(el.textContent||''))},'*');
  }, true);
  document.addEventListener('input', function(){ if(window.__keEdit) window.parent.postMessage({type:'ke-change'},'*'); });
  document.addEventListener('keydown', function(e){ if(e.key==='Escape'){ window.parent.postMessage({type:'ke-esc'},'*'); } });
  window.addEventListener('message', function(e){
    var d=e.data||{};
    if(!d.type||!window.__keEdit) return;
    if(d.type==='ke-add-img'){
      var img=document.createElement('img');
      img.src=d.src||''; img.alt=''; img.style.maxWidth='100%'; img.style.borderRadius='12px';
      var sel=document.querySelector('.ke-edit-sel');
      if(sel&&sel.tagName!=='BODY'&&sel.tagName!=='HTML'){ sel.parentNode.insertBefore(img, sel.nextSibling); }
      else { var t=document.body.firstChild; document.body.insertBefore(img, t); }
      window.parent.postMessage({type:'ke-change'},'*');
    }
    if(d.type==='ke-set-img'){
      var cur=document.querySelector('.ke-edit-sel');
      var el=(cur&&cur.tagName==='IMG')?cur:null;
      if(!el&&cur){ el={_bg:cur}; }
      if(!el){ var imgs=document.querySelectorAll('img'); if(imgs.length) el=imgs[Math.floor(Math.random()*imgs.length)]; }
      if(el){ if(el._bg){ el._bg.style.backgroundImage="url('"+(d.src||'')+"')"; } else { el.src=d.src||el.src; el.removeAttribute('srcset'); } window.parent.postMessage({type:'ke-change'},'*'); }
    }
  });
  // Notify parent that editor is ready
  window.parent.postMessage({type:'ke-ready'},'*');
})();</script>`;
		return html.replace(/<\/body>/i, () => script + "\n</body>");
	};

	const previewHtml = editMode ? injectEditor(previewHtmlRaw) : previewHtmlRaw;

	useEffect(() => {
		const handler = (e) => {
			const d = e.data;
			if (!d || typeof d !== "object" || !d.type) return;
			if (d.type === "ke-select") {
				setSelected({
					tag: d.tag,
					isImg: !!d.isImg,
					isInput: !!d.isInput,
					isBgImg: !!d.isBgImg,
					text: d.text || "",
				});
				setEditText(d.text || "");
			}
			if (d.type === "ke-change") setEdited(true);
			if (d.type === "ke-esc") setSelected(null);
			if (d.type === "ke-ready") {
				// Editor is ready in iframe
				console.log("[SiteBuilder] Editor ready in iframe");
			}
		};
		window.addEventListener("message", handler);
		return () => window.removeEventListener("message", handler);
	}, []);

	const snapshotForUndo = () => {
		try {
			const doc = frameRef.current?.contentDocument;
			if (doc)
				setUndoStack((s) => [
					...s.slice(-19),
					"<!DOCTYPE html>\n" + doc.documentElement.outerHTML,
				]);
		} catch {}
	};

	const withSelected = (fn) => {
		const frame = frameRef.current;
		const doc = frame?.contentDocument;
		const el = doc?.querySelector(".ke-edit-sel");
		if (!el) {
			toast.error("Clique em um elemento do site primeiro");
			return null;
		}
		fn(el, doc);
		setEdited(true);
		return el;
	};

	const toolText = (value) => {
		const v = String(value || "");
		if (!selected) {
			toast.error("Clique em um elemento do site primeiro");
			return;
		}
		snapshotForUndo();
		withSelected((el) => {
			if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") el.value = v;
			else el.textContent = v;
		});
	};

	const toolImage = (file) => {
		if (!file) return;
		snapshotForUndo();
		withSelected((el) => {
			const r = new FileReader();
			r.onload = () => {
				if (selected?.isBgImg && el.tagName !== "IMG")
					el.style.backgroundImage = `url("${r.result}")`;
				else el.src = r.result;
			};
			r.readAsDataURL(file);
		});
	};

	const postEditMsg = (type, extra) => {
		try {
			frameRef.current?.contentWindow?.postMessage({ type, ...extra }, "*");
		} catch {}
	};

	const toolAddImage = () => {
		snapshotForUndo();
		postEditMsg("ke-add-img", { src: modernImageUrl() });
		setEdited(true);
		toast.success("Imagem moderna adicionada — clique em Salvar alterações");
	};

	const toolRandomImage = () => {
		snapshotForUndo();
		postEditMsg("ke-set-img", { src: modernImageUrl() });
		setEdited(true);
		toast.success("Imagem moderna aplicada — clique em Salvar alterações");
	};

	const toolBgColor = (color) =>
		snapshotForUndo() ||
		withSelected((el) => {
			el.style.backgroundColor = color;
		});
	const toolTextColor = (color) =>
		snapshotForUndo() ||
		withSelected((el) => {
			el.style.color = color;
		});
	const toolFontDelta = (d) =>
		snapshotForUndo() ||
		withSelected((el) => {
			const cur = parseFloat(getComputedStyle(el).fontSize) || 16;
			el.style.fontSize = `${Math.max(8, cur + d)}px`;
		});
	const toolBold = () =>
		snapshotForUndo() ||
		withSelected((el) => {
			el.style.fontWeight =
				el.style.fontWeight === "bold" || el.style.fontWeight === "700"
					? "normal"
					: "bold";
		});
	const toolItalic = () =>
		snapshotForUndo() ||
		withSelected((el) => {
			el.style.fontStyle =
				el.style.fontStyle === "italic" ? "normal" : "italic";
		});
	const toolAlign = (a) =>
		snapshotForUndo() ||
		withSelected((el) => {
			el.style.textAlign = a;
		});
	const toolPadDelta = (d) =>
		snapshotForUndo() ||
		withSelected((el) => {
			const cur = parseFloat(getComputedStyle(el).paddingTop) || 0;
			const next = Math.max(0, cur + d);
			el.style.padding = `${next}px`;
		});
	const toolHide = () =>
		snapshotForUndo() ||
		withSelected((el) => {
			el.style.display = "none";
		});
	const toolRemove = () =>
		snapshotForUndo() ||
		withSelected((el) => {
			el.remove();
			setSelected(null);
		});
	const toolClearStyle = () =>
		snapshotForUndo() ||
		withSelected((el) => {
			el.removeAttribute("style");
		});

	const toolUndo = () => {
		setUndoStack((s) => {
			if (s.length === 0) return s;
			const prev = s[s.length - 1];
			setFiles((f) => ({ ...f, "index.html": prev }));
			setEdited(false);
			setSelected(null);
			return s.slice(0, -1);
		});
	};

	const saveEdits = () => {
		const frame = frameRef.current;
		if (!frame) return;
		try {
			const doc = frame.contentDocument;
			if (!doc) throw new Error("documento indisponível");
			const html = "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
			setFiles((prev) => ({ ...prev, "index.html": html }));
			setEdited(false);
			toast.success("Alterações salvas no projeto");
		} catch (e) {
			toast.error("Erro ao salvar: " + (e?.message || e));
		}
	};

	const downloadPage = () => {
		if (!previewHtmlRaw) {
			toast.error("Nada para baixar");
			return;
		}
		const blob = new Blob([previewHtmlRaw], { type: "text/html" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = "meu-site.html";
		a.click();
		URL.revokeObjectURL(url);
		toast.success("Página baixada (meu-site.html)");
	};

	const publishSite = async () => {
		if (!previewHtmlRaw) {
			toast.error("Nada para publicar");
			return;
		}
		try {
			const name =
				(cloneUrl.split("/").filter(Boolean).pop() || "meu-site")
					.toLowerCase()
					.replace(/[^a-z0-9-]/g, "-")
					.replace(/-+/g, "-")
					.slice(0, 30) || "meu-site";
			const { data, error } = await supabase.functions.invoke("publish-site", {
				body: { html: previewHtmlRaw, name },
			});
			if (error) throw new Error(error.message);
			setPublishUrl(data.url);
			toast.success("Site publicado!");
		} catch (e) {
			toast.error("Erro ao publicar: " + (e?.message || e));
		}
	};
	const applyTheme = (themeId) => {
		setTheme(themeId);
		const t = THEMES.find((x) => x.id === themeId);
		setFiles((prev) => {
			const merged = { ...prev };
			const base = stripThemeBlock(merged["styles.css"]);
			if (t && t.css) {
				merged["styles.css"] =
					(base ? base + "\n\n" : "") + `/* TEMA: ${t.label} */\n` + t.css;
			} else {
				merged["styles.css"] = base;
			}
			if (!merged["index.html"]) {
				merged["index.html"] =
					'<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n<title>Meu Site</title>\n</head>\n<body>\n</body>\n</html>';
			}
			return merged;
		});
		toast.success(t && t.css ? `Tema ${t.label} aplicado` : "Tema removido");
	};

	const cloneViaRadar = async (target) => {
		toast.info("Buscando site de referência e copiando design...");
		const brief = await fetchDesignRef(
			String(target)
				.replace(/^https?:\/\//, "")
				.split("/")[0] + " website profissional moderno",
		);
		const refBlock = brief ? brief + "\n\n" : "";
		const fullPrompt =
			refBlock +
			"PEDIDO DO CLIENTE: CLONE O SITE " +
			target +
			" de forma IDÊNTICA. Copie EXATAMENTE: estrutura HTML, layout, cores, fontes, seções, textos, botões, navegação, imagens, footer — tudo fiel ao original. Não crie um site novo. Copie o site referenciado.\n\nGere o site COMPLETO no formato:\n\n### index.html\n```html\n...\n```\n\n### styles.css\n```css\n...\n```\n\n### script.js\n```js\n...\n```\n\nHTML completo com <!DOCTYPE html>, CSS completo, JS funcional. Não omita nada. Sem texto corrido.";
		const { newFiles } = await generateFilesWithRetry([
			{ role: "user", content: fullPrompt },
		]);
		if (Object.keys(newFiles).length === 0 || !newFiles["index.html"]) {
			throw new Error(
				"Não foi possível clonar nem gerar a partir do modelo do nicho",
			);
		}
		const built = { ...files };
		for (const [k, v] of Object.entries(newFiles))
			if (typeof v === "string") built[k] = postProcessFile(k, v);
		commitGenerated(built, "Site gerado do nicho");
		toast.success(
			`Clone via radar: gerado a partir do modelo do nicho de ${target}`,
		);
	};

	const cloneSite = async () => {
		const url = cloneUrl.trim();
		if (!url) {
			toast.error("Cole a URL do site que deseja clonar");
			return;
		}
		setCloning(true);
		try {
			let data = null;
			try {
				const crawl = await supabase.functions.invoke("fetch-site", {
					body: { url, crawl: true },
				});
				if (crawl.data?.scraped && crawl.data?.pages?.length) data = crawl.data;
			} catch (_) {}
			if (!data) {
				try {
					const single = await supabase.functions.invoke("fetch-site", {
						body: { url, crawl: false },
					});
					if (single.data?.scraped) data = single.data;
				} catch (_) {}
			}
			if (!data) {
				await cloneViaRadar(url);
				return;
			}
			const origin = data.origin || new URL(data.url || url).origin;

			// Fetch external CSS files referenced in the HTML
			const fetchExternalCss = async (htmlContent) => {
				const cssUrls = [
					...htmlContent.matchAll(/href=["']([^"']+\.css[^"']*)["']/gi),
				]
					.map((m) => m[1])
					.filter((u) => u.startsWith("http") || u.startsWith("/"));
				let allCss = "";
				for (const cssUrl of cssUrls) {
					try {
						const fullUrl = cssUrl.startsWith("http")
							? cssUrl
							: origin + cssUrl;
						const resp = await fetch(fullUrl);
						if (resp.ok) {
							const text = await resp.text();
							allCss += "\n/* Fetched from: " + fullUrl + " */\n" + text;
						}
					} catch (_) {}
				}
				return allCss;
			};

			// Fetch Google Fonts referenced in the HTML
			const fetchGoogleFonts = (htmlContent) => {
				const fontUrls = [
					...htmlContent.matchAll(
						/href=["'](https:\/\/fonts\.googleapis\.com[^"']*)["']/gi,
					),
				].map((m) => m[1]);
				return fontUrls
					.map((u) => `<link rel="stylesheet" href="${u}">`)
					.join("\n");
			};

			// Extract CSS variables from HTML inline styles
			const extractCssVars = (htmlContent) => {
				const vars = {};
				const varMatches = [
					...htmlContent.matchAll(/--([a-zA-Z0-9_-]+)\s*:\s*([^;]+)/gi),
				];
				for (const m of varMatches) {
					if (!vars[m[1]]) vars[m[1]] = m[2].trim();
				}
				return vars;
			};

			// Process a single page HTML
			const processPageHtml = async (pageHtml, pageOrigin) => {
				let inlineCss = "";
				const styleMatches = [
					...pageHtml.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi),
				];
				inlineCss = styleMatches
					.map((m) => m[1].trim())
					.filter(Boolean)
					.join("\n");

				const externalCss = await fetchExternalCss(pageHtml);
				const googleFonts = fetchGoogleFonts(pageHtml);
				const cssVars = extractCssVars(pageHtml);

				let cssVarRoot = "";
				if (Object.keys(cssVars).length > 0) {
					cssVarRoot =
						":root {\n" +
						Object.entries(cssVars)
							.map(([k, v]) => `  --${k}: ${v};`)
							.join("\n") +
						"\n}\n";
				}

				const allCss = [cssVarRoot, inlineCss, externalCss]
					.filter(Boolean)
					.join("\n\n");

				let cleanHtml = pageHtml;
				for (const m of styleMatches) cleanHtml = cleanHtml.replace(m[0], "");

				cleanHtml = cleanHtml.replace(
					/<link[^>]*href=["'][^"']*\.css[^"']*["'][^>]*\/?>/gi,
					"",
				);

				cleanHtml = cleanHtml.replace(
					/<link[^>]*href=["']https:\/\/fonts\.googleapis\.com[^"']*["'][^>]*\/?>/gi,
					"",
				);

				const headInjection = [
					googleFonts,
					allCss ? `<style>\n${allCss}\n</style>` : "",
				]
					.filter(Boolean)
					.join("\n");

				if (/<head[\s>]/i.test(cleanHtml)) {
					cleanHtml = cleanHtml.replace(
						/<head([^>]*)>/i,
						`<head$1>\n${headInjection}`,
					);
				}

				// Remove scripts that won't work locally
				cleanHtml = cleanHtml.replace(
					/<script[^>]*src=["'][^"']*\/assets\/[^"']*["'][^>]*><\/script>/gi,
					"",
				);
				cleanHtml = cleanHtml.replace(
					/<script[^>]*src=["'][^"']*\/~[a-z]+\.js[^"']*["'][^>]*><\/script>/gi,
					"",
				);
				cleanHtml = cleanHtml.replace(
					/<script[^>]*type="module"[^>]*><\/script>/gi,
					"",
				);

				// Rewrite image paths to absolute URLs
				cleanHtml = cleanHtml.replace(
					/(src|href)=["'](\/__[^"']+)["']/gi,
					(m, attr, path) => `${attr}="${pageOrigin}${path}"`,
				);

				// Ensure viewport meta
				if (!/<meta[^>]*viewport/i.test(cleanHtml)) {
					cleanHtml = cleanHtml.replace(
						/<head([^>]*)>/i,
						'<head$1>\n<meta name="viewport" content="width=device-width, initial-scale=1.0">',
					);
				}

				// Extract inline JS
				const scriptMatches = [
					...(pageHtml || "").matchAll(
						/<script(?:\s[^>]*)?>([^<]*(?:<(?!\/script>)[^<]*)*)<\/script>/gi,
					),
				];
				const inlineJs = scriptMatches
					.map((m) => m[1].trim())
					.filter(
						(j) =>
							j.length > 20 && !j.includes("gtag") && !j.includes("analytics"),
					)
					.join("\n\n");

				return { cleanHtml, allCss, inlineJs };
			};

			// Process main page (first page)
			const mainPage = data.pages[0] || { html: "", css: "", js: "" };
			const { cleanHtml: mainHtml, allCss: mainCss, inlineJs: mainJs } =
				await processPageHtml(mainPage.html || "", origin);

			// Clone IDENTICO: usar HTML original diretamente
			const fallbackFiles = { ...files };
			fallbackFiles["index.html"] = mainHtml;
			if (mainCss) fallbackFiles["styles.css"] = mainCss;
			if (mainJs) fallbackFiles["script.js"] = mainJs;

			// Process additional pages if available (multi-page site support)
			const additionalPages = data.pages.slice(1);
			if (additionalPages.length > 0) {
				toast.info(`Processando ${additionalPages.length} páginas adicionais...`);
				for (const page of additionalPages) {
					if (!page.html || page.html.length < 100) continue;
					try {
						const pagePath = page.path || "/";
						const safePath = pagePath.replace(/^\//, "").replace(/\//g, "-") || "page";
						const fileName = safePath.endsWith(".html") ? safePath : `${safePath}.html`;

						const { cleanHtml, allCss, inlineJs } = await processPageHtml(page.html, origin);

						fallbackFiles[fileName] = cleanHtml;
						if (allCss && !fallbackFiles[`${safePath}.css`]) {
							fallbackFiles[`${safePath}.css`] = allCss;
						}
						if (inlineJs) {
							fallbackFiles[`${safePath}.js`] = inlineJs;
						}
					} catch (pageError) {
						console.warn("Erro ao processar página:", page.path, pageError);
					}
				}
			}

			// Incluir siteMap (topicos/secoes) como referencia
			if (data.siteMap && data.siteMap.length > 0) {
				const topicSummary = data.siteMap
					.map((p) => {
						const title = p.title || p.path;
						const headings = (p.headings || [])
							.map((h) => `${h.tag}: ${h.text}`)
							.join(", ");
						const sections = (p.sections || []).join(", ");
						return `${title} | ${headings} | Seções: ${sections}`;
					})
					.join("\n");
				fallbackFiles["site-topics.md"] =
					`# Tópicos e Seções do Site Clonado\n\n${topicSummary}`;

				// Also save sitemap as JSON for programmatic access
				fallbackFiles["sitemap.json"] = JSON.stringify(data.siteMap, null, 2);
			}

			// Add metadata about the clone
			fallbackFiles["clone-meta.json"] = JSON.stringify({
				sourceUrl: data.url || url,
				origin: data.origin || origin,
				clonedAt: new Date().toISOString(),
				totalPages: data.pages?.length || 1,
				pages: data.pages?.map(p => ({ path: p.path, url: p.url, title: p.title })) || [],
				truncated: data.truncated || false,
			}, null, 2);

			const built = { ...fallbackFiles };
			for (const [k, v] of Object.entries(built))
				if (typeof v === "string") built[k] = postProcessFile(k, v);
			commitGenerated(built, "Clone identico");

			const pageCount = data.pages?.length || 1;
			const topicCount = (data.siteMap || []).reduce((a, p) => a + (p.headings?.length || 0), 0);
			toast.success(
				`Clone completo de ${data.url || url} — ${pageCount} página(s), ${topicCount} tópicos preservados${data.truncated ? " (truncado)" : ""}`,
			);
		} catch (e) {
			toast.error("Erro ao clonar: " + (e?.message || e));
		} finally {
			setCloning(false);
		}
	};

	const RETRY_HINT =
		"ATENÇÃO: sua resposta anterior não trouxe os arquivos completos (faltou o index.html com o HTML inteiro da página). Agora responda APENAS com o site completo no formato obrigatório: ### index.html (HTML completo com <!DOCTYPE html>) seguido do bloco de código, depois ### styles.css e ### script.js. Não escreva explicações nem texto corrido.";

	const generateFilesWithRetry = async (messages) => {
		let aiText = await callWithFallback(messages);
		let newFiles = parseFilesFromCode(aiText);
		let attempts = 1;
		while (
			attempts < 2 &&
			(!newFiles["index.html"] || Object.keys(newFiles).length === 0)
		) {
			attempts++;
			aiText = await callWithFallback(
				messages.concat([{ role: "user", content: RETRY_HINT }]),
			);
			newFiles = parseFilesFromCode(aiText);
		}
		return { aiText, newFiles };
	};

	const fidelityCheck = async (builtFiles, brief) => {
		if (!brief || Object.keys(builtFiles).length === 0) return null;
		const current = Object.entries(builtFiles)
			.map(([k, v]) => `=== ${k} ===\n${v}`)
			.join("\n\n");
		if (current.length > 26000) return null;
		const prompt = `REFERÊNCIA DE FIDELIDADE (modelo conceituado):\n${brief.slice(0, 2500)}\n\nSITE GERADO (compare item por item com a referência):\n${current}\n\nREVISÃO DE FIDELIDADE — compare e corrija TODAS as diferenças: 1) cores exatas da paleta da referência, 2) fontes, 3) ordem e estrutura das seções, 4) textos dos botões/CTAs, 5) cantos arredondados e espaçamentos, 6) temas das imagens, 7) responsividade mobile. REESCREVA os arquivos completos corrigidos no formato obrigatório:\n### index.html\n\`\`\`html\n...\n\`\`\`\n### styles.css\n\`\`\`css\n...\n\`\`\`\n### script.js\n\`\`\`js\n...\n\`\`\`\nSem texto corrido.`;
		try {
			const { newFiles } = await generateFilesWithRetry([
				{ role: "user", content: prompt },
			]);
			if (Object.keys(newFiles).length === 0 || !newFiles["index.html"])
				return null;
			return newFiles;
		} catch {
			return null;
		}
	};

	const commitGenerated = (final, actionLabel) => {
		setFiles(final);
		const firstNew = Object.keys(final)[0] || "index.html";
		if (firstNew) setActiveFile(firstNew);
		setMessages((prev) => [
			...prev,
			{
				role: "assistant",
				content: friendlySummary(Object.keys(final), actionLabel),
			},
		]);
		toast.success(
			`${Object.keys(final).length} arquivo(s) ${actionLabel.toLowerCase()}`,
		);
	};

	const improveDesign = async () => {
		if (sending) return;
		const current = fileList
			.map((f) => `=== ${f} ===\n${files[f]}`)
			.join("\n\n");
		if (!current) {
			toast.error("Gere ou clone um site primeiro");
			return;
		}
		setSending(true);
		setMessages((prev) => [
			...prev,
			{
				role: "user",
				content:
					"Melhore o design deste site (mais bonito, moderno e expressivo)",
			},
		]);
		try {
			const fullPrompt = `Aqui está o site atual:\n\n${current.slice(0, 18000)}\n\nAgora REESCREVA o site inteiro deixando o design MUITO mais bonito e moderno (nível 2026): navbar com glassmorphism, hero com título em gradiente e CTA, cards arredondados com sombras e hover, paleta de cores harmoniosa, tipografia bold, espaçamentos generosos, animações sutis de fade-in, menu responsivo com hambúrguer no mobile e footer estilizado. Retorne os arquivos completos em blocos:\n### index.html\n\`\`\`html\n...\n\`\`\`\n### styles.css\n\`\`\`css\n...\n\`\`\`\n### script.js\n\`\`\`js\n...\n\`\`\``;
			const { newFiles } = await generateFilesWithRetry([
				{ role: "user", content: fullPrompt },
			]);
			if (Object.keys(newFiles).length === 0)
				throw new Error("Nenhum arquivo reconhecido");
			setFiles((prev) => {
				const merged = { ...prev };
				for (const [k, v] of Object.entries(newFiles))
					if (typeof v === "string") merged[k] = postProcessFile(k, v);
				return merged;
			});
			setActiveFile(Object.keys(newFiles)[0]);
			setMessages((prev) => [
				...prev,
				{
					role: "assistant",
					content: friendlySummary(Object.keys(newFiles), "Design melhorado"),
				},
			]);
			toast.success("Design melhorado!");
		} catch (e) {
			toast.error("Erro ao melhorar: " + (e?.message || e));
		} finally {
			setSending(false);
		}
	};

	const translateSite = async (targetLang) => {
		if (sending) return;
		const current = fileList
			.map((f) => `=== ${f} ===\n${files[f]}`)
			.join("\n\n");
		if (!current) {
			toast.error("Gere ou clone um site primeiro");
			return;
		}
		setSending(true);
		const langLabel =
			targetLang === "en"
				? "inglês"
				: targetLang === "es"
					? "espanhol"
					: "português";
		setMessages((prev) => [
			...prev,
			{ role: "user", content: `Traduza o site para ${langLabel}` },
		]);
		try {
			const fullPrompt = `Traduza TODO o texto visível deste site para ${langLabel}. Regras:\n- NÃO altere NADA no layout, cores, fontes, imagens, classes CSS ou estrutura HTML\n- NÃO remova ou adicione elementos\n- NÃO troque URLs de imagens\n- Altere APENAS os textos visíveis (títulos, parágrafos, botões, menu, footer, alt de imagens)\n- Mantenha textos técnicos (emails, telefones, URLs) no idioma original\n- Responda APENAS com os blocos de código atualizados\n\nSite atual:\n\n${current.slice(0, 20000)}\n\nRetorne os arquivos completos no formato:\n### index.html\n\`\`\`html\n...\n\`\`\`\n### styles.css\n\`\`\`css\n...\n\`\`\`\n### script.js\n\`\`\`js\n...\n\`\`\``;
			const { newFiles } = await generateFilesWithRetry([
				{ role: "user", content: fullPrompt },
			]);
			if (Object.keys(newFiles).length === 0)
				throw new Error("Nenhum arquivo reconhecido");
			setFiles((prev) => {
				const merged = { ...prev };
				for (const [k, v] of Object.entries(newFiles))
					if (typeof v === "string") merged[k] = postProcessFile(k, v);
				return merged;
			});
			setActiveFile(Object.keys(newFiles)[0]);
			setMessages((prev) => [
				...prev,
				{
					role: "assistant",
					content: `Site traduzido para ${langLabel} com sucesso!\n• index.html\n• styles.css\n• script.js\n\nTodo o conteúdo foi revisado e adaptado para ${langLabel}, mantendo a identidade visual profissional. Você pode editar tudo no preview ou solicitar ajustes adicionais.`,
				},
			]);
			toast.success(`Traduzido para ${langLabel}!`);
		} catch (e) {
			toast.error("Erro ao traduzir: " + (e?.message || e));
		} finally {
			setSending(false);
		}
	};

	const isRateLimit = (msg) =>
		/429|rate limit|limite|FreeUsageLimit|Créditos|credits|payment|quota|exceeded|too many|402/i.test(
			msg,
		);

	const callWithFallback = async (messages) => {
		const tryAll = async (primary, primaryLabel, primaryFn) => {
			try {
				return await primaryFn();
			} catch (e) {
				const msg = String(e?.message || e);
				const fallbacks = [
					{
						label: "OpenCode",
						fn: () => callOpenCode(messages, openCodeModel),
					},
					{ label: "llama.cpp", fn: () => callOllama(messages, ollamaModel) },
					{ label: "Emergent", fn: () => callEmergent(messages) },
					{ label: "Claude FCC", fn: () => callClaudeFCC(messages) },
				].filter((f) => f.label !== primaryLabel);
				for (const fb of fallbacks) {
					try {
						toast.info(`${primaryLabel} indisponível — tentando ${fb.label}`);
						return await fb.fn();
					} catch {}
				}
				throw new Error(
					`${primaryLabel}: ${msg} (todos os providers falharam)`,
				);
			}
		};

		if (provider === "opencode")
			return tryAll(provider, "OpenCode", () =>
				callOpenCode(messages, openCodeModel),
			);
		if (provider === "ollama")
			return tryAll(provider, "llama.cpp", () =>
				callOllama(messages, ollamaModel),
			);
		if (provider === "emergent")
			return tryAll(provider, "Emergent", () => callEmergent(messages));
		return tryAll(provider, "Claude FCC", () => callClaudeFCC(messages));
	};

	const fetchDesignRef = async (text) => {
		try {
			const { data, error } = await supabase.functions.invoke(
				"site-referencia",
				{ body: { prompt: String(text || "").slice(0, 300) } },
			);
			if (error || !data?.brief) return "";
			return data.brief;
		} catch {
			return "";
		}
	};

	const isCreateIntent = (text) =>
		/cri(a|e|ar)?\s+(um\s+|o\s+|meu\s+)?(site|landing|p[aá]gina|blog|loja)|f[aá]?a\s+(um\s+|meu\s+)?(site|landing)|gerar?\s+(um\s+)?(site|landing)|site\s+de/i.test(
			text,
		);

	const friendlySummary = (names, action) => {
		const list = names.map((n) => `• ${n}`).join("\n");
		return `✅ ${action} com sucesso:\n${list}\n\nVocê pode editar tudo no preview (toque em qualquer elemento), aplicar temas e trocar imagens na aba Ferramentas, ou pedir novas mudanças aqui no chat.`;
	};

	const send = async () => {
		if (!input.trim() || sending) return;
		const userMsg = input.trim();
		setInput("");
		setMessages((prev) => [...prev, { role: "user", content: userMsg }]);
		setSending(true);

		try {
			const history = messages
				.slice(-20)
				.map((m) => ({ role: m.role, content: m.content }));
			let finalUser = userMsg;
			let brief = "";
			const hasFiles = fileList.length > 0;

			// Se ja existem arquivos, incluir o site atual no prompt para a IA modificar
			if (hasFiles && !isCreateIntent(userMsg)) {
				const currentSite = fileList
					.map((f) => `=== ${f} ===\n${files[f]}`)
					.join("\n\n");
				finalUser = `SITE ATUAL:\n\n${currentSite.slice(0, 18000)}\n\n---\n\nPEDIDO DO CLIENTE: ${userMsg}\n\nIMPORTANTE: Modifique o site acima conforme o pedido. Retorne TODOS os arquivos completos (index.html, styles.css, script.js) com as alteracoes aplicadas. NAO crie um site novo — modifique o existente.`;
			} else if (isCreateIntent(userMsg)) {
				const [refResult] = await Promise.all([
					fetchDesignRef(userMsg),
					Promise.resolve(),
				]);
				brief = refResult;
				if (brief) finalUser = brief + "\n\nPEDIDO DO CLIENTE:\n" + userMsg;
			}

			const aiText = await callWithFallback(
				history.concat([{ role: "user", content: finalUser }]),
			);
			let newFiles = parseFilesFromCode(aiText);
			if (Object.keys(newFiles).length === 0 || !newFiles["index.html"]) {
				const retried = await generateFilesWithRetry(
					history.concat([{ role: "user", content: finalUser }]),
				);
				newFiles = retried.newFiles;
			}
			if (Object.keys(newFiles).length === 0) {
				setMessages((prev) => [
					...prev,
					{ role: "assistant", content: aiText },
				]);
				return;
			}
			const built = { ...files };
			for (const [k, v] of Object.entries(newFiles))
				if (typeof v === "string") built[k] = postProcessFile(k, v);
			commitGenerated(built, hasFiles ? "Site atualizado" : "Site gerado");
		} catch (e) {
			const msg = e?.message || String(e);
			// Try fallback generator when all AI providers fail
			if (msg.includes("non-2xx") || msg.includes("falharam") || msg.includes("402") || msg.includes("429") || msg.includes("rate limit") || msg.includes("quota") || msg.includes("credits") || msg.includes("FreeUsageLimit") || msg.includes("payment")) {
				toast.info("Provedores de IA indisponíveis — gerando site profissional localmente...");
				try {
					const fallback = generateFallbackSite(finalUser);
					const built = { ...files, "index.html": fallback.html, "styles.css": fallback.css };
					for (const [k, v] of Object.entries(built))
						if (typeof v === "string") built[k] = postProcessFile(k, v);
					commitGenerated(built, "Site gerado (fallback local)");
					toast.success("Site profissional gerado localmente!");
				} catch (fallbackErr) {
					toast.error("Erro no fallback: " + (fallbackErr?.message || fallbackErr));
					setMessages((prev) => [
						...prev,
						{ role: "assistant", content: "Erro ao gerar código: " + msg },
					]);
				}
			} else {
				toast.error("Erro: " + msg);
				setMessages((prev) => [
					...prev,
					{ role: "assistant", content: "Erro ao gerar código: " + msg },
				]);
			}
		} finally {
			setSending(false);
		}
	};

	const generateAll = async () => {
		if (sending) return;
		const prompt =
			input.trim() ||
			messages.filter((m) => m.role === "user").slice(-1)[0]?.content;
		const userPrompt =
			prompt ||
			"Crie uma landing page moderna para um escritório de advocacia chamado Kênia Garcia Advocacia, com seções: início, serviços, equipe, contato e um formulário de contato funcional. Responsiva e bonita.";
		setSending(true);
		setMessages((prev) => [
			...prev,
			{ role: "user", content: userPrompt + "\n\n[Gerar Tudo]" },
		]);
		try {
			const brief = await fetchDesignRef(userPrompt);
			const refBlock = brief ? brief + "\n\n" : "";
			const fullPrompt =
				refBlock +
				"PEDIDO DO CLIENTE: " +
				userPrompt +
				"\n\nGere o site COMPLETO e personalizado em blocos. Formato obrigatório:\n\n### index.html\n```html\n...\n```\n\n### styles.css\n```css\n...\n```\n\n### script.js\n```js\n...\n```\n\nInclua sempre HTML completo com <!DOCTYPE html>, CSS completo com design bonito e responsivo, e JS funcional. Não omita nenhum arquivo. Não responda com texto corrido.";
			const { newFiles } = await generateFilesWithRetry([
				{ role: "user", content: fullPrompt },
			]);
			if (Object.keys(newFiles).length === 0) {
				throw new Error("Nenhum arquivo reconhecido na resposta");
			}
			const built = { ...files };
			for (const [k, v] of Object.entries(newFiles))
				if (typeof v === "string") built[k] = postProcessFile(k, v);
			commitGenerated(built, "Tudo gerado");
		} catch (e) {
			const msg = e?.message || String(e);
			// Try fallback generator when all AI providers fail
			if (msg.includes("non-2xx") || msg.includes("falharam") || msg.includes("402") || msg.includes("429") || msg.includes("rate limit") || msg.includes("quota") || msg.includes("credits") || msg.includes("FreeUsageLimit") || msg.includes("payment")) {
				toast.info("Provedores de IA indisponíveis — gerando site profissional localmente...");
				try {
					const fallback = generateFallbackSite(userPrompt);
					const built = { ...files, "index.html": fallback.html, "styles.css": fallback.css };
					for (const [k, v] of Object.entries(built))
						if (typeof v === "string") built[k] = postProcessFile(k, v);
					commitGenerated(built, "Site gerado (fallback local)");
					toast.success("Site profissional gerado localmente!");
				} catch (fallbackErr) {
					toast.error("Erro no fallback: " + (fallbackErr?.message || fallbackErr));
					setMessages((prev) => [
						...prev,
						{ role: "assistant", content: "Erro ao gerar tudo: " + msg },
					]);
				}
			} else {
				toast.error("Erro ao gerar tudo: " + msg);
				setMessages((prev) => [
					...prev,
					{ role: "assistant", content: "Erro ao gerar tudo: " + msg },
				]);
			}
		} finally {
			setSending(false);
		}
	};

	const downloadZip = useCallback(() => {
		if (fileList.length === 0) {
			toast.error("Nenhum arquivo para baixar.");
			return;
		}
		try {
			const content = fileList
				.map((path) => `=== ${path} ===\n${files[path]}`)
				.join("\n\n");
			const blob = new Blob([content], { type: "text/plain" });
			const url = URL.createObjectURL(blob);
			const a = document.createElement("a");
			a.href = url;
			a.download = "meu-site.txt";
			a.click();
			URL.revokeObjectURL(url);
			toast.success("Download iniciado");
		} catch (e) {
			toast.error("Erro ao baixar: " + (e?.message || e));
		}
	}, [files, fileList]);

	const openInNewTab = useCallback(() => {
		if (!previewHtml) {
			toast.error("Nada para visualizar.");
			return;
		}
		try {
			const w = window.open("", "_blank");
			if (w) {
				w.document.write(previewHtml);
				w.document.close();
			}
		} catch (e) {
			toast.error("Erro ao abrir: " + (e?.message || e));
		}
	}, [previewHtml]);

	const clearAll = () => {
		setMessages([]);
		setFiles({});
		setActiveFile("");
		try {
			localStorage.removeItem(STORAGE_KEY);
		} catch {}
		toast.success("Projeto limpo");
	};

	const deleteFile = (path) => {
		setFiles((prev) => {
			const next = { ...prev };
			delete next[path];
			return next;
		});
		if (activeFile === path) {
			const remaining = Object.keys(files).filter((f) => f !== path);
			setActiveFile(remaining[0] || "");
		}
	};

	const handleKeyDown = (e) => {
		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			send();
		}
	};

	return (
		<SiteBuilderErrorBoundary>
			<div className="p-4 h-[calc(100dvh-4rem)] flex flex-col gap-3">
				<input
					ref={fileInputRef}
					type="file"
					accept="image/*"
					className="hidden"
					onChange={(e) => {
						toolImage(e.target.files?.[0]);
						e.target.value = "";
					}}
				/>
				<div className="flex items-center justify-between shrink-0">
					<div>
						<h1 className="text-xl font-semibold flex items-center gap-2">
							<Code2 className="w-5 h-5" /> Criação
						</h1>
						<p className="text-xs text-muted-foreground">
							Descreva o site, clone um existente ou aplique um tema — a IA
							monta tudo para você.
						</p>
					</div>
					<div className="flex gap-2">
						{fileList.length > 0 && (
							<>
								<Button
									size="sm"
									variant={editMode ? "default" : "outline"}
									onClick={() => setEditMode((v) => !v)}
								>
									<MousePointer2 className="w-3 h-3 mr-1" />{" "}
									{editMode ? "Concluir Edição" : "Editar Site"}
								</Button>
								<Button size="sm" variant="outline" onClick={openInNewTab}>
									<ExternalLink className="w-3 h-3 mr-1" /> Abrir
								</Button>
								<Button size="sm" variant="outline" onClick={downloadPage}>
									<Download className="w-3 h-3 mr-1" /> Baixar Página
								</Button>
								<Button size="sm" onClick={publishSite}>
									<Globe className="w-3 h-3 mr-1" /> Publicar
								</Button>
								<Button
									size="sm"
									variant="outline"
									onClick={() => setShowCode((v) => !v)}
								>
									<FileCode className="w-3 h-3 mr-1" />{" "}
									{showCode ? "Ver Site" : "Ver Código"}
								</Button>
							</>
						)}
						<Button size="sm" variant="ghost" onClick={clearAll}>
							<Trash2 className="w-3 h-3" />
						</Button>
					</div>
				</div>

				<div className="flex items-center gap-2 shrink-0 bg-card border rounded-lg px-3 py-2 overflow-x-auto">
					<div className="flex items-center gap-1 shrink-0">
						<span className="text-xs font-medium text-muted-foreground">
							Clonar:
						</span>
						<Input
							value={cloneUrl}
							onChange={(e) => setCloneUrl(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") cloneSite();
							}}
							placeholder="https://site-para-clonar.com"
							className="h-8 w-36 sm:w-52 text-xs"
						/>
						<Button
							size="sm"
							variant="outline"
							className="h-8"
							onClick={cloneSite}
							disabled={cloning}
						>
							{cloning ? (
								<Loader2 className="w-3 h-3 animate-spin" />
							) : (
								<Copy className="w-3 h-3" />
							)}{" "}
							Clonar
						</Button>
					</div>
					<span className="text-muted-foreground shrink-0">|</span>
					<div className="flex items-center gap-1 shrink-0">
						<span className="text-xs font-medium text-muted-foreground">
							Gerador:
						</span>
						{PROVIDERS.map((p) => (
							<Button
								key={p.id}
								size="sm"
								variant={provider === p.id ? "default" : "outline"}
								onClick={() => setProvider(p.id)}
								title={p.desc}
								className="h-8"
							>
								<span
									className="w-2 h-2 rounded-full mr-1.5"
									style={{ backgroundColor: p.color }}
								/>
								{p.label}
							</Button>
						))}
					</div>
					{provider === "opencode" && (
						<>
							<span className="text-muted-foreground shrink-0">|</span>
							<div className="flex items-center gap-1 shrink-0">
								<span className="text-xs font-medium text-muted-foreground">
									Modelo:
								</span>
								{OPENCODE_MODELS.map((m) => (
									<Button
										key={m.id}
										size="sm"
										variant={openCodeModel === m.id ? "default" : "outline"}
										onClick={() => setOpenCodeModel(m.id)}
										title={m.desc}
										className="h-8"
									>
										{m.label}
									</Button>
								))}
							</div>
						</>
					)}
					{provider === "ollama" && (
						<>
							<span className="text-muted-foreground shrink-0">|</span>
							<div className="flex items-center gap-1 shrink-0">
								<span className="text-xs font-medium text-muted-foreground">
									Modelo:
								</span>
								{OLLAMA_MODELS.map((m) => (
									<Button
										key={m.id}
										size="sm"
										variant={ollamaModel === m.id ? "default" : "outline"}
										onClick={() => setOllamaModel(m.id)}
										title={m.desc}
										className="h-8"
									>
										{m.label}
									</Button>
								))}
							</div>
						</>
					)}
					<span className="text-muted-foreground shrink-0">|</span>
					<div className="flex items-center gap-1 shrink-0">
						<span className="text-xs font-medium text-muted-foreground">
							Tema:
						</span>
						{THEMES.map((t) => (
							<Button
								key={t.id}
								size="sm"
								variant={theme === t.id ? "default" : "outline"}
								onClick={() => applyTheme(t.id)}
								className="h-8"
							>
								{t.label}
							</Button>
						))}
					</div>
					<div className="ml-auto flex gap-2 shrink-0">
						{fileList.length > 0 && (
							<>
								<Button
									size="sm"
									variant="outline"
									onClick={() => translateSite("pt")}
									disabled={sending}
									title="Traduzir para Português"
								>
									🇧🇷 PT
								</Button>
								<Button
									size="sm"
									variant="outline"
									onClick={() => translateSite("en")}
									disabled={sending}
									title="Traduzir para Inglês"
								>
									🇺🇸 EN
								</Button>
								<Button
									size="sm"
									variant="outline"
									onClick={() => translateSite("es")}
									disabled={sending}
									title="Traduzir para Espanhol"
								>
									🇪🇸 ES
								</Button>
								<Button
									size="sm"
									variant="outline"
									onClick={improveDesign}
									disabled={sending}
								>
									<Sparkles className="w-3 h-3 mr-1" /> Melhorar Design
								</Button>
							</>
						)}
						<Button size="sm" onClick={generateAll} disabled={sending}>
							<Loader2
								className={`w-3 h-3 mr-1 ${sending ? "animate-spin" : ""}`}
							/>{" "}
							Gerar Tudo
						</Button>
					</div>
				</div>

				{saveWarning && (
					<div className="flex items-center gap-2 shrink-0 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 text-xs">
						<AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
						<span className="text-amber-700">
							Projeto muito grande para salvar automaticamente — use Baixar
							Página ou Publicar para não perder o trabalho.
						</span>
					</div>
				)}

				{publishUrl && (
					<div className="flex items-center gap-2 shrink-0 bg-green-50 border border-green-200 rounded-lg px-3 py-1.5 text-xs">
						<Globe className="w-3 h-3 text-green-600" />
						<span className="text-green-700">Seu site publicado:</span>
						<a
							href={publishUrl}
							target="_blank"
							rel="noreferrer"
							className="text-green-700 underline font-medium break-all"
						>
							{publishUrl}
						</a>
					</div>
				)}

				<div className="flex-1 min-h-0 hidden lg:grid lg:grid-cols-[minmax(300px,380px)_1fr] gap-3">
					<Card className="flex flex-col min-h-0">
						<Tabs
							value={leftTab}
							onValueChange={setLeftTab}
							className="flex flex-col h-full"
						>
							<TabsList className="shrink-0 mx-3 mt-2">
								<TabsTrigger value="chat">
									<MessageSquare className="w-3 h-3 mr-1" /> Chat
								</TabsTrigger>
								{editMode && (
									<TabsTrigger value="tools">
										<Wrench className="w-3 h-3 mr-1" /> Ferramentas
									</TabsTrigger>
								)}
							</TabsList>
							<TabsContent value="chat" className="flex-1 min-h-0 mt-2">
								<ChatPanel
									messages={messages}
									input={input}
									setInput={setInput}
									sending={sending}
									send={send}
									handleKeyDown={handleKeyDown}
									chatEndRef={chatEndRef}
									fullHeight
								/>
							</TabsContent>
							<TabsContent value="tools" className="flex-1 min-h-0 mt-2">
								<EditToolsPanel
									selected={selected}
									editText={editText}
									setEditText={setEditText}
									edited={edited}
									undoCount={undoStack.length}
									onTextApply={toolText}
									onPickImage={() => fileInputRef.current?.click()}
									onBgColor={toolBgColor}
									onTextColor={toolTextColor}
									onFontDelta={toolFontDelta}
									onBold={toolBold}
									onItalic={toolItalic}
									onAlign={toolAlign}
									onPadDelta={toolPadDelta}
									onHide={toolHide}
									onRemove={toolRemove}
									onClearStyle={toolClearStyle}
									onUndo={toolUndo}
									onSave={saveEdits}
								/>
							</TabsContent>
						</Tabs>
					</Card>
					<div className="flex flex-col gap-2 min-h-0">
						{htmlPages.length > 1 && (
							<div className="flex items-center gap-1 shrink-0 bg-card border rounded-lg px-2 py-1 overflow-x-auto">
								<Globe className="w-3.5 h-3.5 text-gold-600 shrink-0" />
								<span className="text-[10px] font-medium text-muted-foreground shrink-0">
									Páginas:
								</span>
								{htmlPages.map((p) => (
									<Button
										key={p}
										size="sm"
										variant={activeFile === p ? "default" : "outline"}
										className="h-6 px-2 text-[11px] shrink-0"
										onClick={() => setActiveFile(p)}
										title={p}
									>
										{p === "index.html" ? "Início" : p.replace(".html", "")}
									</Button>
								))}
							</div>
						)}
						{showCode && fileList.length > 0 ? (
							<EditorPanel
								files={files}
								activeFile={activeFile}
								setActiveFile={setActiveFile}
								deleteFile={deleteFile}
							/>
						) : (
							<PreviewPanel
								html={previewHtml}
								onOpen={openInNewTab}
								onFrameRef={(r) => {
									frameRef.current = r;
								}}
								editMode={editMode}
							/>
						)}
					</div>
				</div>

				<div className="flex-1 min-h-0 lg:hidden">
					<Tabs
						value={mobileTab}
						onValueChange={setMobileTab}
						className="h-full flex flex-col"
					>
						<TabsList className="shrink-0">
							<TabsTrigger value="chat">
								<MessageSquare className="w-3 h-3 mr-1" /> Chat
							</TabsTrigger>
							<TabsTrigger value="preview">
								<Eye className="w-3 h-3 mr-1" /> Site
							</TabsTrigger>
							{editMode && (
								<TabsTrigger value="tools">
									<Wrench className="w-3 h-3 mr-1" /> Ferramentas
								</TabsTrigger>
							)}
							{fileList.length > 0 && (
								<TabsTrigger value="editor">
									<FileCode className="w-3 h-3 mr-1" /> Código
								</TabsTrigger>
							)}
						</TabsList>
						<TabsContent value="chat" className="flex-1 min-h-0 mt-2">
							<ChatPanel
								messages={messages}
								input={input}
								setInput={setInput}
								sending={sending}
								send={send}
								handleKeyDown={handleKeyDown}
								chatEndRef={chatEndRef}
								fullHeight
							/>
						</TabsContent>
						<TabsContent value="preview" className="flex-1 min-h-0 mt-2">
							<PreviewPanel
								html={previewHtml}
								onOpen={openInNewTab}
								onFrameRef={(r) => {
									frameRef.current = r;
								}}
								fullHeight
								editMode={editMode}
							/>
						</TabsContent>
						<TabsContent value="tools" className="flex-1 min-h-0 mt-2">
							<EditToolsPanel
								selected={selected}
								editText={editText}
								setEditText={setEditText}
								edited={edited}
								undoCount={undoStack.length}
								onTextApply={toolText}
								onPickImage={() => fileInputRef.current?.click()}
								onBgColor={toolBgColor}
								onTextColor={toolTextColor}
								onFontDelta={toolFontDelta}
								onBold={toolBold}
								onItalic={toolItalic}
								onAlign={toolAlign}
								onPadDelta={toolPadDelta}
								onHide={toolHide}
								onRemove={toolRemove}
								onClearStyle={toolClearStyle}
								onUndo={toolUndo}
								onSave={saveEdits}
							/>
						</TabsContent>
						<TabsContent value="editor" className="flex-1 min-h-0 mt-2">
							<EditorPanel
								files={files}
								activeFile={activeFile}
								setActiveFile={setActiveFile}
								deleteFile={deleteFile}
								fullHeight
							/>
						</TabsContent>
					</Tabs>
				</div>
			</div>
		</SiteBuilderErrorBoundary>
	);
}

function summarizeCode(text) {
	return String(text).replace(/```[a-zA-Z0-9_-]*\n[\s\S]*?```/g, (match) => {
		const lang = (match.match(/```([a-zA-Z0-9_-]*)/) || [])[1] || "arquivo";
		const lines = match.split("\n").length - 2;
		const label =
			lang === "html"
				? "index.html"
				: lang === "css"
					? "styles.css"
					: lang === "js" || lang === "javascript"
						? "script.js"
						: `${lang}.${lang}`;
		return `\n[arquivo gerado: ${label} — ${lines} linhas]\n`;
	});
}

function ChatPanel({
	messages,
	input,
	setInput,
	sending,
	send,
	handleKeyDown,
	chatEndRef,
	fullHeight,
}) {
	const [dictating, setDictating] = useState(false);
	const recognitionRef = useRef(null);

	const toggleDictation = () => {
		const SpeechRecognition =
			window.SpeechRecognition || window.webkitSpeechRecognition;
		if (!SpeechRecognition) {
			toast.error("Seu navegador nao suporta ditado por voz");
			return;
		}
		if (dictating && recognitionRef.current) {
			recognitionRef.current.stop();
			setDictating(false);
			return;
		}
		const recognition = new SpeechRecognition();
		recognition.lang = "pt-BR";
		recognition.continuous = false;
		recognition.interimResults = true;
		recognition.onresult = (e) => {
			let transcript = "";
			for (let i = e.resultIndex; i < e.results.length; i++) {
				transcript += e.results[i][0].transcript;
			}
			setInput((prev) => {
				const lastMsg = messages.length > 0 ? "" : prev;
				return lastMsg + transcript;
			});
		};
		recognition.onerror = (e) => {
			console.error("Speech error:", e.error);
			setDictating(false);
			if (e.error === "not-allowed")
				toast.error("Permita o acesso ao microfone");
		};
		recognition.onend = () => setDictating(false);
		recognitionRef.current = recognition;
		recognition.start();
		setDictating(true);
	};

	useEffect(() => {
		return () => {
			if (recognitionRef.current) recognitionRef.current.stop();
		};
	}, []);

	return (
		<Card className={`flex flex-col ${fullHeight ? "h-full" : ""}`}>
			<div className="px-3 py-2 border-b flex items-center gap-2">
				<MessageSquare className="w-4 h-4 text-gold-600" />
				<span className="text-xs font-medium">Chat com IA</span>
			</div>
			<ScrollArea className="flex-1 p-3">
				{messages.length === 0 && (
					<div className="text-center text-muted-foreground text-sm py-8">
						<Code2 className="w-8 h-8 mx-auto mb-2 opacity-40" />
						<p>Descreva o site que deseja criar.</p>
						<p className="text-xs mt-1">
							Ex: "Crie uma landing page para escritorio de advocacia"
						</p>
					</div>
				)}
				<div className="space-y-3">
					{messages.map((m, i) => (
						<div
							key={i}
							className={`text-sm ${m.role === "user" ? "text-right" : ""}`}
						>
							<div
								className={`inline-block max-w-[90%] rounded-lg px-3 py-2 ${
									m.role === "user"
										? "bg-gold-100 text-gold-900"
										: "bg-muted text-foreground"
								}`}
							>
								<div className="whitespace-pre-wrap break-words text-xs leading-relaxed">
									{summarizeCode(m.content)}
								</div>
							</div>
						</div>
					))}
					{sending && (
						<div className="flex items-center gap-2 text-xs text-muted-foreground">
							<Loader2 className="w-3 h-3 animate-spin" /> Gerando codigo...
						</div>
					)}
					<div ref={chatEndRef} />
				</div>
			</ScrollArea>
			<div className="p-3 border-t">
				<div className="flex gap-2">
					<Button
						size="sm"
						variant={dictating ? "destructive" : "outline"}
						onClick={toggleDictation}
						disabled={sending}
						title={dictating ? "Parar ditado" : "Ditar site por voz"}
					>
						{dictating ? (
							<MicOff className="w-3 h-3" />
						) : (
							<Mic className="w-3 h-3" />
						)}
					</Button>
					<Input
						value={input}
						onChange={(e) => setInput(e.target.value)}
						onKeyDown={handleKeyDown}
						placeholder="Descreva o site..."
						disabled={sending}
					/>
					<Button size="sm" onClick={send} disabled={sending || !input.trim()}>
						<Send className="w-3 h-3" />
					</Button>
				</div>
			</div>
		</Card>
	);
}

function EditorPanel({
	files,
	activeFile,
	setActiveFile,
	deleteFile,
	fullHeight,
}) {
	const fileList = Object.keys(files);
	const content = files[activeFile] || "";

	return (
		<Card className={`flex flex-col ${fullHeight ? "h-full" : ""}`}>
			<div className="px-3 py-2 border-b flex items-center gap-2">
				<FolderTree className="w-4 h-4 text-gold-600" />
				<span className="text-xs font-medium">Arquivos</span>
				<Badge variant="secondary" className="ml-auto text-[10px]">
					{fileList.length}
				</Badge>
			</div>
			{fileList.length === 0 ? (
				<div className="flex-1 flex items-center justify-center text-muted-foreground text-xs">
					Nenhum arquivo gerado ainda.
				</div>
			) : (
				<div className="flex flex-col flex-1 min-h-0">
					<div className="flex gap-1 px-2 py-1.5 border-b overflow-x-auto shrink-0">
						{fileList.map((path) => (
							<button
								key={path}
								onClick={() => setActiveFile(path)}
								className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] whitespace-nowrap transition-colors ${
									activeFile === path
										? "bg-gold-100 text-gold-700 font-medium"
										: "text-muted-foreground hover:bg-muted"
								}`}
							>
								<FileCode className="w-3 h-3" />
								{path}
								<span
									onClick={(e) => {
										e.stopPropagation();
										deleteFile(path);
									}}
									className="ml-1 text-muted-foreground hover:text-red-500 cursor-pointer"
								>
									x
								</span>
							</button>
						))}
					</div>
					<div className="flex-1 min-h-0 overflow-auto">
						<pre className="p-3 text-[11px] leading-relaxed font-mono text-foreground whitespace-pre-wrap break-words">
							{content}
						</pre>
					</div>
				</div>
			)}
		</Card>
	);
}

function EditToolsPanel({
	selected,
	editText,
	setEditText,
	edited,
	undoCount,
	onTextApply,
	onPickImage,
	onBgColor,
	onTextColor,
	onFontDelta,
	onBold,
	onItalic,
	onAlign,
	onPadDelta,
	onHide,
	onRemove,
	onClearStyle,
	onUndo,
	onSave,
	onAddImage,
	onRandomImage,
}) {
	return (
		<div className="flex flex-col h-full min-h-0">
			<div className="px-3 py-2 border-b flex items-center gap-2 shrink-0">
				<Wrench className="w-4 h-4 text-gold-600" />
				<span className="text-xs font-medium">Ferramentas</span>
				<Badge variant="secondary" className="ml-auto text-[10px]">
					{selected ? selected.tag.toLowerCase() : "nada selecionado"}
				</Badge>
			</div>
			<ScrollArea className="flex-1 p-3">
				<div className="space-y-4">
					{!selected && (
						<div className="text-xs text-muted-foreground text-center py-6">
							<MousePointer2 className="w-8 h-8 mx-auto mb-2 opacity-40" />
							<p>Clique em um elemento do site para editá-lo.</p>
							<p className="text-[10px] mt-1">
								Textos, imagens, cores, fontes e mais.
							</p>
						</div>
					)}

					<div className="space-y-2">
						<Label className="text-[11px] font-medium text-muted-foreground">
							Texto
						</Label>
						<Input
							value={editText}
							onChange={(e) => setEditText(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter") onTextApply(editText);
							}}
							placeholder="Novo texto do elemento..."
							className="h-8 text-xs"
							disabled={!selected}
						/>
						<Button
							size="sm"
							className="h-7 w-full"
							disabled={!selected}
							onClick={() => onTextApply(editText)}
						>
							Aplicar texto
						</Button>
					</div>

					<div className="space-y-2">
						<Label className="text-[11px] font-medium text-muted-foreground">
							Imagem
						</Label>
						<div className="flex flex-wrap gap-1">
							<Button
								size="sm"
								className="h-7 flex-1 min-w-[120px]"
								onClick={onAddImage}
							>
								<ImagePlus className="w-3 h-3 mr-1" /> Adicionar imagem moderna
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 flex-1 min-w-[120px]"
								onClick={onRandomImage}
							>
								<RefreshCw className="w-3 h-3 mr-1" /> Imagem aleatória
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 flex-1 min-w-[120px]"
								onClick={onPickImage}
								disabled={!selected}
							>
								Trocar (arquivo)
							</Button>
						</div>
						{!selected?.isImg && !selected?.isBgImg && (
							<p className="text-[10px] text-muted-foreground">
								Selecione uma imagem ou um elemento com imagem de fundo para
								trocá-la por arquivo.
							</p>
						)}
					</div>

					<div className="space-y-2">
						<Label className="text-[11px] font-medium text-muted-foreground">
							Cores
						</Label>
						<div className="flex items-center gap-3">
							<label className="flex items-center gap-1.5 text-[10px] text-muted-foreground cursor-pointer">
								<input
									type="color"
									className="w-6 h-6 rounded cursor-pointer"
									disabled={!selected}
									onChange={(e) => onBgColor(e.target.value)}
								/>
								Fundo
							</label>
							<label className="flex items-center gap-1.5 text-[10px] text-muted-foreground cursor-pointer">
								<input
									type="color"
									className="w-6 h-6 rounded cursor-pointer"
									disabled={!selected}
									onChange={(e) => onTextColor(e.target.value)}
								/>
								Texto
							</label>
							<Button
								size="sm"
								variant="ghost"
								className="h-6 text-[10px"
								disabled={!selected}
								onClick={onClearStyle}
							>
								<Eraser className="w-3 h-3 mr-1" /> Limpar
							</Button>
						</div>
					</div>

					<div className="space-y-2">
						<Label className="text-[11px] font-medium text-muted-foreground">
							Tipografia
						</Label>
						<div className="flex flex-wrap gap-1">
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={() => onFontDelta(-2)}
							>
								A−
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={() => onFontDelta(2)}
							>
								A+
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={onBold}
								title="Negrito"
							>
								<Bold className="w-3 h-3" />
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={onItalic}
								title="Itálico"
							>
								<Italic className="w-3 h-3" />
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={() => onAlign("left")}
								title="Esquerda"
							>
								<AlignLeft className="w-3 h-3" />
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={() => onAlign("center")}
								title="Centro"
							>
								<AlignCenter className="w-3 h-3" />
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={() => onAlign("right")}
								title="Direita"
							>
								<AlignRight className="w-3 h-3" />
							</Button>
						</div>
					</div>

					<div className="space-y-2">
						<Label className="text-[11px] font-medium text-muted-foreground">
							Layout
						</Label>
						<div className="flex flex-wrap gap-1">
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={() => onPadDelta(-4)}
							>
								Pad −
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={() => onPadDelta(4)}
							>
								Pad +
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2"
								disabled={!selected}
								onClick={onHide}
							>
								Ocultar
							</Button>
							<Button
								size="sm"
								variant="outline"
								className="h-7 px-2 text-rose-600"
								disabled={!selected}
								onClick={onRemove}
							>
								Remover
							</Button>
						</div>
					</div>

					<div className="space-y-2 border-t pt-3">
						<Button
							size="sm"
							variant="outline"
							className="h-7 w-full"
							disabled={undoCount === 0}
							onClick={onUndo}
						>
							<Undo2 className="w-3 h-3 mr-1" /> Desfazer
						</Button>
						<Button
							size="sm"
							className="h-7 w-full"
							disabled={!edited}
							onClick={onSave}
						>
							<Save className="w-3 h-3 mr-1" /> Salvar alterações
						</Button>
					</div>
				</div>
			</ScrollArea>
		</div>
	);
}

function PreviewPanel({ html, onOpen, onFrameRef, fullHeight, editMode }) {
	const frameRef = useRef(null);
	const wrapRef = useRef(null);
	const [dims, setDims] = useState(null);
	const [zoomMode, setZoomMode] = useState("page");
	const [zoom, setZoom] = useState(1);

	useEffect(() => {
		if (editMode) {
			setZoomMode("full");
			setZoom(1);
		}
	}, [editMode]);

	useEffect(() => {
		if (frameRef.current && html) {
			try {
				frameRef.current.srcdoc = html;
			} catch {}
		}
	}, [html]);

	useEffect(() => {
		if (onFrameRef) onFrameRef(frameRef.current);
	}, [onFrameRef]);

	const handleLoad = () => {
		try {
			const doc = frameRef.current?.contentDocument;
			if (!doc) return;
			setDims({
				w: Math.max(
					doc.documentElement.scrollWidth,
					doc.body?.scrollWidth || 0,
					320,
				),
				h: Math.max(
					doc.documentElement.scrollHeight,
					doc.body?.scrollHeight || 0,
					200,
				),
			});
		} catch {}
	};

	const wrapW = wrapRef.current?.clientWidth || 0;
	const wrapH = wrapRef.current?.clientHeight || 0;
	const scale =
		zoomMode === "fit" && dims && wrapW > 0
			? Math.min(1, wrapW / dims.w)
			: zoomMode === "page" && dims && wrapW > 0 && wrapH > 0
				? Math.min(1, wrapW / dims.w, wrapH / dims.h)
				: zoom;
	const scaledW = dims ? Math.max(dims.w * scale, wrapW || 0) : wrapW || "100%";
	const scaledH = dims ? dims.h * scale : 0;

	return (
		<Card className={`flex flex-col ${fullHeight ? "h-full" : ""}`}>
			<div className="px-3 py-2 border-b flex items-center gap-2">
				<Eye className="w-4 h-4 text-gold-600" />
				<span className="text-xs font-medium">Preview</span>
				{editMode && (
					<Badge variant="secondary" className="ml-1 text-[10px]">
						toque em um elemento para editar
					</Badge>
				)}
				{dims && (
					<div className="flex items-center gap-1 ml-auto">
						<Button
							size="sm"
							variant={zoomMode === "page" ? "default" : "outline"}
							className="h-6 px-2"
							onClick={() => setZoomMode("page")}
						>
							Completa
						</Button>
						<Button
							size="sm"
							variant={zoomMode === "fit" ? "default" : "outline"}
							className="h-6 px-2"
							onClick={() => setZoomMode("fit")}
						>
							Página inteira
						</Button>
						<Button
							size="sm"
							variant={
								zoomMode === "full" && zoom === 0.5 ? "default" : "outline"
							}
							className="h-6 px-2"
							onClick={() => {
								setZoomMode("full");
								setZoom(0.5);
							}}
						>
							50%
						</Button>
						<Button
							size="sm"
							variant={
								zoomMode === "full" && zoom === 1 ? "default" : "outline"
							}
							className="h-6 px-2"
							onClick={() => {
								setZoomMode("full");
								setZoom(1);
							}}
						>
							100%
						</Button>
					</div>
				)}
				{html && (
					<Button
						size="sm"
						variant="ghost"
						className="h-6 px-2"
						onClick={onOpen}
					>
						<ExternalLink className="w-3 h-3" />
					</Button>
				)}
			</div>
			<div className="flex-1 min-h-0 bg-white">
				{html ? (
					<div ref={wrapRef} className="w-full h-full overflow-auto">
						<div
							style={{
								width: scaledW,
								height: scaledH,
								overflow: "hidden",
								margin: "0 auto",
							}}
						>
							<iframe
								ref={frameRef}
								onLoad={handleLoad}
								srcDoc={html}
								style={{
									width: dims?.w || "100%",
									height: dims?.h || "100%",
									border: 0,
									display: "block",
									transform: scale < 1 ? `scale(${scale})` : "none",
									transformOrigin: "top left",
								}}
								sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-pointer-lock"
								title="Preview"
							/>
						</div>
					</div>
				) : (
					<div className="flex items-center justify-center h-full text-muted-foreground text-xs">
						<div className="text-center">
							<Eye className="w-8 h-8 mx-auto mb-2 opacity-40" />
							<p>O preview aparecera aqui.</p>
						</div>
					</div>
				)}
			</div>
		</Card>
	);
}
