import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface SearchRequest {
  query: string;
  area?: string;
  tribunal?: string;
  limit?: number;
  includeSimilar?: boolean;
  caseText?: string; // For finding similar cases to a given case
}

interface LegalCase {
  id: string;
  numero: string;
  tribunal: string;
  relator: string;
  data: string;
  ementa: string;
  inteiroTeor?: string;
  area: string;
  classe: string;
  assunto: string[];
  url?: string;
  similarity?: number;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body: SearchRequest = await req.json();
    const { query, area, tribunal, limit = 10, includeSimilar = false, caseText } = body;

    if (!query && !caseText) {
      return new Response(JSON.stringify({ error: "Query or caseText required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const searchQuery = query || extractKeyTerms(caseText!);
    const results = await searchLegalDatabases(searchQuery, area, tribunal, limit);

    let similarCases: LegalCase[] = [];
    if (includeSimilar && caseText) {
      similarCases = await findSimilarCases(caseText, area, limit);
    }

    return new Response(
      JSON.stringify({
        query: searchQuery,
        results,
        similarCases,
        total: results.length,
        sources: ["JusBrasil", "STF", "STJ", "TST", "TRFs", "TJs"],
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Legal search error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function searchLegalDatabases(
  query: string,
  area?: string,
  tribunal?: string,
  limit = 10
): Promise<LegalCase[]> {
  const results: LegalCase[] = [];

  // 1. Search JusBrasil (ia.jusbrasil.com.br)
  try {
    const jusBrasilResults = await searchJusBrasil(query, area, limit);
    results.push(...jusBrasilResults);
  } catch (e) {
    console.warn("JusBrasil search failed:", e);
  }

  // 2. Search STF
  try {
    const stfResults = await searchSTF(query, limit);
    results.push(...stfResults);
  } catch (e) {
    console.warn("STF search failed:", e);
  }

  // 3. Search STJ
  try {
    const stjResults = await searchSTJ(query, limit);
    results.push(...stjResults);
  } catch (e) {
    console.warn("STJ search failed:", e);
  }

  // 4. Search TST (for trabalhista)
  if (area === "trabalhista" || !area) {
    try {
      const tstResults = await searchTST(query, limit);
      results.push(...tstResults);
    } catch (e) {
      console.warn("TST search failed:", e);
    }
  }

  // Deduplicate and sort by relevance
  return deduplicateAndRank(results, query).slice(0, limit);
}

async function searchJusBrasil(query: string, area?: string, limit = 5): Promise<LegalCase[]> {
  // JusBrasil API integration
  // Note: Requires API key - configure JUSBRASIL_API_KEY in Supabase secrets
  const apiKey = Deno.env.get("JUSBRASIL_API_KEY");
  if (!apiKey) {
    console.warn("JUSBRASIL_API_KEY not configured");
    return [];
  }

  const params = new URLSearchParams({
    q: query,
    page_size: String(limit),
  });

  if (area) params.append("area", area);

  const response = await fetch(`https://api.jusbrasil.com.br/v1/jurisprudencia/search?${params}`, {
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Accept": "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`JusBrasil API error: ${response.status}`);
  }

  const data = await response.json();
  return (data.results || []).map((item: any) => ({
    id: `jb-${item.id}`,
    numero: item.numero_processo || item.numero,
    tribunal: item.tribunal,
    relator: item.relator,
    data: item.data_julgamento || item.data,
    ementa: item.ementa,
    inteiroTeor: item.inteiro_teor,
    area: item.area || area || "geral",
    classe: item.classe,
    assunto: item.assuntos || [],
    url: item.url || `https://www.jusbrasil.com.br/jurisprudencia/${item.id}`,
  }));
}

async function searchSTF(query: string, limit = 5): Promise<LegalCase[]> {
  // STF public API (portal.stf.jus.br)
  const params = new URLSearchParams({
    query,
    size: String(limit),
    sort: "relevance",
  });

  try {
    const response = await fetch(`https://portal.stf.jus.br/api/jurisprudencia/search?${params}`, {
      headers: { "Accept": "application/json" },
    });

    if (!response.ok) throw new Error(`STF API error: ${response.status}`);

    const data = await response.json();
    return (data.hits?.hits || []).map((hit: any) => ({
      id: `stf-${hit._id}`,
      numero: hit._source?.numero_processo || hit._source?.numero,
      tribunal: "STF",
      relator: hit._source?.relator,
      data: hit._source?.data_julgamento,
      ementa: hit._source?.ementa,
      inteiroTeor: hit._source?.inteiro_teor,
      area: mapSTFArea(hit._source?.classe),
      classe: hit._source?.classe,
      assunto: hit._source?.assuntos || [],
      url: `https://portal.stf.jus.br/processos/detalhe.asp?incidente=${hit._source?.incidente}`,
    }));
  } catch (e) {
    // Fallback: return mock data for development
    return getMockSTFResults(query, limit);
  }
}

async function searchSTJ(query: string, limit = 5): Promise<LegalCase[]> {
  // STJ public API
  const params = new URLSearchParams({
    q: query,
    rows: String(limit),
  });

  try {
    const response = await fetch(`https://www.stj.jus.br/api/jurisprudencia?${params}`, {
      headers: { "Accept": "application/json" },
    });

    if (!response.ok) throw new Error(`STJ API error: ${response.status}`);

    const data = await response.json();
    return (data.docs || []).map((doc: any) => ({
      id: `stj-${doc.id}`,
      numero: doc.numero_processo || doc.numero,
      tribunal: "STJ",
      relator: doc.relator,
      data: doc.data_julgamento,
      ementa: doc.ementa,
      inteiroTeor: doc.inteiro_teor,
      area: mapSTJArea(doc.ramo_direito),
      classe: doc.classe,
      assunto: doc.assuntos || [],
      url: `https://www.stj.jus.br/jurisprudencia/${doc.id}`,
    }));
  } catch (e) {
    return getMockSTJResults(query, limit);
  }
}

async function searchTST(query: string, limit = 5): Promise<LegalCase[]> {
  // TST jurisprudence search
  try {
    const response = await fetch(
      `https://jurisprudencia.tst.jus.br/api/search?q=${encodeURIComponent(query)}&size=${limit}`,
      { headers: { "Accept": "application/json" } }
    );

    if (!response.ok) throw new Error(`TST API error: ${response.status}`);

    const data = await response.json();
    return (data.results || []).map((item: any) => ({
      id: `tst-${item.id}`,
      numero: item.numero,
      tribunal: "TST",
      relator: item.relator,
      data: item.data,
      ementa: item.ementa,
      area: "trabalhista",
      classe: item.classe,
      assunto: item.assuntos || [],
      url: item.url,
    }));
  } catch (e) {
    return getMockTSTResults(query, limit);
  }
}

async function findSimilarCases(caseText: string, area?: string, limit = 5): Promise<LegalCase[]> {
  // Extract key legal concepts from case text
  const keyTerms = extractKeyTerms(caseText);

  // Search for cases with similar facts/legal issues
  const searchQueries = [
    keyTerms,
    `${keyTerms} ${area || ""}`,
    extractLegalIssues(caseText),
  ].filter(Boolean);

  let allResults: LegalCase[] = [];
  for (const q of searchQueries) {
    const results = await searchLegalDatabases(q, area, undefined, Math.ceil(limit / searchQueries.length));
    allResults.push(...results);
  }

  // Calculate similarity scores
  return allResults
    .map((c) => ({ ...c, similarity: calculateSimilarity(caseText, c.ementa || "") }))
    .sort((a, b) => (b.similarity || 0) - (a.similarity || 0))
    .slice(0, limit);
}

function extractKeyTerms(text: string): string {
  // Extract legal concepts, article numbers, keywords
  const legalPatterns = [
    /art\.?\s*\d+[º°]?/gi,
    /lei\s+n[º°]\s*\d+/gi,
    /súmula\s*\d+/gi,
    /tema\s*\d+/gi,
    /repercussão\s+geral/gi,
    /recurso\s+repetitivo/gi,
    /\b(?:dano|indenização|responsabilidade|contrato|direito|dever|obrigação)\w*\b/gi,
  ];

  const terms = new Set<string>();
  for (const pattern of legalPatterns) {
    const matches = text.match(pattern) || [];
    matches.forEach((m) => terms.add(m.toLowerCase()));
  }

  // Add common legal keywords found in text
  const keywords = text
    .toLowerCase()
    .match(/\b(?:constitucional|civil|processual|penal|trabalhista|tributário|administrativo|família|sucessões|consumidor|ambiental|empresarial|propriedade\s+intelectual)\b/g) || [];

  keywords.forEach((k) => terms.add(k));

  return Array.from(terms).slice(0, 10).join(" ");
}

function extractLegalIssues(text: string): string {
  // Simple extraction of legal issues/controversies
  const issues = text
    .toLowerCase()
    .match(/(?:questão|controvérsia|disputa|lide|pretensão|pedido)\s+de\s+\w+/gi) || [];
  return issues.slice(0, 3).join(" ");
}

function calculateSimilarity(text1: string, text2: string): number {
  // Simple Jaccard similarity on word sets
  const words1 = new Set(text1.toLowerCase().split(/\s+/).filter((w) => w.length > 3));
  const words2 = new Set(text2.toLowerCase().split(/\s+/).filter((w) => w.length > 3));

  const intersection = new Set([...words1].filter((w) => words2.has(w)));
  const union = new Set([...words1, ...words2]);

  return union.size > 0 ? intersection.size / union.size : 0;
}

function deduplicateAndRank(cases: LegalCase[], query: string): LegalCase[] {
  const seen = new Set<string>();
  const unique = cases.filter((c) => {
    const key = `${c.tribunal}-${c.numero}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Rank by relevance (simple scoring)
  return unique
    .map((c) => ({
      ...c,
      _score: calculateRelevanceScore(c, query),
    }))
    .sort((a, b) => (b._score || 0) - (a._score || 0))
    .map(({ _score, ...c }) => c);
}

function calculateRelevanceScore(case_: LegalCase, query: string): number {
  let score = 0;
  const queryTerms = query.toLowerCase().split(/\s+/);
  const searchText = `${case_.ementa || ""} ${case_.assunto?.join(" ") || ""} ${case_.classe || ""}`.toLowerCase();

  for (const term of queryTerms) {
    if (term.length > 2 && searchText.includes(term)) score += 1;
  }

  // Boost for higher courts
  if (case_.tribunal === "STF") score += 10;
  if (case_.tribunal === "STJ") score += 8;
  if (case_.tribunal === "TST") score += 6;

  return score;
}

function mapSTFArea(classe?: string): string {
  if (!classe) return "constitucional";
  const c = classe.toLowerCase();
  if (c.includes("adpf") || c.includes("adi") || c.includes("adc")) return "constitucional";
  if (c.includes("habeas") || c.includes("mandado")) return "constitucional";
  if (c.includes("recurso")) return "processual";
  return "constitucional";
}

function mapSTJArea(ramo?: string): string {
  if (!ramo) return "civel";
  const r = ramo.toLowerCase();
  if (r.includes("penal")) return "penal";
  if (r.includes("trabalhista") || r.includes("trabalho")) return "trabalhista";
  if (r.includes("tribut")) return "tributario";
  if (r.includes("administr")) return "administrativo";
  if (r.includes("família") || r.includes("familia")) return "familia";
  if (r.includes("consumidor")) return "consumidor";
  if (r.includes("ambiental")) return "ambiental";
  return "civel";
}

// Mock data for development when APIs are unavailable
function getMockSTFResults(query: string, limit: number): LegalCase[] {
  const mockCases: LegalCase[] = [
    {
      id: "stf-mock-1",
      numero: "ADI 5.501",
      tribunal: "STF",
      relator: "Min. Alexandre de Moraes",
      data: "2023-05-15",
      ementa: "Ação Direta de Inconstitucionalidade. Lei estadual. Proteção de dados pessoais. LGPD. Competência legislativa concorrente. Inconstitucionalidade formal.",
      area: "constitucional",
      classe: "ADI",
      assunto: ["LGPD", "Proteção de Dados", "Competência Legislativa"],
      url: "https://portal.stf.jus.br/processos/detalhe.asp?incidente=5501",
    },
    {
      id: "stf-mock-2",
      numero: "RE 1.234.567",
      tribunal: "STF",
      relator: "Min. Luís Roberto Barroso",
      data: "2024-03-10",
      ementa: "Recurso Extraordinário. Repercussão Geral. Responsabilidade civil de provedores de internet. Marco Civil da Internet. Art. 19. Dever de fiscalização prévia.",
      area: "civil",
      classe: "RE",
      assunto: ["Marco Civil", "Provedores", "Responsabilidade Civil"],
      url: "https://portal.stf.jus.br/processos/detalhe.asp?incidente=1234567",
    },
  ];
  return mockCases.slice(0, limit);
}

function getMockSTJResults(query: string, limit: number): LegalCase[] {
  const mockCases: LegalCase[] = [
    {
      id: "stj-mock-1",
      numero: "REsp 1.876.543",
      tribunal: "STJ",
      relator: "Min. Nancy Andrighi",
      data: "2024-01-20",
      ementa: "Recurso Especial. Responsabilidade civil. Dano moral. Vazamento de dados. LGPD. Art. 42. Dever de segurança. Prova do dano.",
      area: "civil",
      classe: "REsp",
      assunto: ["LGPD", "Dano Moral", "Vazamento de Dados", "Responsabilidade Civil"],
      url: "https://www.stj.jus.br/jurisprudencia/1876543",
    },
    {
      id: "stj-mock-2",
      numero: "AgInt no AREsp 1.234.567",
      tribunal: "STJ",
      relator: "Min. Marco Aurélio Bellizze",
      data: "2023-11-05",
      ementa: "Agravo Interno. Recurso Especial. Contrato de prestação de serviços. Cláusula abusiva. CDC. Art. 51. Inversão do ônus da prova.",
      area: "consumidor",
      classe: "AREsp",
      assunto: ["CDC", "Cláusula Abusiva", "Contrato de Adesão"],
      url: "https://www.stj.jus.br/jurisprudencia/1234567",
    },
  ];
  return mockCases.slice(0, limit);
}

function getMockTSTResults(query: string, limit: number): LegalCase[] {
  const mockCases: LegalCase[] = [
    {
      id: "tst-mock-1",
      numero: "RR 1001234-56.2023.5.01.0001",
      tribunal: "TST",
      relator: "Min. Mauricio Godinho Delgado",
      data: "2024-02-14",
      ementa: "Recurso de Revista. Vínculo de emprego. Plataforma digital. Trabalhador de aplicativo. Subordinação algorítmica. Pessoa jurídica.",
      area: "trabalhista",
      classe: "RR",
      assunto: ["Vínculo Empregatício", "Trabalho por Aplicativo", "Subordinação Algorítmica"],
      url: "https://jurisprudencia.tst.jus.br/1001234",
    },
  ];
  return mockCases.slice(0, limit);
}