import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { chatCompletion } from "../_shared/llm.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Schema de extração para petições jurídicas
const PETICAO_SCHEMA = {
  type: "object",
  properties: {
    // Identificação
    numero_processo: { type: ["string", "null"], description: "Número do processo (ex: 1234567-89.2024.8.26.0001)" },
    classe_processual: { type: "string", description: "Classe (ex: Ação de Indenização, Execução de Título Extrajudicial)" },
    assunto_principal: { type: "string", description: "Assunto principal (ex: Danos Morais, Cobrança, Divórcio)" },

    // Partes
    autor: {
      type: "object",
      properties: {
        nome: { type: "string" },
        cpf_cnpj: { type: ["string", "null"] },
        advogado: { type: ["string", "null"] },
        oab: { type: ["string", "null"] }
      },
      required: ["nome"]
    },
    reu: {
      type: "object",
      properties: {
        nome: { type: "string" },
        cpf_cnpj: { type: ["string", "null"] },
        advogado: { type: ["string", "null"] },
        oab: { type: ["string", "null"] }
      },
      required: ["nome"]
    },

    // Detalhes da causa
    valor_causa: { type: ["string", "null"], description: "Valor da causa (ex: R$ 50.000,00)" },
    pedido_liminar: { type: "boolean", description: "Se há pedido de liminar/tutela antecipada" },
    resumo_fatos: { type: "string", description: "Resumo dos fatos em 3-5 frases" },
    fundamentos_juridicos: { type: "array", items: { type: "string" }, description: "Principais fundamentos jurídicos citados" },
    provas_anexadas: { type: "array", items: { type: "string" }, description: "Lista de provas/documentos anexados" },

    // Classificação
    area_direito: {
      type: "string",
      enum: [
        "Cível", "Trabalhista", "Penal", "Família", "Empresarial",
        "Tributário", "Administrativo", "Consumerista", "Previdenciário",
        "Imobiliário", "Propriedade Intelectual", "Outro"
      ],
      description: "Área do direito principal"
    },
    urgencia: {
      type: "string",
      enum: ["Baixa", "Média", "Alta", "Urgente (Liminar)"],
      description: "Nível de urgência baseado em prazos e pedido liminar"
    },
    complexidade: {
      type: "string",
      enum: ["Simples", "Média", "Complexa"],
      description: "Complexidade estimada do caso"
    },
    prazos_proximos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          descricao: { type: "string" },
          data_limite: { type: ["string", "null"], description: "ISO 8601 se conhecida" },
          dias_restantes: { type: ["number", "null"] }
        },
        required: ["descricao"]
      },
      description: "Prazos processuais identificados"
    },

    // Sugestões
    acoes_sugeridas: {
      type: "array",
      items: { type: "string" },
      description: "Próximos passos sugeridos para a secretária"
    },
    observacoes: { type: ["string", "null"], description: "Observações relevantes" }
  },
  required: [
    "classe_processual", "assunto_principal", "autor", "reu",
    "area_direito", "urgencia", "complexidade"
  ]
};

// Schema para contratos/documentos gerais
const DOCUMENTO_GERAL_SCHEMA = {
  type: "object",
  properties: {
    tipo_documento: { type: "string", description: "Ex: Contrato, Procuração, Notificação, Termo" },
    partes: { type: "array", items: { type: "object" } },
    objeto: { type: "string" },
    valor: { type: ["string", "null"] },
    vigencia: { type: ["string", "null"] },
    clausulas_chave: { type: "array", items: { type: "string" } },
    area_direito: { type: "string" },
    observacoes: { type: ["string", "null"] }
  },
  required: ["tipo_documento", "objeto", "area_direito"]
};

const SYSTEM_PROMPT_PETICAO = `Você é um assistente jurídico especializado em ANÁLISE E EXTRAÇÃO DE DADOS DE PETIÇÕES INICIAIS E DOCUMENTOS PROCESSUAIS.

TAREFA: Extraia informações estruturadas da petição/documento fornecido. Responda APENAS com JSON válido conforme o schema.

REGRAS CRÍTICAS:
1. Se informação não estiver no texto, use null ou array vazio - NÃO INVENTE
2. Números de processo: mantenha formato original (com pontos/hífens)
3. Valores: mantenha formato original (R$ X.XXX,XX)
4. Datas: ISO 8601 (YYYY-MM-DD) quando possível
5. Área do direito: escolha a MAIS ESPECÍFICA da lista
6. Urgência: "Urgente (Liminar)" só se houver pedido de tutela antecipada/liminar explícito
7. Prazos: calcule dias_restantes se houver data limite clara
8. Português brasileiro jurídico formal`;

const SYSTEM_PROMPT_GERAL = `Você é um assistente jurídico para análise de documentos gerais (contratos, procurações, notificações, etc.).
Extraia informações estruturadas. Responda APENAS com JSON válido.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const {
      documentText,
      documentType = "peticao", // "peticao" | "geral" | "custom"
      customSchema,
      customPrompt,
      saveToDb = false,
      caseId
    } = body;

    if (!documentText || documentText.trim().length < 50) {
      return new Response(
        JSON.stringify({ error: "Texto do documento muito curto ou ausente (mín 50 chars)" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Seleciona schema e prompt
    const schema = documentType === "peticao" ? PETICAO_SCHEMA
                 : documentType === "geral" ? DOCUMENTO_GERAL_SCHEMA
                 : customSchema || PETICAO_SCHEMA;

    const systemPrompt = documentType === "peticao" ? SYSTEM_PROMPT_PETICAO
                      : documentType === "geral" ? SYSTEM_PROMPT_GERAL
                      : customPrompt || SYSTEM_PROMPT_PETICAO;

    // Chama Meta AI com JSON mode
    const result = await chatCompletion({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `DOCUMENTO PARA ANÁLISE:\n\n${documentText.slice(0, 50000)}` }
      ],
      model: "meta-llama-3.1-405b-instruct",
      response_format: { type: "json_object", schema },
      temperature: 0.1, // Baixa para extração consistente
      maxTokens: 8000,
      timeoutMs: 120000,
      preferProvider: "meta"
    });

    if (!result.ok) {
      console.error("[classify-document] Meta AI falhou:", result.error);
      // Fallback para outro provider
      const fallback = await chatCompletion({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `DOCUMENTO PARA ANÁLISE:\n\n${documentText.slice(0, 50000)}` }
        ],
        model: "meta-llama-3.1-405b-instruct",
        response_format: { type: "json_object", schema },
        temperature: 0.1,
        maxTokens: 8000
      });
      if (!fallback.ok) {
        return new Response(
          JSON.stringify({ error: "Todos providers falharam", details: fallback.error }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ data: fallback.data.choices[0].message.content, provider: fallback.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const extracted = JSON.parse(result.data.choices[0].message.content);

    // Salva no banco se solicitado
    let savedRecord = null;
    if (saveToDb && caseId) {
      const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      const { data, error } = await sb
        .from("document_analysis")
        .insert({
          case_id: caseId,
          document_type: documentType,
          extracted_data: extracted,
          raw_text: documentText.slice(0, 10000), // Salva amostra
          provider: result.provider,
          model: result.model,
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      if (!error) savedRecord = data;
    }

    return new Response(
      JSON.stringify({
        data: extracted,
        provider: result.provider,
        model: result.model,
        saved: !!savedRecord,
        recordId: savedRecord?.id
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (e) {
    console.error("[classify-document] Erro:", e);
    return new Response(
      JSON.stringify({ error: String(e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});