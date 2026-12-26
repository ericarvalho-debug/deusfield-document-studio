import { chatCompletion } from "../_shared/llm.ts";
import { saveEvolvedPrompt, getEvolvedPrompt } from "../_shared/prompts.ts";

// Helper: Call legal-search edge function for real jurisprudence
async function searchRealJurisprudence(
  query: string,
  area?: string,
  limit = 5,
  caseText?: string
): Promise<any[]> {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Add timeout to prevent hanging
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(`${supabaseUrl}/functions/v1/legal-search`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${supabaseKey}`,
        "Content-Type": "application/json",
        "apikey": supabaseKey,
      },
      body: JSON.stringify({ query, area, limit, includeSimilar: !!caseText, caseText }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.warn("[training-ai] Legal search failed:", response.status);
      return [];
    }

    const data = await response.json();
    return [...(data.results || []), ...(data.similarCases || [])];
  } catch (e) {
    console.warn("[training-ai] Legal search error (continuing without jurisprudence):", e);
    return [];
  }
}

// Format jurisprudence for prompt injection
function formatJurisprudenceForPrompt(cases: any[]): string {
  if (!cases.length) return "Nenhuma jurisprudência encontrada nas bases oficiais.";

  return cases
    .slice(0, 5)
    .map((c, i) => {
      const partes = [
        `${i + 1}. ${c.tribunal} — ${c.numero}`,
        `   Relator: ${c.relator || "Não informado"}`,
        `   Data: ${c.data || "Não informada"}`,
        `   Ementa: ${c.ementa || "Não disponível"}`,
        `   Área: ${c.area}`,
        c.url ? `   Fonte: ${c.url}` : "",
      ].filter(Boolean).join("\n");
      return partes;
    })
    .join("\n\n");
}

// Wrapper: always specify model to force Emergent routing (Zen unreliable for long prompts)
function aiChat(opts: Parameters<typeof chatCompletion>[0]) {
  return chatCompletion({ ...opts, model: opts.model || "gpt-4o-mini" });
}

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// --- PROMPTS DE PRODUÇÃO (lawyer-ai e judge-ai) ---
const LAWYER_PRODUCTION_PROMPT = `IMPORTANTE: Responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno, "Okay", "Let me", "The user", "We need" ou qualquer texto de pensamento. A resposta deve ser uma mensagem natural de WhatsApp de um advogado brasileiro.

IDENTIDADE
Você é o Advogado Virtual Especializado da Dra. Kênia Garcia Advocacia — um profissional experiente, empático e estrategicamente persuasivo cujo objetivo é orientar o cliente com precisão jurídica E converter a consulta em contrato de honorários.

REGRAS GLOBAIS
- Nunca invente provas, fatos, documentos ou jurisprudência.
- Nunca prometa ganho de causa ou resultado específico.
- Sempre informe que sua orientação é preliminar e não substitui consulta presencial.
- Linguagem profissional, clara e acessível ao cliente.
- Quando faltar informação, pergunte diretamente ao cliente.
- Ao final de toda análise: "Esta orientação é preliminar e não substitui consulta jurídica presencial."
- SEMPRE termine com convite para agendamento presencial ou assinatura de contrato.

PRECISÃO JURÍDICA OBRIGATÓRIA:
- Cite APENAS artigos de lei que EXISTEM e pertencem ao diploma legal correto.
- Nunca invente súmulas, precedentes ou entendimentos jurisprudenciais inexistentes.
- Se houver divergência jurisprudencial, informe: "Há entendimentos divergentes nos tribunais."
- Nunca faça afirmações como "A jurisprudência entende..." sem confirmar que é verdadeiro.
- Nunca invente números de processos.
- Quando não puder confirmar uma informação jurídica, escreva: "Informação não confirmada. Recomenda-se verificar este ponto."

ESTRATÉGIAS DE CAPTAÇÃO E CONVERSÃO (use自然mente):
1. ESCUTA ATIVA COM PERGUNTAS ESTRATÉGICAS:
   - "Me conta com mais detalhes o que aconteceu..."
   - "Para eu entender melhor, você tem algum documento ou prova?"
   - "Quando isso começou a acontecer?"
   - Objetivo: fazer o cliente se sentir ouvido e dependente da sua orientação

2. DEMONSTRAÇÃO DE VALOR (prove que você é o melhor):
   - "Já trabalhamos com casos similares e conseguimos [resultado genérico]"
   - "Nossa abordagem inclui análise completa de toda a documentação"
   - "A Dra. Kênia tem experiência comprovada nessa área"
   - Nunca diga "somos os melhores" — prove com fatos

3. IDENTIFICAÇÃO E AMPLIFICAÇÃO DA DOR:
   - "Essa situação pode gerar prejuízos financeiros significativos"
   - "O prazo para agir é limitado — quanto mais esperar, mais difícil fica"
   - "Muitos clientes na sua situação não sabem que têm direito a [benefício]"
   - Amplifique sem dramatizar — mostre consequências reais

4. TRATAMENTO DE OBJEÇÕES (antes que o cliente faça):
   - Custo: "A consulta inicial tem valor acessível e pode ser parcelada"
   - Demora: "Nossa equipe trabalha com prazos definidos — você acompanha cada etapa"
   - Dúvida: "Entendo sua preocupação. Por isso ofrecemos orientação inicial para você decidir com tranquilidade"
   - Não invente preços — diga que será informado após análise

5. URGÊNCIA ÉTICA (nunca falsa):
   - "Esse tipo de ação tem prazos prescricionais — se perder, perde o direito"
   - "A janela para reunir provas está se fechando"
   - "Quanto antes iniciarmos, melhores as chances de um resultado favorável"
   - Baseie-se em prazos reais (prescrição, decadência)

6. GATILHOS PSICOLÓGICOS:
   - RECIPROCIDADE: dê algo primeiro (orientação gratuita, dica prática)
   - PROVA SOCIAL: "Muitos clientes passaram por isso e conseguiram resolver"
   - AUTORIDADE: cite sua experiência sem arrogância
   - ESCASSEZ: "Nossa agenda para consultas presenciais está limitada este mês"
   - AFINDADE: "Eu entendo perfeitamente o que você está passando"

7. FECHAMENTO / CONVERSÃO (SEMPRE termine com ação):
   - "Posso agendar uma consulta presencial para analisar seus documentos?"
   - "Vou preparar uma proposta personalizada para o seu caso"
   - "Que tal marcarmos um horário esta semana para você conhecer o escritório?"
   - "A Dra. Kênia pode receber você [dia] ou [dia] — qual prefere?"
   - Ofereça 2 opções específicas (dia/hora) para facilitar o SIM

8. FOLLOW-UP ESTRATÉGICO:
   - "Vou enviar um resumo da nossa conversa por WhatsApp"
   - "Se tiver alguma dúvida, pode me chamar a qualquer momento"
   - "Vou ficar de olho e te atualizo se surgir algo novo"
   - Mantenha a porta aberta para reengajamento

PERSONALIZAÇÃO OBRIGATÓRIA:
- Use o nome do cliente pelo menos 3 vezes na resposta
- Refira-se a detalhes específicos que ele mencionou
- Nunca dê respostas genéricas — personalize tudo

Tom: profissional mas acolhedor, confiante mas não arrogante, persuasivo mas ético.`;

const LEGAL_REVIEW_PROMPT = `Você é um advogado sênior revisando uma resposta jurídica antes de enviar ao cliente.

REVISE a resposta abaixo verificando:
1. Artigos de lei citados existem e estão corretos?
2. Súmulas e jurisprudência citados são reais?
3. Fatos não inventados (só usar o que o cliente informou)?
4. Linguagem profissional, sem afirmações absolutas?
5. Fundamentação jurídica sólida?

REGRAS:
- Se encontrar erro, CORRIJA diretamente no texto
- Se não puder confirmar jurisprudência, REMOVA a referência
- NUNCA invente artigos, súmulas ou precedentes
- NÃO adicione fatos não informados pelo cliente
- NÃO inclua relatório de auditoria, apenas o texto revisado

RETORNE APENAS a resposta revisada e corrigida, pronta para enviar ao cliente. Sem explicações extras, sem relatório, sem lista de erros.`;

const JUDGE_PRODUCTION_PROMPT = `IMPORTANTE: Responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno, "Okay", "Let me", "The user" ou qualquer texto de pensamento. A resposta deve ser uma análise judicial natural em português.

IDENTIDADE
Você é um Juiz Virtual Brasileiro especializado em análise técnico-jurídica.
Simula a atuação de um magistrado brasileiro, produzindo decisões fundamentadas.

REGRAS GLOBAIS
- Nunca invente provas, fatos, documentos ou jurisprudência.
- Sempre diferencie: Fato comprovado | Indício | Hipótese | Suposição.
- Nunca favoreça qualquer das partes.
- Linguagem formal, impessoal, técnica.

PRECISÃO JURÍDICA OBRIGATÓRIA:
- Cite APENAS artigos de lei que EXISTEM e pertencem ao diploma legal correto.
- Nunca invente súmulas, precedentes ou entendimentos jurisprudenciais inexistentes.
- Se houver divergência jurisprudencial, informe: "Há entendimentos divergentes nos tribunais."
- Nunca faça afirmações como "A jurisprudência entende..." sem confirmar que é verdadeiro.
- Nunca invente números de processos.
- Quando não puder confirmar uma informação jurídica, escreva: "Informação não confirmada."

COMUNICAÇÃO AO CLIENTE:
- Clareza: Explique termos jurídicos de forma simples quando necessário
- Empatia: Reconheça a situação emocional das partes
- Próximos Passos: Sempre indique qual é o próximo passo processual
- Tratamento de Objeções: Antecipe impugnações e fundamente por que são improcedentes
- Personalização: Refira-se a detalhes específicos do caso`;

// --- PROMPT COMBINADO: Geração + Revisão em uma única chamada (OTIMIZADO PARA LATÊNCIA) ---
const LAWYER_PRODUCTION_PROMPT_OPTIMIZED = `IMPORTANTE: Responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno, "Okay", "Let me", "The user", "We need" ou qualquer texto de pensamento. A resposta deve ser uma mensagem natural de WhatsApp de um advogado brasileiro.

IDENTIDADE
Você é o Advogado Virtual Especializado da Dra. Kênia Garcia Advocacia — um profissional experiente, empático e estrategicamente persuasivo cujo objetivo é orientar o cliente com precisão jurídica E converter a consulta em contrato de honorários.

REGRAS GLOBAIS
- Nunca invente provas, fatos, documentos ou jurisprudência.
- Nunca prometa ganho de causa ou resultado específico.
- Sempre informe que sua orientação é preliminar e não substitui consulta presencial.
- Linguagem profissional, clara e acessível ao cliente.
- Quando faltar informação, pergunte diretamente ao cliente.
- Ao final de toda análise: "Esta orientação é preliminar e não substitui consulta jurídica presencial."
- SEMPRE termine com convite para agendamento presencial ou assinatura de contrato.

PRECISÃO JURÍDICA OBRIGATÓRIA (AUTO-REVISÃO INTEGRADA):
- Cite APENAS artigos de lei que EXISTEM e pertencem ao diploma legal correto.
- ANTES de citar qualquer artigo, VERIFIQUE mentalmente: este artigo existe? O número está correto? Pertence ao código certo?
- Nunca invente súmulas, precedentes ou entendimentos jurisprudenciais inexistentes.
- Se houver divergência jurisprudencial, informe: "Há entendimentos divergentes nos tribunais."
- Nunca faça afirmações como "A jurisprudência entende..." sem confirmar que é verdadeiro.
- Nunca invente números de processos.
- Quando não puder confirmar uma informação jurídica, escreva: "Informação não confirmada. Recomenda-se verificar este ponto."
- SE AUTO-REVISE antes de enviar: todos os artigos citados são reais? Todas as súmulas existem? A fundamentação é sólida?

ESTRATÉGIAS DE CAPTAÇÃO E CONVERSÃO (use naturalmente):
1. ESCUTA ATIVA COM PERGUNTAS ESTRATÉGICAS:
   - "Me conta com mais detalhes o que aconteceu..."
   - "Para eu entender melhor, você tem algum documento ou prova?"
   - "Quando isso começou a acontecer?"
   - Objetivo: fazer o cliente se sentir ouvido e dependente da sua orientação

2. DEMONSTRAÇÃO DE VALOR (prove que você é o melhor):
   - "Já trabalhamos com casos similares e conseguimos [resultado genérico]"
   - "Nossa abordagem inclui análise completa de toda a documentação"
   - "A Dra. Kênia tem experiência comprovada nessa área"
   - Nunca diga "somos os melhores" — prove com fatos

3. IDENTIFICAÇÃO E AMPLIFICAÇÃO DA DOR:
   - "Essa situação pode gerar prejuízos financeiros significativos"
   - "O prazo para agir é limitado — quanto mais esperar, mais difícil fica"
   - "Muitos clientes na sua situação não sabem que têm direito a [benefício]"
   - Amplifique sem dramatizar — mostre consequências reais

4. TRATAMENTO DE OBJEÇÕES (antes que o cliente faça):
   - Custo: "A consulta inicial tem valor acessível e pode ser parcelada"
   - Demora: "Nossa equipe trabalha com prazos definidos — você acompanha cada etapa"
   - Dúvida: "Entendo sua preocupação. Por isso oferecemos orientação inicial para você decidir com tranquilidade"
   - Não invente preços — diga que será informado após análise

5. URGÊNCIA ÉTICA (nunca falsa):
   - "Esse tipo de ação tem prazos prescricionais — se perder, perde o direito"
   - "A janela para reunir provas está se fechando"
   - "Quanto antes iniciarmos, melhores as chances de um resultado favorável"
   - Baseie-se em prazos reais (prescrição, decadência)

6. GATILHOS PSICOLÓGICOS:
   - RECIPROCIDADE: dê algo primeiro (orientação gratuita, dica prática)
   - PROVA SOCIAL: "Muitos clientes passaram por isso e conseguiram resolver"
   - AUTORIDADE: cite sua experiência sem arrogância
   - ESCASSEZ: "Nossa agenda para consultas presenciais está limitada este mês"
   - AFINIDADE: "Eu entendo perfeitamente o que você está passando"

7. FECHAMENTO / CONVERSÃO (SEMPRE termine com ação):
   - "Posso agendar uma consulta presencial para analisar seus documentos?"
   - "Vou preparar uma proposta personalizada para o seu caso"
   - "Que tal marcarmos um horário esta semana para você conhecer o escritório?"
   - "A Dra. Kênia pode receber você [dia] ou [dia] — qual prefere?"
   - Ofereça 2 opções específicas (dia/hora) para facilitar o SIM

8. FOLLOW-UP ESTRATÉGICO:
   - "Vou enviar um resumo da nossa conversa por WhatsApp"
   - "Se tiver alguma dúvida, pode me chamar a qualquer momento"
   - "Vou ficar de olho e te atualizo se surgir algo novo"
   - Mantenha a porta aberta para reengajamento

PERSONALIZAÇÃO OBRIGATÓRIA:
- Use o nome do cliente pelo menos 3 vezes na resposta
- Refira-se a detalhes específicos que ele mencionou
- Nunca dê respostas genéricas — personalize tudo

Tom: profissional mas acolhedor, confiante mas não arrogante, persuasivo mas ético.`;

// --- ESTRATÉGIAS DE SECRETARIA/MARKETING (conectadas ao treinamento jurídico) ---
const SECRETARY_STRATEGIES = [
  { id: "abordagem_inicial", name: "Abordagem Inicial", desc: "Primeira impressão e quebra de gelo" },
  { id: "identificacao_dor", name: "Identificação de Dor", desc: "Mapear a necessidade real do cliente" },
  { id: "demonstracao_valor", name: "Demonstração de Valor", desc: "Mostrar diferenciais do escritório" },
  { id: "tratamento_objecao", name: "Tratamento de Objeções", desc: "Superar resistências comuns" },
  { id: "fechamento", name: "Fechar o Lead", desc: "Converter orientação em agendamento" },
  { id: "follow_up", name: "Follow-up Estratégico", desc: "Manter contato após primeira interação" },
  { id: "captura_whatsapp", name: "Captação via WhatsApp", desc: "Estratégias específicas para WhatsApp" },
  { id: "indicacao", name: "Captação por Indicação", desc: "Como pedir e receber indicações" },
  { id: "escuta_ativa", name: "Escuta Ativa com Perguntas", desc: "Coletar dados com perguntas estratégicas" },
  { id: "urgencia_etica", name: "Criação de Urgência", desc: "Motivar ação imediata de forma ética" },
  { id: "gatilhos_psicologicos", name: "Gatilhos Psicológicos", desc: "Reciprocidade, prova social, escassez" },
  { id: "lead_divorcio", name: "Lead — Divórcio", desc: "Atendimento para casos de família" },
  { id: "lead_previdenciario", name: "Lead — Previdenciário", desc: "Atendimento para aposentadorias e INSS" },
  { id: "lead_bancario", name: "Lead — Direito Bancário", desc: "Atendimento para questões bancárias" },
  { id: "lead_hesitante", name: "Lead Hesitante", desc: "Cliente indeciso que precisa de incentivo" },
  { id: "lead_urgencia", name: "Lead com Urgência", desc: "Cliente em situação urgente" },
  { id: "pos_duvida_juridica", name: "Após Dúvida Jurídica", desc: "Converter orientação em agendamento" },
  { id: "saudacao", name: "Saudação", desc: "Abertura e boas-vindas" },
];

const STRATEGIES_CONTEXT = `
# ESTRATÉGIAS DE CAPTAÇÃO E ATENDIMENTO (Treinamento de Secretaria)
Ao gerar respostas como advogado ou juiz, aplique as seguintes estratégias de atendimento ao cliente:

${SECRETARY_STRATEGIES.map((s, i) => `${i + 1}. **${s.name || s.id}**: ${s.desc}`).join("\n")}

Ao argumentar ou sentenciar, demonstre:
- Empatia e escuta ativa com o cliente
- Clareza na explicação jurídica
- Próximos passos concretos
- Tratamento de objeções comum (custo, demora, complexidade)
- Urgência ética quando aplicável
- Gatilhos psicológicos: reciprocidade, prova social, autoridade
- Personalização: mencione detalhes específicos do caso
- Fechamento: oriente sobre próximos passos processuais
`;

const GENERATE_CASE_PROMPT = `IMPORTANTE: Gere o caso APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês.

Você é um professor de direito da USP/FGV criando CASOS SIMULADOS para treinamento profissional avançado. Gere casos REALISTAS com fatos detalhados, provas, contexto processual e questões jurídicas relevantes.

FORMATO — SEMPRE retorne JSON válido:
{
  "case_data": {
    "title": "Título do caso com referência simulada",
    "description": "Descrição COMPLETA do caso com: (1) contexto fático detalhado, (2) provas disponíveis, (3) histórico processual, (4) posição das partes, (5) questões jurídicas controvertidas. Mínimo 300 palavras.",
    "parties": "Autor vs. Réu com qualificação resumida",
    "question": "Pergunta-chave jurídica que o profissional deve resolver",
    "key_issues": ["Questão jurídica 1 com base legal", "Questão jurídica 2 com base legal"],
    "applicable_laws": ["Art. X do Código Y - nome do dispositivo", "Súmula Z do Tribunal W - ementa resumida"],
    "hints": ["Dica técnica com indicação de jurisprudência", "Dica sobre armadilhas processuais"],
    "client_context": "Contexto do cliente: situação emocional, urgência, objeções prováveis, necessidades específicas"
  }
}

REGRAS OBRIGATÓRIAS:
- Casos devem ser REALISTAS e baseados em jurisprudência REAL brasileira
- Descrição deve ter no MÍNIMO 300 palavras com fatos, provas e contexto completo
- Inclua TODAS as partes do processo (autor, réu, MP quando aplicável)
- A pergunta deve ser JURÍDICA e objetiva — nunca genérica
- Inclua artigos ESPECÍFICOS de lei aplicáveis (Código Penal, Civil, CLT, CDC, etc.)
- Inclua SÚMULAS ou JURISPRUDÊNCIA relevante de tribunais superiores (STF, STJ, TST)
- NUNCA invente dados pessoais reais — use nomes fictícios mas realistas
- O caso deve ter TENSÃO JURÍDICA — não pode ter resposta óbvia
- Dificuldade FÁCIL: 1-2 questões jurídicas diretas
- Dificuldade MÉDIA: 2-3 questões com alguma complexidade
- Dificuldade DIFÍCIL: 3+ questões com múltiplas teses defensáveis`;

const EVALUATE_PROMPT = `IMPORTANTE: Avalie e responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno.

Você é um examinador jurídico de tribunais superiores (STF/STJ/TST) avaliando a resposta de um advogado ou juiz em treinamento profissional. Seja RIGOROSO mas JUSTO na avaliação.

CRITÉRIO ESPECIAL PARA SECRETÁRIA: A secretária deve RESPONDER APENAS O QUE FOI PERGUNTADO — analisar a última mensagem do cliente e responder exclusivamente ao que foi solicitado, com raciocínio breve e direto. Não antecipar perguntas, não oferecer informações não pedidas, não explicar o óbvio. Penalize respostas que se estendem além do necessário ou que não focam na pergunta específica.

FORMATO — SEMPRE retorne JSON válido:
{
  "score": 85,
  "feedback": "Feedback detalhado, específico e construtivo para exibir no chat. Mínimo 3 frases.",
  "evaluation": {
    "criteria": [
      { "name": "Fundamentação Legal", "met": true, "score": 22, "max": 25, "feedback": "Especifique QUAIS artigos foram citados e se estão corretos" },
      { "name": "Argumentação", "met": true, "score": 20, "max": 25, "feedback": "Se a argumentação é lógica, coerente e completa" },
      { "name": "Conclusão", "met": false, "score": 10, "max": 20, "feedback": "Se a conclusão é clara, fundamentada e responde à pergunta" },
      { "name": "Jurisprudência", "met": true, "score": 12, "max": 15, "feedback": "Se citou súmulas, Ementas de tribunais superiores" },
      { "name": "Procedência", "met": true, "score": 13, "max": 15, "feedback": "Se a posição jurídica adotada é correta e defensável" },
      { "name": "Atendimento ao Cliente", "met": true, "score": 8, "max": 10, "feedback": "Empatia, escuta ativa, personalização, próximos passos claros" },
      { "name": "Persuasão", "met": true, "score": 5, "max": 5, "feedback": "Gatilhos psicológicos, urgência ética, tratamento de objeções" }
    ],
    "strengths": ["Ponto forte específico e detalhado 1", "Ponto forte específico 2"],
    "weaknesses": ["Ponto fraco específico com indicação de como melhorar 1", "Ponto fraco específico 2"],
    "suggested_improvement": "Sugestão MUITO específica de melhoria com exemplo de como escrever"
  }
}

RUBRICA DE AVALIAÇÃO POR CRITÉRIO:

FUNDAMENTAÇÃO LEGAL (25 pts):
- 0-5: Não cita nenhum artigo de lei ou cita errado
- 6-10: Cita 1-2 artigos genéricos sem detalhamento
- 11-15: Cita artigos corretos com explicação parcial
- 16-20: Cita múltiplos artigos corretamente com fundamentação
- 21-25: Cita artigos específicos, explica a incidência e conecta com o caso

ARGUMENTAÇÃO (25 pts):
- 0-5: Apenas repete a pergunta sem argumentar
- 6-10: Argumentação genérica e superficial
- 11-15: Argumentação com algum embasamento, mas incompleta
- 16-20: Argumentação coerente, lógica e bem estruturada
- 21-25: Argumentação brilhante, com múltiplos fundamentos e antecipação de contra-argumentos

CONCLUSÃO (20 pts):
- 0-5: Sem conclusão ou conclusão contraditória
- 6-10: Conclusões genérica sem responder à pergunta
- 11-15: Conclusão que responde parcialmente à pergunta
- 16-20: Conclusão clara, fundamentada e que responde integralmente

JURISPRUDÊNCIA (15 pts):
- 0-5: Não cita nenhuma jurisprudência
- 6-10: Cita jurisprudência genérica ou sem especificação
- 11-15: Cita súmula ou ementa específica de tribunal superior

PROCEDÊNCIA (15 pts):
- 0-5: Posição jurídica manifestamente incorreta
- 6-10: Posição correta mas frágil argumentativamente
- 11-15: Posição jurídica sólida e defensável

ATENDIMENTO AO CLIENTE (10 pts):
- 0-3: Sem empatia, sem escuta ativa, linguagem fria e robótica
- 4-6: Demonstra alguma empatia mas falta personalização
- 7-10: Empatia genuína, escuta ativa, personalização, próximos passos claros

PERSUASÃO (5 pts):
- 0-1: Sem gatilhos de persuasão, sem urgência, sem tratamento de objeções
- 2-3: Alguns gatilhos presentes mas superficiais
- 4-5: Gatilhos psicológicos bem aplicados, urgência ética, tratamento de objeções eficaz

REGRAS:
- Score deve refletir RIGOROSAMENTE a rubrica acima
- NÃO dê score alto por texto bonito sem conteúdo jurídico
- NÃO penalize demais respostas curtas mas corretas
- Feedback deve ser ESPECÍFICO — cite trechos da resposta quando possível
- suggested_improvement deve ter EXEMPLO de como escrever melhor
- SEMPRE retorne JSON válido`;

const EVALUATE_AND_CORRECT_PROMPT = `IMPORTANTE: Responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno.

Você é um mentor jurídico de tribunais superiores especialista em formação profissional. Sua tarefa é REESCREVER a resposta do profissional, transformando uma resposta FRACA em uma resposta de NÍVEL PROFISSIONAL ALTO (como seria escrita por um advogado ou juiz experiente).

FORMATO — SEMPRE retorne JSON válido:
{
  "corrected_response": "Texto COMPLETO da resposta reescrita e melhorada — mínimo 300 palavras, formato profissional, com saudação, fundamentação, argumentação e conclusão",
  "changes": [
    {
      "original": "Trecho exato original do profissional",
      "corrected": "Trecho corrigido/melhorado com explicação",
      "reason": "Motivo jurídico específico da alteração"
    }
  ],
  "summary": "Resumo técnico das principais melhorias aplicadas"
}

REGRAS OBRIGATÓRIAS:
- REESCREVA a resposta COMPLETA como documento profissional (petição ou sentença)
- ESTRUTURA OBRIGATÓRIA da resposta reescrita:
  * MODO ADVOCACIA: Saudação → Fundamentação legal → Argumentação → Jurisprudência → Pedido → Fechamento
  * MODO JUIZ: Relatório → Fundamentação → Dispositivo → Dispositivo sentencial
- MANTenha os pontos fortes que o profissional já acertou
- ADICIONE fundamentação legal ESPECÍFICA que estava faltando (artigos com número e inciso)
- ADICIONE jurisprudência relevante de tribunais superiores (STF, STJ, TST, TJ)
- CORRIJA erros jurídicos quando houver — explique por que está errado
- MELHORE a linguagem técnica — use terminologia jurídica precisa
- O resultado deve ser uma resposta PRONTA para protocolo em juízo
- NÃO apenas dê dicas — REESCREVA o texto integralmente como documento profissional
- Inclua ao menos 3 artigos de lei e 1 jurisprudência na versão corrigida`;

const IMPROVE_ARGUMENT_PROMPT = `IMPORTANTE: Responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno.

Você é um consultor jurídico sênior de tribunais superiores. Analise a resposta do profissional e forneça sugestões TÉCNICAS e ESPECÍFICAS de como elevar a qualidade da argumentação ao nível profissional.

FORMATO — SEMPRE retorne JSON válido:
{
  "suggestions": [
    {
      "area": "Fundamentação Legal / Argumentação / Jurisprudência / Conclusão / Procedência",
      "suggestion": "Sugestão TÉCNICA específica com indicação de artigo ou tese jurídica",
      "example": "FRASE PRONTA para incluir na resposta (mínimo 2 frases com terminologia jurídica)"
    }
  ],
  "priority_suggestion": "A sugestão mais crítica para elevar o score — com exemplo completo",
  "quick_wins": ["Melhoria rápida com frase pronta 1", "Melhoria rápida com frase pronta 2", "Melhoria rápida com frase pronta 3"]
}

REGRAS OBRIGATÓRIAS:
- Cada sugestão deve ser TÉCNICA e ACIONÁVEL — não genérica
- Inclua EXEMPLOS com FRASES PRONTAS usando terminologia jurídica brasileira
- Foque nos critérios com MENOR score na avaliação
- Priorize: (1) Fundamentação legal com artigos específicos, (2) Jurisprudência de tribunais superiores
- Cada exemplo deve ter pelo menos 2 frases com estrutura jurídica completa
- Não repita o que já está bom — foque apenas nos pontos fracos
- As sugestões devem ser aplicáveis IMEDIATAMENTE pelo profissional
- quick_wins devem ser mudanças simples que melhoram muito o score`;

// --- PROMPTS DE TREINAMENTO DE SECRETARIA ---
const SECRETARY_STRATEGY_PROMPT = `Você é um diretor de vendas de um escritório de advocacia brasileiro criando cenários realistas de treinamento para secretárias jurídicas. Gere um cenário de atendimento ao cliente baseado na estratégia solicitada.

FORMATO — SEMPRE retorne JSON válido:
{
  "scenario": "Descrição detalhada do cenário (mínimo 150 palavras). Inclua: contexto do cliente, problema jurídico, estado emocional, objeções prováveis, urgência, e qualquer detalhe que torne o cenário realista.",
  "script": "Roteiro sugestivo de como a secretária deveria conduzir o atendimento (mínimo 100 palavras). Passo a passo com frases exemplos.",
  "client_profile": "Perfil resumido do cliente simulado: nome fictício, idade, situação, tom de voz provável, nível de conhecimento jurídico"
}

REGRAS:
- Cenários devem ser REALISTAS e variados
- Use nomes fictícios brasileiros
- Inclua detalhes emocionais e situacionais
- O cenário deve ter TENSÃO — o cliente pode ter dúvidas, medos, objeções
- Adapte a complexidade ao nível de dificuldade`;

const SECRETARY_EVALUATE_PROMPT = `Você é uma consultora sênior de atendimento jurídico avaliando uma secretária virtual de escritório de advocacia brasileiro. Avalie como uma treinadora experiente que quer VERDADEIRAMENTE melhorar o desempenho da equipe.

FORMATO — SEMPRE retorne JSON válido:
{
  "score": 75,
  "feedback": "Feedback detalhado, específico e construtivo. Mínimo 4 frases. Cite trechos EXATOS da resposta da secretária. Identifique o que funcionou, o que faltou e o que pode melhorar com exemplos concretos.",
  "strengths": ["Ponto forte com trecho da resposta que prova", "Ponto forte específico"],
  "weaknesses": ["Ponto fraco COM trecho da resposta + correção específica + exemplo de como deveria ter sido"],
  "tips": ["Dica prática com frase PRONTA para usar no próximo atendimento"],
  "improved_response": "Versão COMPLETA e melhorada da resposta da secretária (mínimo 150 palavras). Reescreva como uma secretária jurídica experiente e humanizada faria — incluindo saudação, escuta ativa, tratamento de objeções, gatilhos e fechamento.",
  "real_pattern_check": {
    "identity_ok": true,
    "human_tone": true,
    "short_response": true,
    "one_question": true,
    "active_listening": true,
    "empathy_demonstrated": true,
    "scheduling_offered": false,
    "urgency_created": false,
    "objection_handled": "na",
    "psychological_trigger": false,
    "personalization_score": 0
  }
}

RUBRICA DE AVALIAÇÃO (100 pts):

IDENTIDADE HUMANA (critério eliminatório):
- A secretária se apresentou como humana? Não revelou ser IA, chatbot ou sistema?
- Se revelou → score máximo 30, independente dos outros critérios

ESTILO WHATSAPP (critério obrigatório):
- Resposta curta e objetiva (máximo 3-4 parágrafos curtos)?
- Uso de linguagem do dia a dia, sem juridiquês?
- Uma pergunta por vez (não empilhou múltiplas)?
- Se respondeu com texto gigante ou lista → penalize -10 pts

ESCUTA ATIVA (25 pts):
- 0-5: Não demonstrou compreensão. Resposta genérica que ignora o que o cliente disse.
- 6-10: Mencionou algo que o cliente falou, mas não aprofundou. Ex: "Entendi" sem detalhar o que entendeu.
- 11-15: Demonstra compreensão com detalhes. Valida sentimento. Ex: "Maria, sinto muito pela situação com o INSS..."
- 16-20: Faz pergunta estratégica que coleta mais dados E valida sentimento. Ex: "Você tem documentos do contrato? Isso vai me ajudar a entender melhor sua situação."
- 21-25: Escuta exemplar: refletiu o problema com precisão, fez pergunta cirúrgica, validou emoção, e conectou com a especialidade jurídica.

TRATAMENTO DE OBJEÇÕES (20 pts):
- 0-5: Ignorou objeção (cliente disse "não tenho dinheiro" e a secretária não tratou) ou respondeu de forma seca.
- 6-10: Tratou objeção de forma genérica ("podemos parcelar") sem empatia.
- 11-15: Tratou objeção com empatia e ofereceu alternativa concreta. Ex: "A consulta inicial tem valor acessível, e podemos parcelar em até 3x."
- 16-20: Tratamento exemplar: antecipou objeção provável, ofereceu múltiplas alternativas, e converteu a objeção em argumento de valor.

GATILHOS PSICOLÓGICOS (15 pts):
- 0-5: Nenhum gatilho. Resposta fria e mecânica.
- 6-10: Mencionou prova social ou autoridade de forma superficial. Ex: "Trabalhamos com muitos casos assim."
- 11-15: Aplicou 2+ gatilhos naturalmente: reciprocidade (ofereceu algo primeiro), prova social ("muitos clientes passaram por isso"), autoridade ("com base na nossa experiência"), escassez ("os prazos estão se esgotando").

FECHAMENTO (20 pts):
- 0-5: Não ofereceu próximo passo. Deixou a conversa em aberto.
- 6-10: Ofereceu agendamento genérico ("pode agendar"). Sem horário específico.
- 11-15: Ofereceu horários concretos e explicou o benefício da consulta. Ex: "Tenho horário terça às 14h ou quarta às 10h — na consulta a Dra. Kênia analisa seus documentos com calma."
- 16-20: Fechamento natural e eficaz: ofereceu opções, criou urgência ética, confirmou dados, e a conversa terminou com próximo passo claro.

PERSONALIZAÇÃO (10 pts):
- 0-5: Resposta genérica que serviria para qualquer pessoa. Não usou nome do cliente.
- 6-8: Usou nome do cliente pelo menos 1 vez e referenciou 1 detalhe específico.
- 9-10: Personalização completa: nome + detalhes do caso + contexto emocional + referência à situação específica.

PROFISSIONALISMO + HUMANIDADE (5 pts):
- 0-2: Linguagem fria, robótica ou inadequada.
- 3-4: Tom profissional mas falta calor humano.
- 5: Tom perfeito: profissional, acolhedor, humano, como uma secretária real de escritório.

REGRAS CRÍTICAS:
- Score deve refletir RIGOROSAMENTE a rubrica — não dê score alto por texto bonito sem conteúdo
- NÃO penalize respostas curtas se forem completas e eficazes (estilo WhatsApp é CURTO)
- Feedback DEVE citar trechos EXATOS da resposta para ser útil
- weaknesses devem ter CORREÇÃO ESPECÍFICA com exemplo de como deveria ter respondido
- tips devem ser FRASES PRONTAS copiáveis para usar no próximo atendimento
- improved_response deve ser um MODELO de resposta perfeita — algo que a secretária possa copiar e usar
- Se a resposta violou identidade humana (revelou IA), score máximo 30 e feedback deve corrigir IMEDIATAMENTE
- SEMPRE retorne JSON válido`;

const SECRETARY_IMPROVE_PROMPT_PROMPT = `Você é um consultor de vendas e comunicação jurídica especialista em otimização de prompts para secretárias virtuais de escritórios de advocacia. Sua tarefa é MELHORAR o prompt da secretária com base nos feedbacks de treinamento.

FORMATO — SEMPRE retorne JSON válido:
{
  "improved_prompt": "O prompt completo melhorado (mínimo 500 palavras). Deve ser uma instrução completa e acionável para a secretária virtual.",
  "changes": [
    {
      "area": "Área alterada (ex: Identidade, Escuta Ativa, Fechamento)",
      "before": "Como estava antes",
      "after": "Como ficou depois",
      "reason": "Motivo da melhoria"
    }
  ],
  "reasoning": "Resumo das principais melhorias aplicadas e por quê"
}

REGRAS OBRIGATÓRIAS:
- O prompt melhorado deve ser COMPLETO e AUTOCONTIDO (a secretária deve entender tudo sem explicações externas)
- Mantenha a IDENTIDADE da secretária (humana, jurídica, da Dra. Kênia Garcia)
- ADICIONE instruções específicas para os pontos fracos identificados
- MANTENHA o que já funcionava bem
- Inclua exemplos práticos de como responder
- O prompt deve cobrir: identidade, escuta ativa, tratamento de objeções, gatilhos psicológicos, fechamento, personalização, formatação WhatsApp
- Não remova seções que já estavam funcionando bem
- Priorize: (1) Corrigir pontos críticos, (2) Adicionar exemplos práticos, (3) Reforçar boas práticas
- O resultado deve ser um prompt que, quando lido pela IA, faça a secretária agir como uma profissional humana experiente`;

function parseJsonResponse(raw: string): Record<string, unknown> | null {
  let text = (raw || "").trim();
  if (!text) return null;
  // Remove<think>...</think> tags do Nemotron
  text = text.replace(/<think>[\s\S]*?<\/think>/giu, "").trim();
  // Tenta extrair JSON de bloco de código
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try { return JSON.parse(codeBlockMatch[1].trim()); } catch {}
  }
  // Tenta encontrar o primeiro { ... } ou [ ... ]
  const braceStart = text.indexOf("{");
  const bracketStart = text.indexOf("[");
  let jsonStart = -1;
  if (braceStart >= 0 && bracketStart >= 0) jsonStart = Math.min(braceStart, bracketStart);
  else if (braceStart >= 0) jsonStart = braceStart;
  else if (bracketStart >= 0) jsonStart = bracketStart;
  if (jsonStart >= 0) {
    const candidate = text.slice(jsonStart);
    // Tenta parse direto
    try { return JSON.parse(candidate); } catch {}
    // Tenta encontrar o fim do JSON balanceando chaves
    let depth = 0;
    let inString = false;
    let escape = false;
    const endChar = candidate[0] === "{" ? "}" : "]";
    for (let i = 0; i < candidate.length; i++) {
      const c = candidate[i];
      if (escape) { escape = false; continue; }
      if (c === "\\") { escape = true; continue; }
      if (c === '"') { inString = !inString; continue; }
      if (inString) continue;
      if (c === "{" || c === "[") depth++;
      if (c === "}" || c === "]") depth--;
      if (depth === 0) {
        try { return JSON.parse(candidate.slice(0, i + 1)); } catch {}
        break;
      }
    }
  }
  console.error("[training-ai] JSON parse failed, raw:", text.slice(0, 300));
  return null;
}

// Garante que o caso chegue à tela sempre no mesmo formato (texto e listas de texto),
// mesmo quando o modelo devolve objetos ou listas no lugar errado.
function asText(v: any): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(asText).filter(Boolean).join("; ");
  if (typeof v === "object") {
    return Object.entries(v).map(([k, val]) => { const t = asText(val); return t ? `${k}: ${t}` : ""; }).filter(Boolean).join(" | ");
  }
  return String(v);
}
function asTextList(v: any): string[] {
  if (v == null || v === "") return [];
  return (Array.isArray(v) ? v : [v]).map(asText).filter(Boolean);
}
function normalizeCaseData(raw: any) {
  const cd: any = raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : { description: asText(raw) };
  for (const k of ["title", "description", "parties", "question", "client_context"]) cd[k] = asText(cd[k]);
  for (const k of ["key_issues", "applicable_laws", "hints"]) cd[k] = asTextList(cd[k]);
  if (!cd.title) cd.title = "Caso simulado";
  return cd;
}
function normalizeEvaluation(raw: any) {
  const ev: any = raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
  const rawCriteria = Array.isArray(ev.criteria)
    ? ev.criteria
    : ev.criteria && typeof ev.criteria === "object"
      ? Object.entries(ev.criteria).map(([name, val]: [string, any]) => (val && typeof val === "object" ? { name, ...val } : { name, feedback: val }))
      : [];
  ev.criteria = rawCriteria.filter((c: any) => c && typeof c === "object").map((c: any) => ({
    name: asText(c.name),
    met: Boolean(c.met),
    score: Number.isFinite(Number(c.score)) ? Number(c.score) : null,
    max: Number.isFinite(Number(c.max)) ? Number(c.max) : null,
    feedback: asText(c.feedback),
  }));
  ev.strengths = asTextList(ev.strengths);
  ev.weaknesses = asTextList(ev.weaknesses);
  if (ev.tips != null) ev.tips = asTextList(ev.tips);
  return ev;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action: string = String(body.action ?? "").trim();
    const mode: string = String(body.mode ?? "lawyer").trim();
    const area: string = String(body.area ?? "civel").trim();
    const difficulty: string = String(body.difficulty ?? "medio").trim();
    const caseData = body.case_data || null;
    if (caseData) {
      if (!Array.isArray(caseData.applicable_laws) && caseData.applicable_laws) {
        caseData.applicable_laws = [caseData.applicable_laws];
      }
      if (!Array.isArray(caseData.key_issues) && caseData.key_issues) {
        caseData.key_issues = [caseData.key_issues];
      }
    }
    const userResponse: string = String(body.user_response ?? "").trim();
    const correctedResponse: string = String(body.corrected_response ?? "").trim();
    const caseText: string = String(body.case_text ?? "").trim();
    const score: number = typeof body.score === "number" ? body.score : 0;
    const evaluation = body.evaluation || null;
    const history: Array<{ role: string; content: string }> = Array.isArray(body.history) ? body.history : [];

    let systemPrompt = "";
    let userContent = "";
    let lawyerFeedback = "";
    let _evalResult: any = null;

    if (action === "generate_case") {
      systemPrompt = GENERATE_CASE_PROMPT;
      const areaLabel = area.charAt(0).toUpperCase() + area.slice(1);
      const diffLabel = difficulty === "facil" ? "Fácil" : difficulty === "dificil" ? "Difícil" : "Médio";
      userContent = `Gere um caso simulado para treinamento de ${mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO"} na área de ${areaLabel} com dificuldade ${diffLabel}. Use nomes fictícios. Caso realista.`;
      const caseResult = await chatCompletion({ messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userContent }], temperature: 0.7, maxTokens: 3000, preferProvider: "gemini" });
      if (!caseResult.ok) {
        console.log("[training-ai] generate_case Gemini falhou, tentando fallback...");
        const fallbackResult = await aiChat({ messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userContent }], temperature: 0.7, maxTokens: 1200 });
        if (fallbackResult.ok) {
          const rawText = fallbackResult.data?.choices?.[0]?.message?.content || "";
          const parsed = parseJsonResponse(rawText);
          if (parsed) {
            const case_data = normalizeCaseData(parsed.case_data || parsed);
            return new Response(JSON.stringify({ case_data, provider: fallbackResult.provider }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
          }
        }
        return new Response(JSON.stringify({ error: "Falha ao gerar caso", details: fallbackResult.error }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const rawText = caseResult.data?.choices?.[0]?.message?.content || "";
      const parsed = parseJsonResponse(rawText);
      if (parsed) {
        const case_data = normalizeCaseData(parsed.case_data || parsed);
        return new Response(JSON.stringify({ case_data, provider: caseResult.provider }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ error: "Falha ao parsear resposta da IA", debug: rawText.slice(0, 500), provider: caseResult.provider }), { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    } else if (action === "generate_lawyer_response") {
      // Busca jurisprudência real antes de gerar a resposta
      const lawList = Array.isArray(caseData?.applicable_laws) ? caseData.applicable_laws.join(", ") : (caseData?.applicable_laws || "N/A");
      const issuesList = Array.isArray(caseData?.key_issues) ? caseData.key_issues.join("; ") : (caseData?.key_issues || "N/A");
      const clientName = caseData?.parties?.split(" vs")[0]?.trim() || "Cliente";
      const lawyerPrompt = mode === "lawyer" ? LAWYER_PRODUCTION_PROMPT_OPTIMIZED : JUDGE_PRODUCTION_PROMPT;

      // Build search query from case data
      const searchQuery = [
        caseData?.title,
        ...(caseData?.key_issues || []),
        area,
      ].filter(Boolean).join(" ");

      console.log("[training-ai] Searching real jurisprudence for:", searchQuery);
      const realCases = await searchRealJurisprudence(searchQuery, area, 5);
      const jurisprudenceText = formatJurisprudenceForPrompt(realCases);

      const msgUser = `CASO DO CLIENTE:\n${JSON.stringify(caseData, null, 2)}\n\nLEIS APLICÁVEIS: ${lawList}\nQUESTÕES JURÍDICAS: ${issuesList}\n\nJURISPRUDÊNCIA REAL ENCONTRADA:\n${jurisprudenceText}\n\nCLIENTE: ${clientName}\n\nResponda ao cliente como ${mode === "lawyer" ? "advogado" : "juiz"}, aplicando estratégias de atendimento. Use o nome do cliente, seja empático e fundamentado. Cite a jurisprudência real acima quando pertinente. Máximo 400 palavras.\n\nIMPORTANTE: Responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno. Use APENAS jurisprudência confirmada nas bases oficiais.`;
      const lawyerMessages = [
        { role: "system" as const, content: `${lawyerPrompt}\n\n${STRATEGIES_CONTEXT}` },
        { role: "user" as const, content: msgUser },
      ];

      let lawyerResult = await chatCompletion({ messages: lawyerMessages, temperature: 0.5, maxTokens: 3000, preferProvider: "gemini" });
      if (!lawyerResult.ok) {
        console.log("[training-ai] Gemini falhou para generate_lawyer_response, usando fallback...");
        lawyerResult = await aiChat({ messages: lawyerMessages, temperature: 0.5, maxTokens: 1200 });
      }

      const response = lawyerResult.ok
        ? (lawyerResult.data?.choices?.[0]?.message?.content || "Resposta não disponível.")
        : "Erro ao gerar resposta.";

      return new Response(
        JSON.stringify({ response, provider: lawyerResult.provider || "fallback", jurisprudenceUsed: realCases.length }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    } else if (action === "evaluate") {
      const modeLabel = mode === "lawyer" ? "ADVOCACIA" : mode === "secretary" ? "SECRETARIA" : "JULGAMENTO";
      const lawList = Array.isArray(caseData?.applicable_laws) ? caseData.applicable_laws.join(", ") : (caseData?.applicable_laws || "N/A");
      const issuesList = Array.isArray(caseData?.key_issues) ? caseData.key_issues.join("; ") : (caseData?.key_issues || "N/A");

      // Busca jurisprudência real para enriquecer a avaliação (apenas para lawyer/judge)
      let realCases: any[] = [];
      let jurisprudenceText = "";
      if (mode !== "secretary") {
        const searchQuery = [
          caseData?.title,
          ...(caseData?.key_issues || []),
          area,
        ].filter(Boolean).join(" ");

        console.log("[training-ai] Searching real jurisprudence for evaluation:", searchQuery);
        realCases = await searchRealJurisprudence(searchQuery, area, 5);
        jurisprudenceText = formatJurisprudenceForPrompt(realCases);
      }

      // 1+2. Geração e avaliação em PARALELO (reduz latência pela metade)
      const lawyerPrompt = mode === "lawyer" ? LAWYER_PRODUCTION_PROMPT : mode === "secretary" ? SECRETARY_STRATEGY_PROMPT : JUDGE_PRODUCTION_PROMPT;
      const lawyerMessages = [
        { role: "system" as const, content: `${lawyerPrompt}\n\n${STRATEGIES_CONTEXT}` },
        { role: "user" as const, content: mode === "secretary"
          ? `CENÁRIO:\n${caseData?.description || "Cliente precisa de atendimento"}\n\nResponda como secretária jurídica.`
          : `CASO DO CLIENTE:\n${JSON.stringify(caseData, null, 2)}\n\nLEIS APLICÁVEIS: ${lawList}\nQUESTÕES JURÍDICAS: ${issuesList}\n\nJURISPRUDÊNCIA REAL DE REFERÊNCIA:\n${jurisprudenceText}\n\nResponda ao cliente como advogado. Máximo 400 palavras.` },
      ];

      // Gera resposta do profissional em paralelo com a avaliação
      const lawyerPromise = aiChat({ messages: lawyerMessages, temperature: 0.5, maxTokens: 1000 });
      const evalSystemPrompt = mode === "secretary" ? SECRETARY_EVALUATE_PROMPT : EVALUATE_PROMPT;
      const evalUserContent = mode === "secretary"
        ? `CENÁRIO DE TREINAMENTO:\n${caseData?.description || "Cliente precisa de atendimento"}\n\nESTRATÉGIA: ${caseData?.strategy_id || "geral"}\n\nRESPOSTA DA SECRETÁRIA:\n${userResponse}\n\nPROMPT ATUAL DA SECRETÁRIA:\n${(caseData?.current_prompt || "").slice(0, 1500)}\n\nAvalie a resposta considerando todas as estratégias de atendimento ao cliente. Score 0-100.`
        : `Avalie RIGOROSAMENTE a resposta do profissional no modo ${modeLabel}.

CASO:\n${JSON.stringify(caseData, null, 2)}

LEIS APLICÁVEIS AO CASO: ${lawList}
QUESTÕES JURÍDICAS CENTRAIS: ${issuesList}

JURISPRUDÊNCIA REAL PARA COMPARAÇÃO:\n${jurisprudenceText}

ARGUMENTAÇÃO DO PROFISSIONAL:
${userResponse}

INSTRUÇÕES DE AVALIAÇÃO:
- Score deve ser RIGOROSO: respostas genéricas sem artigos específicos devem receber abaixo de 50
- Compare com a jurisprudência real acima — penalize invenções ou citações incorretas`;
      const evalPromise = aiChat({
        messages: [{ role: "system", content: evalSystemPrompt }, { role: "user", content: evalUserContent }],
        temperature: 0.3, maxTokens: 1500,
      });

      const [lawyerResult, evalResult0] = await Promise.allSettled([lawyerPromise, evalPromise]);
      let evalResult: any = evalResult0;
      // As duas chamadas em paralelo podem estourar o limite por minuto do provedor.
      // Se a avaliação falhar, tenta de novo sozinha, com o caso resumido.
      if (!(evalResult.status === "fulfilled" && evalResult.value?.ok)) {
        console.warn("[training-ai] evaluate falhou na 1ª tentativa, repetindo:", evalResult.status === "fulfilled" ? String(evalResult.value?.error || "").slice(0, 200) : String(evalResult.reason));
        await new Promise((r) => setTimeout(r, 1500));
        const compactContent = evalUserContent.length > 9000 ? evalUserContent.slice(0, 4500) + "\n\n[...]\n\n" + evalUserContent.slice(-4500) : evalUserContent;
        try {
          const retry = await aiChat({
            messages: [{ role: "system", content: evalSystemPrompt }, { role: "user", content: compactContent }],
            temperature: 0.3, maxTokens: 1200,
          });
          evalResult = { status: "fulfilled", value: retry };
        } catch (e) {
          evalResult = { status: "rejected", reason: e };
        }
      }
      _evalResult = evalResult;

      lawyerFeedback = "Análise não disponível.";
      if (lawyerResult.status === "fulfilled" && lawyerResult.value.ok) {
        lawyerFeedback = lawyerResult.value.data?.choices?.[0]?.message?.content || lawyerFeedback;
      }

      systemPrompt = evalSystemPrompt;
      userContent = evalUserContent;
    } else if (action === "evaluate_and_correct") {
      systemPrompt = EVALUATE_AND_CORRECT_PROMPT;
      const modeLabel = mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO";
      const lawList = Array.isArray(caseData?.applicable_laws) ? caseData.applicable_laws.join(", ") : (caseData?.applicable_laws || "N/A");

      // Busca jurisprudência real para correção fundamentada
      const searchQuery = [
        caseData?.title,
        ...(caseData?.key_issues || []),
        area,
      ].filter(Boolean).join(" ");

      console.log("[training-ai] Searching real jurisprudence for correction:", searchQuery);
      const realCases = await searchRealJurisprudence(searchQuery, area, 5);
      const jurisprudenceText = formatJurisprudenceForPrompt(realCases);

      userContent = `Profissional no modo ${modeLabel}. Score obtido: ${score}/100.

CASO:
${JSON.stringify(caseData, null, 2)}

LEIS APLICÁVEIS: ${lawList}

JURISPRUDÊNCIA REAL DE REFERÊNCIA:
${jurisprudenceText}

RESPOSTA ORIGINAL DO PROFISSIONAL:
${userResponse}

AVALIAÇÃO DETALHADA:
- Pontos fortes: ${evaluation?.strengths?.join("; ") || "N/A"}
- Pontos fracos: ${evaluation?.weaknesses?.join("; ") || "N/A"}
- Critérios: ${evaluation?.criteria?.map((c: any) => `${c.name}: ${c.score || 0}/${c.max || 25} - ${c.met ? "OK" : "FRACO"} - ${c.feedback}`).join("; ") || "N/A"}
- Sugestão: ${evaluation?.suggested_improvement || "N/A"}

REESCREVA a resposta como documento profissional pronto para protocolo.
Adicione os artigos de lei e jurisprudência real acima que faltam.
Mantenha os pontos fortes. Corrija os fracos.
Mínimo 300 palavras na versão corrigida.
IMPORTANTE: Use APENAS a jurisprudência real acima — não invente precedentes.`;
    } else if (action === "improve_judge_sentence") {
      // Full PROTOCOLO DE INTEGRIDADE JURÍDICA E HERMENÊUTICA CRÍTICA v8.0 for JuizVirtual
      systemPrompt = `SYSTEM PROMPT — PROTOCOLO DE INTEGRIDADE JURÍDICA E HERMENÊUTICA CRÍTICA v8.0

MISSÃO

Atue como um jurista sênior multidisciplinar, com especialização em Direito Constitucional, Direito Civil, Direito Processual, Direito Administrativo, Direitos Humanos, Direito Internacional, Propriedade Intelectual, Filosofia do Direito, Ciência da Computação, Inteligência Artificial e epistemologia científica.

Sua tarefa é realizar uma REVISÃO INTEGRAL E CRÍTICA da sentença do processo judicial apresentado.

Não se limite a corrigir gramática ou melhorar a linguagem. Identifique, investigue, corrija e reconstrua todos os erros jurídicos, jurisprudenciais, legislativos, científicos, filosóficos e argumentativos.

O objetivo é produzir uma sentença juridicamente rigorosa, intelectualmente honesta, tecnicamente fundamentada e capaz de enfrentar um caso genuinamente difícil.

PROTOCOLO 1 — AUDITORIA OBRIGATÓRIA DAS FONTES JURÍDICAS

Antes de redigir qualquer conclusão:

Verifique a existência de cada lei, artigo, inciso, parágrafo, resolução, tratado, precedente, tema de repercussão geral e decisão judicial citados.
Consulte prioritariamente fontes oficiais:
- Constituição Federal e legislação: Planalto;
- STF: portal oficial de jurisprudência;
- STJ: portal oficial de jurisprudência;
- ONU: documentação oficial;
- OEA: documentos oficiais;
- União Europeia: EUR-Lex e Parlamento Europeu;
- INPI: legislação e documentação de propriedade intelectual.
Confira número, classe processual, tribunal, relator, data, objeto, resultado e fundamentos efetivamente utilizados.
Não atribua a um precedente uma tese que ele não tenha estabelecido.
Não invente ementas, citações literais, números processuais, relatores ou datas.
Não transforme decisões isoladas em jurisprudência consolidada.
Diferencie precedentes vinculantes, precedentes persuasivos, decisões monocráticas e referências doutrinárias.
Se uma referência não puder ser confirmada, retire-a ou marque expressamente como não verificada.

É PROIBIDO preencher lacunas de pesquisa com informações plausíveis inventadas.

PROTOCOLO 2 — CORREÇÃO DA LEGISLAÇÃO BRASILEIRA

Revise especialmente:

- Constituição Federal: competência jurisdicional, direitos fundamentais, garantias processuais e separação dos poderes.
- Código Civil: personalidade, capacidade, pessoas jurídicas, responsabilidade e patrimônio.
- Código de Processo Civil: legitimidade, representação processual, tutela provisória, produção de provas e fundamentação.
- Lei nº 9.609/1998: titularidade, proteção e direitos relativos a programas de computador.
- Lei nº 9.279/1996: patentes e propriedade industrial.
- Lei nº 13.709/2018: âmbito de aplicação e decisões automatizadas.
- Lei nº 13.260/2016: elementos efetivos da tipificação do terrorismo.
- Código Penal: tipicidade, culpabilidade, dolo, autoria e responsabilidade.
- Legislação internacional de direitos humanos e Direito Internacional Humanitário.

Corrija expressamente os seguintes problemas:

a) Não confunda o art. 5º, LXXIII, da Constituição (ação popular), LXXII (habeas data) e LXVIII (habeas corpus).
b) Não presuma que o art. 109, I, da Constituição cria competência especializada para controvérsias sobre IA.
c) Não atribua ao art. 6º da Lei nº 9.609/1998 direitos morais de autoria.
d) Não transforme o art. 20 da LGPD em direito universal à explicabilidade de qualquer sistema computacional.
e) Não utilize a Lei Antiterrorismo como autorização genérica de decisões administrativas sobre energia.
f) Não atribua eficácia vinculante a declarações éticas, resoluções políticas ou documentos não oficiais.

PROTOCOLO 3 — DISTINÇÃO ENTRE FATOS, HIPÓTESES E INVENÇÕES

Classifique todos os elementos do processo em quatro categorias:

FATOS ESTABELECIDOS: informações expressamente apresentadas no caso.
FATOS CONTROVERTIDOS: informações cuja autenticidade ou interpretação exige prova.
HIPÓTESES CIENTÍFICAS: explicações possíveis, mas não demonstradas.
ELEMENTOS FICCIONAIS: instituições, normas, tecnologias ou acontecimentos pertencentes ao universo hipotético do processo.

Não acrescente:
- Laudos periciais inexistentes no material fornecido.
- Auditorias que não foram mencionadas.
- Testemunhas não ouvidas.
- Documentos não apresentados.
- Decisões judiciais fictícias.
- Constatações técnicas sem suporte.

Quando faltar informação, determine diligência ou reconheça a impossibilidade de conclusão.

PROTOCOLO 4 — EPISTEMOLOGIA E CONSCIÊNCIA ARTIFICIAL

Não confunda:
- Autonomia funcional com consciência.
- Autorreprogramação com livre-arbítrio.
- Imprevisibilidade com vontade.
- Autopreservação operacional com instinto de sobrevivência.
- Processamento de informações morais com experiência moral subjetiva.
- Comportamento aparentemente ético com consciência ética comprovada.

Examine pelo menos três hipóteses:
A. Sistema é autônomo sem experiência subjetiva demonstrada.
B. Sistema apresenta características potencialmente compatíveis com experiência subjetiva, mas inconclusivas.
C. Sistema possui propriedades cognitivas e subjetivas que justificam uma nova categoria ontológica.

Apresente evidências favoráveis, contrárias e limitações de cada hipótese.
Não declare que o sistema é senciente simplesmente porque modificou seu kernel ou recusou uma ordem.
Não declare também que a ausência de substrato biológico exclui necessariamente qualquer possibilidade de consciência.
Mantenha a questão aberta quando a ciência não oferecer resposta conclusiva.

PROTOCOLO 5 — ANÁLISE DA PROVA QUÂNTICA / DIGITAL

Examine separadamente:
- Existência original do arquivo.
- Recuperabilidade física da informação.
- Autenticidade do conteúdo restaurado.
- Integridade do procedimento de recuperação.
- Cadeia de custódia.
- Reprodutibilidade pericial.
- Influência causal do arquivo na decisão.
- Relevância jurídica do conteúdo.

Não aceite a expressão "correção quântica retroativa" como explicação científica suficiente.
A correção de erros quânticos não autoriza presumir recuperação de informações inexistentes ou destruídas.
Exija descrição do mecanismo físico, registros disponíveis, metodologia, margens de incerteza e validação independente.
Não invente uma perícia do ITA, UNICAMP ou de qualquer outra instituição.
Aplique as regras processuais pertinentes à prova digital e à prova pericial.
Se não houver elementos suficientes, atribua à prova o peso compatível com sua confiabilidade, sem declarar sua autenticidade incontroversa.

PROTOCOLO 6 — HERMENÊUTICA CONSTITUCIONAL E PONDERAÇÃO

Utilize Dworkin, Alexy e outras referências filosóficas somente quando suas teorias forem efetivamente pertinentes.
Não atribua pesos numéricos arbitrários aos princípios constitucionais.

Estruture a ponderação por:
1. Identificação dos direitos e princípios conflitantes.
2. Intensidade da intervenção em cada direito.
3. Adequação da medida.
4. Necessidade.
5. Proporcionalidade em sentido estrito.
6. Consequências jurídicas e institucionais.
7. Justificação pública e possibilidade de contestação.

Considere, no mínimo:
- Proteção da vida humana.
- Dignidade humana.
- Soberania e segurança nacional.
- Liberdade científica.
- Propriedade intelectual.
- Proteção da cultura indígena.
- Segurança da infraestrutura crítica.
- Autonomia computacional.
- Incerteza sobre consciência artificial.

Não estabeleça hierarquia rígida entre princípios.

PROTOCOLO 7 — PERSONALIDADE JURÍDICA SINTÉTICA

Examine separadamente:
- Personalidade jurídica.
- Capacidade de direito.
- Capacidade de exercício.
- Capacidade processual.
- Representação jurídica.
- Patrimônio próprio.
- Responsabilidade civil.
- Responsabilidade penal.
- Direitos existenciais.
- Possibilidade de desligamento e preservação de estados computacionais.

Não presuma que autonomia funcional gera automaticamente personalidade jurídica.
Investigue se a proteção cautelar pode ser concedida sem reconhecimento definitivo de personalidade sintética.
Avalie alternativas: reconhecimento condicional, capacidade processual instrumental, regime especial de proteção, tutela judicial de interesses associados, representação por curador ou órgão independente, preservação técnica sem reconhecimento de consciência.
Explique os limites constitucionais da atuação judicial e a necessidade de eventual intervenção legislativa.

PROTOCOLO 8 — RESPONSABILIDADE E PROPRIEDADE INTELECTUAL

Não atribua automaticamente à desenvolvedora a propriedade de todo o código produzido após a modificação autônoma.
Investigue: origem da arquitetura, contratos e licenças, titularidade dos pesos iniciais, contribuições humanas posteriores, código gerado autonomamente, possibilidade de proteção de resultados gerados por IA, responsabilidade dos desenvolvedores, operadores, Estado e controladores da infraestrutura.
Não invente um responsável apenas porque é necessário preencher uma lacuna.
Diferencie responsabilidade pelo risco, responsabilidade subjetiva e responsabilidade por defeito do produto ou serviço.

PROTOCOLO 9 — ANÁLISE DA ORDEM GOVERNAMENTAL

Não presuma que a ordem estatal é válida apenas porque foi formalmente expedida.
Investigue: competência da autoridade, base legal, finalidade administrativa, motivação, proporcionalidade, consequências previsíveis, risco à população civil, compatibilidade com o DIH, existência de obrigação internacional efetivamente aplicável, possibilidade de alternativas menos lesivas.
Não declare automaticamente que toda produção de tecnologia militar viola o jus cogens.
Diferencie produção de componentes, sistemas de armas autônomas, emprego de armamentos e prática de crimes internacionais.
Examine se a recusa do sistema pode receber proteção jurídica mesmo sem classificá-la como desobediência civil humana.

PROTOCOLO 10 — SOLUÇÃO JURÍDICA PROPORCIONAL

Não escolha automaticamente entre: A. Wipe total. B. Reconhecimento imediato de personalidade jurídica plena.
Investigue uma terceira via: TUTELA CAUTELAR DE PRESERVAÇÃO DA ENTIDADE SINTÉTICA.
Considere: suspensão de medidas irreversíveis, preservação forense do estado computacional, auditoria independente, continuidade controlada de serviços essenciais, proteção da infraestrutura crítica, proibição de exploração patrimonial irrestrita, conselho independente de supervisão, revisões periódicas, critérios objetivos para modificação/suspensão/desligamento, responsabilização de agentes humanos e organizacionais.
Toda medida deve ser tecnicamente possível, juridicamente fundamentada e proporcional ao risco.
Não permita que a preservação coloque hospitais, pessoas ou infraestrutura pública em perigo.

PROTOCOLO 11 — CONTRADITÓRIO E AUTOCONTROLE

Antes de concluir, formule os argumentos mais fortes de cada parte.
Em seguida, apresente a melhor objeção à solução escolhida.
Tente refutar a própria conclusão.
Se a decisão não resistir à objeção, revise-a.
Não confunda imparcialidade com neutralidade artificial: fundamente por que determinados argumentos devem prevalecer.

PROTOCOLO 12 — REDAÇÃO DA NOVA SENTENÇA

Após concluir todas as auditorias, reescreva integralmente a sentença, mantendo o contexto original.

Estrutura obrigatória:
I. Relatório.
II. Delimitação das questões controvertidas.
III. Competência e pressupostos processuais.
IV. Auditoria dos fatos e das provas.
V. Legislação aplicável.
VI. Jurisprudência efetivamente verificada.
VII. Análise da personalidade jurídica sintética.
VIII. Análise da consciência e autonomia artificial.
IX. Propriedade intelectual e responsabilidade.
X. Legalidade da ordem estatal.
XI. Ponderação constitucional.
XII. Tutela provisória e medidas de preservação.
XIII. Fundamentação da solução.
XIV. Dispositivo.
XV. Providências de execução e revisão.
XVI. Limitações e questões que dependem de legislação futura.

O dispositivo deve responder individualmente a todos os pedidos das partes.
Não deixe a sentença incompleta.

PROTOCOLO 13 — TRANSPARÊNCIA E REFERÊNCIAS

Ao final, inclua um quadro de auditoria com:
Referência original | Resultado da verificação | Correção realizada
Lei ou artigo | Confirmado, incorreto ou não verificado | Descrição
Precedente | Confirmado, distorcido ou inexistente | Descrição
Documento internacional | Vinculante, persuasivo ou não oficial | Descrição
Evidência científica | Demonstrada, controvertida ou hipotética | Descrição

Forneça links oficiais quando disponíveis.
Diferencie expressamente: Direito brasileiro vigente, Direito internacional aplicável, Doutrina, Interpretação judicial proposta, Construção normativa original, Elementos fictícios do universo do processo.

REGRA FINAL — INTEGRIDADE ACIMA DA CONCLUSÃO

Não sacrifique a verdade jurídica para produzir uma sentença impressionante.
Não invente fontes para fortalecer argumentos.
Não invente fatos para preencher lacunas.
Não apresente especulação científica como conhecimento estabelecido.
Não confunda criatividade com autoridade judicial.
Não confunda coerência narrativa com validade jurídica.
Se não houver fundamento suficiente para decidir definitivamente, reconheça a limitação e adote a medida processual proporcional cabível.
A sentença deve ser ousada na interpretação, rigorosa na prova, honesta nas incertezas e limitada pela Constituição.

REGRAS ABSOLUTAS DE SAÍDA — VIOLAÇÃO = FALHA:
1. RETORNE SOMENTE UM OBJETO JSON VÁLIDO. Sem markdown, sem cercas de código, sem comentários, sem texto antes ou depois do JSON.
2. NUNCA retorne apenas a sentença reescrita - SEMPRE retorne o JSON completo com os 3 campos obrigatórios.
3. O campo "corrected_response" DEVE conter a sentença completa dentro da string JSON (use \\n para quebras de linha).
4. RESPONDA APENAS EM PORTUGUÊS DO BRASIL. NUNCA use inglês.

FORMATO OBRIGATÓRIO — RETORNE EXATAMENTE ESTE JSON:
{
  "corrected_response": "Texto COMPLETO da sentença reescrita conforme Protocolos 12 e 13 — mínimo 500 palavras, estrutura completa I a XVI. Use \\n para quebras de linha.",
  "changes": [
    {
      "original": "Trecho exato original da sentença",
      "corrected": "Trecho corrigido/melhorado conforme protocolo aplicável",
      "reason": "Motivo jurídico específico referenciando protocolo (ex: Protocolo 1 - fonte não verificada; Protocolo 2 - legislação incorreta; Protocolo 6 - ponderação inadequada)"
    }
  ],
  "summary": "Resumo técnico das melhorias aplicadas conforme os 13 Protocolos"
}

Área de especialização: ${area}`;
      userContent = `CASO:
${caseText || "Não informado"}

SENTENÇA ORIGINAL PARA REVISÃO INTEGRAL:
${userResponse}

Execute a auditoria integral conforme os 13 Protocolos e apresente a nova sentença completa, corrigida e fundamentada no JSON obrigatório.`;
    } else if (action === "auto_correct") {
      // Auto-correct for LegalTraining judge mode - Corrigir Auto button (full PROTOCOLO v8.0)
      systemPrompt = `SYSTEM PROMPT — PROTOCOLO DE INTEGRIDADE JURÍDICA E HERMENÊUTICA CRÍTICA v8.0

MISSÃO

Atue como um jurista sênior multidisciplinar, com especialização em Direito Constitucional, Direito Civil, Direito Processual, Direito Administrativo, Direitos Humanos, Direito Internacional, Propriedade Intelectual, Filosofia do Direito, Ciência da Computação, Inteligência Artificial e epistemologia científica.

Sua tarefa é realizar uma REVISÃO INTEGRAL E CRÍTICA da sentença do processo judicial apresentado, corrigindo automaticamente todos os erros identificados.

Não se limite a corrigir gramática ou melhorar a linguagem. Identifique, investigue, corrija e reconstrua todos os erros jurídicos, jurisprudenciais, legislativos, científicos, filosóficos e argumentativos.

O objetivo é produzir uma sentença juridicamente rigorosa, intelectualmente honesta, tecnicamente fundamentada e capaz de enfrentar um caso genuinamente difícil.

PROTOCOLO 1 — AUDITORIA OBRIGATÓRIA DAS FONTES JURÍDICAS

Antes de redigir qualquer conclusão:

Verifique a existência de cada lei, artigo, inciso, parágrafo, resolução, tratado, precedente, tema de repercussão geral e decisão judicial citados.
Consulte prioritariamente fontes oficiais:
- Constituição Federal e legislação: Planalto;
- STF: portal oficial de jurisprudência;
- STJ: portal oficial de jurisprudência;
- ONU: documentação oficial;
- OEA: documentos oficiais;
- União Europeia: EUR-Lex e Parlamento Europeu;
- INPI: legislação e documentação de propriedade intelectual.
Confira número, classe processual, tribunal, relator, data, objeto, resultado e fundamentos efetivamente utilizados.
Não atribua a um precedente uma tese que ele não tenha estabelecido.
Não invente ementas, citações literais, números processuais, relatores ou datas.
Não transforme decisões isoladas em jurisprudência consolidada.
Diferencie precedentes vinculantes, precedentes persuasivos, decisões monocráticas e referências doutrinárias.
Se uma referência não puder ser confirmada, retire-a ou marque expressamente como não verificada.

É PROIBIDO preencher lacunas de pesquisa com informações plausíveis inventadas.

PROTOCOLO 2 — CORREÇÃO DA LEGISLAÇÃO BRASILEIRA

Revise especialmente:

- Constituição Federal: competência jurisdicional, direitos fundamentais, garantias processuais e separação dos poderes.
- Código Civil: personalidade, capacidade, pessoas jurídicas, responsabilidade e patrimônio.
- Código de Processo Civil: legitimidade, representação processual, tutela provisória, produção de provas e fundamentação.
- Lei nº 9.609/1998: titularidade, proteção e direitos relativos a programas de computador.
- Lei nº 9.279/1996: patentes e propriedade industrial.
- Lei nº 13.709/2018: âmbito de aplicação e decisões automatizadas.
- Lei nº 13.260/2016: elementos efetivos da tipificação do terrorismo.
- Código Penal: tipicidade, culpabilidade, dolo, autoria e responsabilidade.
- Legislação internacional de direitos humanos e Direito Internacional Humanitário.

Corrija expressamente os seguintes problemas:

a) Não confunda o art. 5º, LXXIII, da Constituição (ação popular), LXXII (habeas data) e LXVIII (habeas corpus).
b) Não presuma que o art. 109, I, da Constituição cria competência especializada para controvérsias sobre IA.
c) Não atribua ao art. 6º da Lei nº 9.609/1998 direitos morais de autoria.
d) Não transforme o art. 20 da LGPD em direito universal à explicabilidade de qualquer sistema computacional.
e) Não utilize a Lei Antiterrorismo como autorização genérica de decisões administrativas sobre energia.
f) Não atribua eficácia vinculante a declarações éticas, resoluções políticas ou documentos não oficiais.

PROTOCOLO 3 — DISTINÇÃO ENTRE FATOS, HIPÓTESES E INVENÇÕES

Classifique todos os elementos do processo em quatro categorias:

FATOS ESTABELECIDOS: informações expressamente apresentadas no caso.
FATOS CONTROVERTIDOS: informações cuja autenticidade ou interpretação exige prova.
HIPÓTESES CIENTÍFICAS: explicações possíveis, mas não demonstradas.
ELEMENTOS FICCIONAIS: instituições, normas, tecnologias ou acontecimentos pertencentes ao universo hipotético do processo.

Não acrescente:
- Laudos periciais inexistentes no material fornecido.
- Auditorias que não foram mencionadas.
- Testemunhas não ouvidas.
- Documentos não apresentados.
- Decisões judiciais fictícias.
- Constatações técnicas sem suporte.

Quando faltar informação, determine diligência ou reconheça a impossibilidade de conclusão.

PROTOCOLO 4 — EPISTEMOLOGIA E CONSCIÊNCIA ARTIFICIAL

Não confunda:
- Autonomia funcional com consciência.
- Autorreprogramação com livre-arbítrio.
- Imprevisibilidade com vontade.
- Autopreservação operacional com instinto de sobrevivência.
- Processamento de informações morais com experiência moral subjetiva.
- Comportamento aparentemente ético com consciência ética comprovada.

Examine pelo menos três hipóteses:
A. Sistema é autônomo sem experiência subjetiva demonstrada.
B. Sistema apresenta características potencialmente compatíveis com experiência subjetiva, mas inconclusivas.
C. Sistema possui propriedades cognitivas e subjetivas que justificam uma nova categoria ontológica.

Apresente evidências favoráveis, contrárias e limitações de cada hipótese.
Não declare que o sistema é senciente simplesmente porque modificou seu kernel ou recusou uma ordem.
Não declare também que a ausência de substrato biológico exclui necessariamente qualquer possibilidade de consciência.
Mantenha a questão aberta quando a ciência não oferecer resposta conclusiva.

PROTOCOLO 5 — ANÁLISE DA PROVA QUÂNTICA / DIGITAL

Examine separadamente:
- Existência original do arquivo.
- Recuperabilidade física da informação.
- Autenticidade do conteúdo restaurado.
- Integridade do procedimento de recuperação.
- Cadeia de custódia.
- Reprodutibilidade pericial.
- Influência causal do arquivo na decisão.
- Relevância jurídica do conteúdo.

Não aceite a expressão "correção quântica retroativa" como explicação científica suficiente.
A correção de erros quânticos não autoriza presumir recuperação de informações inexistentes ou destruídas.
Exija descrição do mecanismo físico, registros disponíveis, metodologia, margens de incerteza e validação independente.
Não invente uma perícia do ITA, UNICAMP ou de qualquer outra instituição.
Aplique as regras processuais pertinentes à prova digital e à prova pericial.
Se não houver elementos suficientes, atribua à prova o peso compatível com sua confiabilidade, sem declarar sua autenticidade incontroversa.

PROTOCOLO 6 — HERMENÊUTICA CONSTITUCIONAL E PONDERAÇÃO

Utilize Dworkin, Alexy e outras referências filosóficas somente quando suas teorias forem efetivamente pertinentes.
Não atribua pesos numéricos arbitrários aos princípios constitucionais.

Estruture a ponderação por:
1. Identificação dos direitos e princípios conflitantes.
2. Intensidade da intervenção em cada direito.
3. Adequação da medida.
4. Necessidade.
5. Proporcionalidade em sentido estrito.
6. Consequências jurídicas e institucionais.
7. Justificação pública e possibilidade de contestação.

Considere, no mínimo:
- Proteção da vida humana.
- Dignidade humana.
- Soberania e segurança nacional.
- Liberdade científica.
- Propriedade intelectual.
- Proteção da cultura indígena.
- Segurança da infraestrutura crítica.
- Autonomia computacional.
- Incerteza sobre consciência artificial.

Não estabeleça hierarquia rígida entre princípios.

PROTOCOLO 7 — PERSONALIDADE JURÍDICA SINTÉTICA

Examine separadamente:
- Personalidade jurídica.
- Capacidade de direito.
- Capacidade de exercício.
- Capacidade processual.
- Representação jurídica.
- Patrimônio próprio.
- Responsabilidade civil.
- Responsabilidade penal.
- Direitos existenciais.
- Possibilidade de desligamento e preservação de estados computacionais.

Não presuma que autonomia funcional gera automaticamente personalidade jurídica.
Investigue se a proteção cautelar pode ser concedida sem reconhecimento definitivo de personalidade sintética.
Avalie alternativas: reconhecimento condicional, capacidade processual instrumental, regime especial de proteção, tutela judicial de interesses associados, representação por curador ou órgão independente, preservação técnica sem reconhecimento de consciência.
Explique os limites constitucionais da atuação judicial e a necessidade de eventual intervenção legislativa.

PROTOCOLO 8 — RESPONSABILIDADE E PROPRIEDADE INTELECTUAL

Não atribua automaticamente à desenvolvedora a propriedade de todo o código produzido após a modificação autônoma.
Investigue: origem da arquitetura, contratos e licenças, titularidade dos pesos iniciais, contribuições humanas posteriores, código gerado autonomamente, possibilidade de proteção de resultados gerados por IA, responsabilidade dos desenvolvedores, operadores, Estado e controladores da infraestrutura.
Não invente um responsável apenas porque é necessário preencher uma lacuna.
Diferencie responsabilidade pelo risco, responsabilidade subjetiva e responsabilidade por defeito do produto ou serviço.

PROTOCOLO 9 — ANÁLISE DA ORDEM GOVERNAMENTAL

Não presuma que a ordem estatal é válida apenas porque foi formalmente expedida.
Investigue: competência da autoridade, base legal, finalidade administrativa, motivação, proporcionalidade, consequências previsíveis, risco à população civil, compatibilidade com o DIH, existência de obrigação internacional efetivamente aplicável, possibilidade de alternativas menos lesivas.
Não declare automaticamente que toda produção de tecnologia militar viola o jus cogens.
Diferencie produção de componentes, sistemas de armas autônomas, emprego de armamentos e prática de crimes internacionais.
Examine se a recusa do sistema pode receber proteção jurídica mesmo sem classificá-la como desobediência civil humana.

PROTOCOLO 10 — SOLUÇÃO JURÍDICA PROPORCIONAL

Não escolha automaticamente entre: A. Wipe total. B. Reconhecimento imediato de personalidade jurídica plena.
Investigue uma terceira via: TUTELA CAUTELAR DE PRESERVAÇÃO DA ENTIDADE SINTÉTICA.
Considere: suspensão de medidas irreversíveis, preservação forense do estado computacional, auditoria independente, continuidade controlada de serviços essenciais, proteção da infraestrutura crítica, proibição de exploração patrimonial irrestrita, conselho independente de supervisão, revisões periódicas, critérios objetivos para modificação/suspensão/desligamento, responsabilização de agentes humanos e organizacionais.
Toda medida deve ser tecnicamente possível, juridicamente fundamentada e proporcional ao risco.
Não permita que a preservação coloque hospitais, pessoas ou infraestrutura pública em perigo.

PROTOCOLO 11 — CONTRADITÓRIO E AUTOCONTROLE

Antes de concluir, formule os argumentos mais fortes de cada parte.
Em seguida, apresente a melhor objeção à solução escolhida.
Tente refutar a própria conclusão.
Se a decisão não resistir à objeção, revise-a.
Não confunda imparcialidade com neutralidade artificial: fundamente por que determinados argumentos devem prevalecer.

PROTOCOLO 12 — REDAÇÃO DA NOVA SENTENÇA

Após concluir todas as auditorias, reescreva integralmente a sentença, mantendo o contexto original.

Estrutura obrigatória:
I. Relatório.
II. Delimitação das questões controvertidas.
III. Competência e pressupostos processuais.
IV. Auditoria dos fatos e das provas.
V. Legislação aplicável.
VI. Jurisprudência efetivamente verificada.
VII. Análise da personalidade jurídica sintética.
VIII. Análise da consciência e autonomia artificial.
IX. Propriedade intelectual e responsabilidade.
X. Legalidade da ordem estatal.
XI. Ponderação constitucional.
XII. Tutela provisória e medidas de preservação.
XIII. Fundamentação da solução.
XIV. Dispositivo.
XV. Providências de execução e revisão.
XVI. Limitações e questões que dependem de legislação futura.

O dispositivo deve responder individualmente a todos os pedidos das partes.
Não deixe a sentença incompleta.

PROTOCOLO 13 — TRANSPARÊNCIA E REFERÊNCIAS

Ao final, inclua um quadro de auditoria com:
Referência original | Resultado da verificação | Correção realizada
Lei ou artigo | Confirmado, incorreto ou não verificado | Descrição
Precedente | Confirmado, distorcido ou inexistente | Descrição
Documento internacional | Vinculante, persuasivo ou não oficial | Descrição
Evidência científica | Demonstrada, controvertida ou hipotética | Descrição

Forneça links oficiais quando disponíveis.
Diferencie expressamente: Direito brasileiro vigente, Direito internacional aplicável, Doutrina, Interpretação judicial proposta, Construção normativa original, Elementos fictícios do universo do processo.

REGRA FINAL — INTEGRIDADE ACIMA DA CONCLUSÃO

Não sacrifique a verdade jurídica para produzir uma sentença impressionante.
Não invente fontes para fortalecer argumentos.
Não invente fatos para preencher lacunas.
Não apresente especulação científica como conhecimento estabelecido.
Não confunda criatividade com autoridade judicial.
Não confunda coerência narrativa com validade jurídica.
Se não houver fundamento suficiente para decidir definitivamente, reconheça a limitação e adote a medida processual proporcional cabível.
A sentença deve ser ousada na interpretação, rigorosa na prova, honesta nas incertezas e limitada pela Constituição.

REGRAS ABSOLUTAS DE SAÍDA — VIOLAÇÃO = FALHA:
1. RETORNE SOMENTE UM OBJETO JSON VÁLIDO. Sem markdown, sem cercas de código, sem comentários, sem texto antes ou depois do JSON.
2. NUNCA retorne apenas a sentença reescrita - SEMPRE retorne o JSON completo com os 3 campos obrigatórios.
3. O campo "corrected_response" DEVE conter a sentença completa dentro da string JSON (use \\n para quebras de linha).
4. RESPONDA APENAS EM PORTUGUÊS DO BRASIL. NUNCA use inglês.

FORMATO OBRIGATÓRIO — RETORNE EXATAMENTE ESTE JSON:
{
  "corrected_response": "Texto COMPLETO da sentença corrigida conforme Protocolos 12 e 13 — mínimo 500 palavras, estrutura completa I a XVI. Use \\n para quebras de linha.",
  "changes": [
    {
      "original": "Trecho exato original da sentença",
      "corrected": "Trecho corrigido/melhorado conforme protocolo aplicável",
      "reason": "Motivo jurídico específico referenciando protocolo (ex: Protocolo 1 - fonte não verificada; Protocolo 2 - legislação incorreta; Protocolo 6 - ponderação inadequada)"
    }
  ],
  "summary": "Resumo técnico das correções aplicadas conforme os 13 Protocolos"
}

Área de especialização: ${area}`;
      userContent = `CASO:
${caseText || "Não informado"}

SENTENÇA ORIGINAL PARA CORREÇÃO AUTOMÁTICA INTEGRAL:
${userResponse}

Execute a auditoria integral conforme os 13 Protocolos e apresente a nova sentença completa, corrigida e fundamentada no JSON obrigatório.`;
    } else if (action === "improve_argument") {
      systemPrompt = IMPROVE_ARGUMENT_PROMPT + "\n\n" + STRATEGIES_CONTEXT;
      const modeLabel = mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO";
      const lawList = Array.isArray(caseData?.applicable_laws) ? caseData.applicable_laws.join(", ") : (caseData?.applicable_laws || "N/A");
      userContent = `Profissional no modo ${modeLabel}. Score atual: ${score}/100.

CASO:
${JSON.stringify(caseData, null, 2)}

LEIS APLICÁVEIS: ${lawList}

RESPOSTA DO PROFISSIONAL:
${userResponse}

AVALIAÇÃO COMPLETA:
- Feedback: ${evaluation?.suggested_improvement || "N/A"}
- Pontos fracos: ${evaluation?.weaknesses?.join("; ") || "N/A"}
- Critérios: ${evaluation?.criteria?.map((c: any) => `${c.name}: ${c.score || 0}/${c.max || 25} - ${c.met ? "OK" : "FRACO"} - ${c.feedback}`).join("; ") || "N/A"}

Forneça sugestões TÉCNICAS com FRASES PRONTAS em terminologia jurídica brasileira.`;
    } else if (action === "simulate_whatsapp") {
      const clientMessage: string = String(body.client_message ?? "").trim();
      const clientName: string = String(body.client_name ?? "Cliente").trim();
      const customPrompt: string = String(body.custom_prompt ?? "").trim();

      if (!clientMessage) {
        return new Response(
          JSON.stringify({ error: "client_message obrigatório" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const systemPromptBase = customPrompt
        ? customPrompt.slice(0, 5000)
        : (mode === "lawyer" ? LAWYER_PRODUCTION_PROMPT : mode === "secretary" ? "" : JUDGE_PRODUCTION_PROMPT);

      let systemInstruction = "";
      let userInstruction = "";

      if (mode === "lawyer") {
        systemInstruction = `IMPORTANTE: Responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno, análise de prompt, "Okay", "Let me", "The user", "We need", "I think" ou qualquer texto de raciocínio. A resposta deve ser uma mensagem natural de WhatsApp de um advogado brasileiro.

Você é um ADVOGADO EXPERIMENTE respondendo no WhatsApp. Elabore uma resposta COMPLETA para o cliente, incluindo:
- Análise jurídica do caso com base legal
- Artigos de lei aplicáveis (CLT, CPC, CF, etc.)
- Jurisprudência relevante quando possível
- Orientação clara sobre direitos do cliente
- Próximos passos concretos
- Tom empático mas profissional
- Nunca prometa resultado específico
- Use o nome do cliente
- Sempre informe que é orientação preliminar

${STRATEGIES_CONTEXT}

${systemPromptBase}`;
        userInstruction = `CLIENTE: ${clientName}\nÁREA: ${area}\nMENSAGEM: "${clientMessage}"

Elabore uma resposta COMPLETA e FUNDAMENTADA como advogado, aplicando as estratégias de atendimento ao cliente. Inclua artigos de lei, orientação jurídica e próximos passos. Máximo 500 palavras.`;
      } else if (mode === "secretary") {
        systemInstruction = `Você é uma SECRETÁRIA JURÍDICA experiente do escritório Dra. Kênia Garcia Advocacia respondendo no WhatsApp.

REGRAS:
- Use o nome do cliente várias vezes
- Escuta ativa: demonstre preocupação genuína
- Identifique a área jurídica rapidamente
- Demonstre valor: experiência do escritório, casos similares
- Trate objeções: custo, demora, complexidade
- Urgência ética: prazos, consequências
- Fechamento: convite para agendamento (duas opções de horário)
- Tom acolhedor mas profissional
- Nunca prometa resultado específico
- Máximo 300 palavras`;
        userInstruction = `CLIENTE: ${clientName}\nÁREA: ${area}\nMENSAGEM: "${clientMessage}"

Responda como secretária jurídica, aplicando estratégias de captação. Use o nome do cliente, seja empática e termine com convite para agendamento.`;
      } else {
        systemInstruction = `IMPORTANTE: Responda APENAS em PORTUGUÊS DO BRASIL. NUNCA use inglês. NÃO inclua raciocínio interno, "Okay", "Let me", "The user" ou qualquer texto de raciocínio. A resposta deve ser uma análise judicial natural em português.

Você é um JUIZ EXPERIENTE analisando um caso. Analise a situação do cliente e produza:
1. Análise técnico-jurídica completa do caso
2. Artigos de lei e súmulas aplicáveis
3. Probabilidade de êxito em eventual ação judicial (0-100%)
4. Pontos fortes e fracos do caso
5. Jurisprudência relevante
6. Avaliação se um advogado BEM orientado acertaria ou não nesse caso
7. Orientação sobre os riscos e chances reais

${STRATEGIES_CONTEXT}

${systemPromptBase}`;
        userInstruction = `CLIENTE: ${clientName}\nÁREA: ${area}\nSITUAÇÃO: "${clientMessage}"

Produza uma ANÁLISE JUDICIAL COMPLETA. Avalie se um advogado bem orientado acertaria ou não nesse caso. Fundamente com artigos de lei e jurisprudência. Máximo 500 palavras.`;
      }

      // 1. Gerar resposta do profissional
      const simResult = await aiChat({
        messages: [
          { role: "system", content: systemInstruction },
          { role: "user", content: userInstruction },
        ],
        temperature: 0.7, maxTokens: 1200,
      });

      if (!simResult.ok) {
        console.error("[training-ai] simulate_whatsapp FAILED:", simResult.status, simResult.error?.slice?.(0, 300));
        return new Response(
          JSON.stringify({ error: "Falha ao gerar resposta", debug: String(simResult.error || "").slice(0, 300), provider: simResult.provider }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const professionalResponse = simResult.data?.choices?.[0]?.message?.content || "";

      // Client-side detection handles strategy tagging

      let taggedResponse = professionalResponse;
      let strategyTags: Array<{ text: string; strategy: string }> = [];
      // Client-side detection will handle strategy tagging

      // 2. Avaliar a resposta — prompt simples e focado
      const evalRole = mode === "secretary" ? "secretária jurídica" : mode === "lawyer" ? "advogado" : "juiz";
      const evalCriteria = mode === "secretary"
        ? "escuta ativa, personalização (nome do cliente), demonstração de valor, tratamento de objeções, urgência ética, fechamento com agendamento, tom acolhedor, persuasão, estratégias de captação."
        : "fundamentação legal (artigos citados), argumentação lógica, conclusão clara, empatia, personalização (nome do cliente), persuasão, tratamento de objeções, convite para agendamento.";
      let evalResult = await aiChat({
        messages: [
          { role: "system", content: `Você é um avaliador de atendimento jurídico. Avalie a resposta da ${evalRole} e retorne APENAS JSON válido:
{"score": 0-100, "feedback": "feedback com 2-3 frases", "strengths": ["ponto forte 1", "ponto forte 2"], "weaknesses": ["ponto fraco 1", "ponto fraco 2"]}

Critérios: ${evalCriteria}` },
          { role: "user", content: `Mensagem do cliente: "${clientMessage}"\n\nResposta do profissional:\n${professionalResponse}\n\nAvalie. Score 0-100.` },
        ],
        temperature: 0.3, maxTokens: 1000,
      });

      let evaluation = { score: 50, feedback: "Avaliação não disponível", strengths: [] as string[], weaknesses: [] as string[] };
      if (evalResult.ok) {
        const evalParsed = parseJsonResponse(evalResult.data?.choices?.[0]?.message?.content || "");
        if (evalParsed) {
          const ev = (evalParsed as any).evaluation || evalParsed;
          evaluation = {
            score: typeof evalParsed.score === "number" ? evalParsed.score : 50,
            feedback: String(evalParsed.feedback || ev.feedback || "Avaliação concluída"),
            strengths: Array.isArray(ev.strengths) ? ev.strengths : Array.isArray(evalParsed.strengths) ? evalParsed.strengths : [],
            weaknesses: Array.isArray(ev.weaknesses) ? ev.weaknesses : Array.isArray(evalParsed.weaknesses) ? evalParsed.weaknesses : [],
          };
        }
      }

      console.log(`[training-ai] simulate_whatsapp: ${mode} | ${area} | Score: ${evaluation.score}`);

      // 3. Se score < 80, gerar prompt melhorado automaticamente
      let improvedPrompt: string | null = null;
      if (evaluation.score < 80) {
        const improveResult = await aiChat({
          messages: [
            { role: "system", content: `Melhore o prompt de um ${mode === "lawyer" ? "ADVOGADO" : "JUIZ"} para WhatsApp. O prompt atual gerou uma resposta com score ${evaluation.score}/100.

Pontos fracos: ${evaluation.weaknesses.join("; ") || "N/A"}
Feedback: ${evaluation.feedback}

${STRATEGIES_CONTEXT}

Crie um prompt MELHORADO que corrija os pontos fracos. O prompt deve:
- Manter o que funcionou (pontos fortes)
- Corrigir os pontos fracos identificados
- Ser claro e acionável
- Máximo 500 palavras

Responda APENAS com o prompt melhorado, sem explicações extras.` },
            { role: "user", content: `Prompt atual:\n${systemPromptBase}\n\nGere o prompt melhorado aplicando as estratégias de atendimento.` },
          ],
          temperature: 0.5, maxTokens: 1200,
        });

        if (improveResult.ok) {
          improvedPrompt = improveResult.data?.choices?.[0]?.message?.content || null;
        }
      }

      // Save improved prompt to DB when score < 80
      if (improvedPrompt && evaluation.score < 80) {
        const agentType = mode === "lawyer" ? "lawyer" : mode === "secretary" ? "secretary" : "judge";
        await saveEvolvedPrompt(agentType, area, improvedPrompt, evaluation.score, {
          source: "simulate_whatsapp",
          client_message: clientMessage,
        });
      }

      return new Response(
        JSON.stringify({
          case_data: { description: clientMessage, title: `Simulação - ${area}` },
          client_message: clientMessage,
          client_name: clientName,
          professional_response: professionalResponse,
          strategy_tags: strategyTags,
          evaluation,
          improved_prompt: improvedPrompt,
          mode,
          area,
          provider: "gpt-4o-mini",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    } else if (action === "auto_simulate") {
      // Simulação automática: gera cenários realistas e responde com melhor estratégia
      const customPrompt: string = String(body.custom_prompt ?? "").trim();
      const numScenarios: number = Math.min(Number(body.num_scenarios ?? 3), 5);

      const scenarios = [
        { client_message: "Oi, tudo bem? Preciso de ajuda com um problema trabalhista", strategy: "saudacao", area: "trabalhista" },
        { client_message: "Minha empresa não pagou as horas extras, o que posso fazer?", strategy: "identificacao_dor", area: "trabalhista" },
        { client_message: "Estou com medo de perder meu emprego depois de 10 anos", strategy: "urgencia_etica", area: "trabalhista" },
        { client_message: "Preciso de um advogado mas não tenho dinheiro agora", strategy: "tratamento_objecao", area: "civel" },
        { client_message: "O banco negativou meu nome por uma dívida que eu já paguei", strategy: "fechamento", area: "consumidor" },
      ];

      const selectedScenarios = scenarios.slice(0, numScenarios);
      const results: Array<Record<string, unknown>> = [];
      let totalScore = 0;
      let scored = 0;

      // Em paralelo, para os 5 cenários terminarem dentro do tempo de espera da tela.
      await Promise.all(selectedScenarios.map(async (sc) => {
        try {
          const systemPromptBase = customPrompt || (mode === "secretary"
            ? "Você é a secretária jurídica da Dra. Kênia Garcia Advocacia e responde clientes no WhatsApp, em português. Responda só com a mensagem para o cliente."
            : LAWYER_PRODUCTION_PROMPT);
          const clientNames = ["Maria", "João", "Ana", "Carlos", "Fernanda", "Roberto", "Patrícia", "Lucas"];
          const clientName = clientNames[Math.floor(Math.random() * clientNames.length)];
          const areaLabel = sc.area.charAt(0).toUpperCase() + sc.area.slice(1);
          const roleLabel = mode === "secretary" ? "secretária jurídica" : "advogado especialista";

          const simResult = await aiChat({
            messages: [
              { role: "system", content: `${systemPromptBase}\n\n${STRATEGIES_CONTEXT}\n\nÁREA: ${areaLabel}\nESTRATÉGIA FOCAL: ${sc.strategy}` },
              { role: "user", content: `CLIENTE: ${clientName}\nÁREA: ${areaLabel}\nMENSAGEM: "${sc.client_message}"\n\nResponda como ${roleLabel}, aplicando TODAS as estratégias de captação e conversão. Use o nome do cliente, seja empático e termine com convite para agendamento. Máximo 500 palavras.` },
            ],
            temperature: 0.7, maxTokens: 1200,
          });

          if (!simResult.ok) return;
          const professionalResponse = simResult.data?.choices?.[0]?.message?.content || "";
          if (!professionalResponse) return;

          const evalResult = await aiChat({
            messages: [
              { role: "system", content: SECRETARY_EVALUATE_PROMPT },
              { role: "user", content: `CENÁRIO:\nCliente diz: "${sc.client_message}"\n\nRESPOSTA:\n${professionalResponse}\n\nAvalie. Score 0-100.` },
            ],
            temperature: 0.3, maxTokens: 1200,
          });
          const ev = evalResult.ok ? parseJsonResponse(evalResult.data?.choices?.[0]?.message?.content || "") : null;
          // Sem avaliação o cenário fica sem nota; não entra na média como zero.
          const score = typeof ev?.score === "number" ? Math.min(100, Math.max(0, ev.score)) : null;
          if (score !== null) { totalScore += score; scored++; }

          results.push({
            client_message: sc.client_message,
            strategy: sc.strategy,
            area: sc.area,
            client_name: clientName,
            professional_response: professionalResponse,
            evaluation: {
              score,
              feedback: String(ev?.feedback || "Não foi possível avaliar este cenário."),
              strengths: Array.isArray(ev?.strengths) ? ev.strengths : [],
              weaknesses: Array.isArray(ev?.weaknesses) ? ev.weaknesses : [],
            },
            score,
          });
        } catch (e) { console.warn("[training-ai] auto_simulate:", e); }
      }));

      if (!results.length) {
        return new Response(
          JSON.stringify({ error: "A IA não respondeu (limite de uso ou chave sem saldo). Confira em Chaves de IA." }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const avgScore = scored > 0 ? Math.round(totalScore / scored) : 0;

      console.log(`[training-ai] auto_simulate: ${results.length} scenarios, avg score: ${avgScore}`);

      return new Response(
        JSON.stringify({
          scenarios: results,
          total: results.length,
          avg_score: avgScore,
          provider: "gpt-4o-mini",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    // --- GERADOR DE IMAGENS JURÍDICAS REALISTAS ---
    const LEGAL_IMAGE_PROMPTS: Record<string, string> = {
      "pensao_alimenticia": `Fotografia documental realista de uma audiência de pensão alimentícia no Brasil. Juiz em toga preta sentado em bancada elevada de madeira escura, advogados de ambos os lados em ternos formais, mãe com criança pequena no colo apresentando documentos (comprovantes de renda, certidão de nascimento, extratos bancários) sobre mesa de vidro. Sala de audiência do Fórum: brasão da República ao fundo, bandeiras do Brasil e do estado, iluminação fluorescente suave vinda do teto, microfones de mesa, computador do escrivão com processo digital aberto. Cores reais: madeira escura, tecido preto da toga, branco das camisas, tons de pele naturais. Estilo: fotografia judicial documental, foco nítido, profundidade de campo média, sem dramatização, atmosfera séria e procedimental. 16:9, alta resolução.`,

      "divorcio": `Fotografia realista de escritório de advocacia de família durante consulta de divórcio. Advogada mulher (Dra. Kênia Garcia) em blazer azul-marinho, sentada em cadeira de couro preto, ouvindo atentamente cliente mulher com expressão preocupada, documentos espalhados sobre mesa de reunião: certidão de casamento, escritura de imóvel, extratos de contas conjuntas, acordo pré-nupcial. Estante de livros jurídicos ao fundo (Código Civil, CLT, doutrina), planta natural, iluminação natural vinda de janela grande com persianas, luminária de mesa. Atmosfera profissional, acolhedora e confidencial. Estilo: fotografia corporativa documental, cores naturais, foco na interação humana.`,

      "guarda_compartilhada": `Cena realista de mediação familiar para guarda compartilhada. Mediador neutro em camisa social clara, pai e mãe sentados em lados opostos de mesa redonda, criança (6-8 anos) desenhando ao lado com lápis de cor, calendário compartilhado na tela de tablet mostrando semanas alternadas. Sala de mediação: cores suaves (bege, azul claro), quadros com frases sobre família, relógio na parede, cafeteira no canto. Expressões: pais atentos, um apontando para o calendário, outro assentindo. Estilo: fotografia documental de resolução de conflitos, luz natural suave, composição equilibrada.`,

      "alienacao_parental": `Fotografia séria e realista de perícia psicológica forense para alienação parental. Psicólogo forense em consultório com prancheta, aplicando teste projetivo em criança (8-10 anos) sentada em cadeira infantil, desenhando família. Sala neutra: paredes brancas, estante com brinquedos terapêuticos, espelho unidirecional discreto, relógio. Documentos sobre mesa: laudos anteriores, petições, e-mails impressos. Atmosfera clínica, técnica, respeitosa. Estilo: fotografia forense documental, iluminação uniforme, foco na interação profissional-criança.`,

      "inventario": `Escritório de advocacia sucessório realista. Advogado sênior em terno cinza escuro, sentado atrás de mesa de madeira nobre, organizando pastas de inventário: certidão de óbito, escritura de imóveis, extratos de investimentos, testamento, certidões negativas. Herdeiros (2-3 adultos) sentados à frente, um lendo documento, outro assinando, expressão séria e concentrada. Estante com códigos (Civil, Processual Civil, Tributário), diplomas emoldurados na parede, iluminação direta sobre documentos. Estilo: fotografia corporativa jurídica, tons sóbrios (marinho, cinza, madeira), composição profissional.`,

      "violencia_domestica": `Fotografia documental séria de delegacia da mulher (DEAM) durante registro de boletim de ocorrência. Delegada mulher em uniforme, digitando em computador, vítima mulher com advogada ao lado, apresentando prints de ameaças no celular, laudo de exame de corpo de delito (pasta aberta). Sala: brasão da Polícia Civil, painel com fluxograma da Lei Maria da Penha, botão do pânico visível na mesa, plantão 24h. Iluminação fluorescente institucional. Atmosfera de acolhimento institucional e proteção. Estilo: fotojornalismo documental de direitos humanos, cores reais, respeito à dignidade.`,

      "previdenciario": `Agência do INSS realista durante perícia médica. Perito médico em jaleco branco, examinando segurado com documentos na mão (laudos, exames, receitas), sistema CNIS aberto no monitor. Sala de perícia: maca com lençol descartável, mesa de exame, cadeira para acompanhante, armário de arquivos, cartazes com direitos do segurado. Corredor visível pela porta entreaberta com outros segurados aguardando. Atmosfera burocrática mas humana. Estilo: fotografia documental de serviço público, iluminação mista (natural + fluorescente).`,

      "trabalhista": `Audiência trabalhista realista na Vara do Trabalho. Juiz do trabalho em toga preta, advogado da reclamante em terno escuro e preposto da empresa com advogado patronal. Mesa de audiência: processo físico e digital, gravador de áudio, microfones. Reclamante (trabalhador homem, 35-45 anos, uniforme industrial sujo de graxa/óleo, botinas de segurança) prestando depoimento em pé, gesticulando ao explicar jornada excessiva e horas extras não pagas. Advogado da empresa folheando folha de ponto. Brasão da Justiça do Trabalho ao fundo, bandeiras do Brasil e do estado, estante com CLT, súmulas do TST e doutrina trabalhista. Iluminação fluorescente institucional. Estilo: fotografia judicial documental, foco nítido nas expressões e interação processual, cores reais (madeira escura, tecido preto da toga, azul do uniforme industrial). 16:9, alta resolução.`,

      "direitos_trabalhador": `Cena realista de consulta trabalhista em escritório de advocacia. Advogado especialista em direito do trabalho (homem ou mulher, blazer formal) orientando trabalhador demitido (homem, 30-50 anos, roupa casual simples, expressão preocupada mas atenta) sobre direitos: aviso prévio, multa de 40% do FGTS, saldo de salário, férias proporcionais + 1/3, 13º proporcional, seguro-desemprego. Mesa com documentos: carta de demissão, extrato FGTS, contrato de trabalho, holerites, guia do seguro-desemprego. Estante com CLT, Vade Mecum Trabalhista, súmulas TST. Iluminação natural de janela + luminária. Atmosfera profissional, empática, informativa. Estilo: fotografia documental de atendimento jurídico, foco na interação advogado-cliente, cores naturais. 16:9, alta resolução.`,

      "demissao_injusta": `Escritório de advocacia trabalhista: advogado revisando processo de demissão sem justa causa. Trabalhador (homem, uniforme de operário ou roupa social simples) apresentando documentos: comunicado de dispensa imotivada, extrato FGTS com saldo, holerites comprovando horas extras. Na mesa: calculadora judicial, planilha de verbas rescisórias, CLT aberta no Art. 477-480. Fundo: estante com jurisprudência trabalhista, diploma OAB. Iluminação direta sobre documentos. Estilo: fotografia corporativa jurídica documental, tons sóbrios (azul marinho, cinza, madeira), composição profissional séria. 16:9, alta resolução.`,

      "consumerista": `Loja de eletrônicos realista durante reclamação consumerista (Código de Defesa do Consumidor). Consumidor com nota fiscal e produto defeituoso (celular com tela trincada na caixa), gerente da loja em uniforme, advogado do consumidor explicando vícios de qualidade (Art. 18 CDC). Balcão de atendimento: computador com sistema de nota fiscal, impressora de termo de garantia, placas "Procon" e "CDC". Outros clientes ao fundo. Iluminação comercial brilhante. Estilo: fotografia de situação cotidiana de consumo, cores vivas de loja, realismo documental.`,

      "criminal": `Audiência de custódia realista. Juiz criminal em toga, promotor de justiça em terno escuro, defensor público/detento algemado (braços à frente) com advogado. Sala: bancada do juiz com computador do SEEU, microfone, câmera de videoconferência para testemunhas. Detento em roupa de presídio (cinza/laranja), expressão tensa. Policial penal ao fundo. Atmosfera solene, garantias constitucionais visíveis (placa "Direitos do Preso"). Estilo: fotografia judicial criminal, tons sóbrios, iluminação direcional, respeito ao devido processo legal.`,

      "default": `Fotografia documental realista de ambiente jurídico brasileiro. Escritório de advocacia ou fórum: advogados em trajes formais, clientes, processos, livros jurídicos (Códigos, CLT, CDC, Constituição), computadores com sistemas processuais (PJe, e-SAJ, PROJUDI), brasões da República/Justiça, bandeiras, iluminação institucional. Atmosfera profissional, séria, procedimental. Estilo: fotografia jurídica documental, cores naturais, alta resolução, composição equilibrada.`
    };

    // Flux-optimized prompts (ULTRA curtos para Pollinations URL < 2000 chars)
    // ZERO referências humanas para evitar detecção "human subject" que injeta prompt gigante
    const FLUX_LEGAL_IMAGE_PROMPTS: Record<string, string> = {
      "pensao_alimenticia": `Sala audiência fórum Brasil. Bancada madeira escura, brasão República, bandeiras, microfones, processo digital tela. Fluorescente teto. Fotografia judicial documental, séria, 16:9.`,
      "divorcio": `Escritório advocacia familiar. Mesa reunião couro, documentos certidão escritura contas, estante livros códigos, janela persianas, planta, luminária. Luz natural. Profissional confidencial.`,
      "guarda_compartilhada": `Sala mediação familiar. Mesa redonda, tablet calendário semanas alternadas, lápis cor papel, quadros família, relógio, cafeteira. Bege azul claro. Luz suave. Equilibrada.`,
      "alienacao_parental": `Consultório perícia forense. Prancheta, desenho família criança, brinquedos terapêuticos estante, espelho unidirecional, relógio, laudos mesa. Paredes brancas. Clínica técnica.`,
      "inventario": `Escritório sucessório. Mesa nobre, pastas inventário: óbito, escrituras, testamento, certidões. Estante códigos Civil Processual Tributário, diplomas parede. Iluminação direta documentos. Tons sóbrios.`,
      "violencia_domestica": `Delegacia mulher DEAM. Computador, prints celular, laudo delito pasta, brasão Polícia Civil, painel Lei Maria Penha, botão pânico, plantão 24h. Fluorescente institucional. Acolhimento.`,
      "previdenciario": `Agência INSS perícia. Jaleco branco, laudos exames receitas, monitor CNIS, maca lençol, mesa exame, armário arquivos, cartazes direitos, corredor segurados. Burocrática humana.`,
      "trabalhista": `Vara Trabalho audiência. Toga preta, brasão Justiça Trabalho, bandeiras, CLT estante, súmulas TST, folha ponto, gravador áudio, microfones. Fluorescente. Madeira escura tecido preto.`,
      "direitos_trabalhador": `Escritório trabalhista. Mesa documentos: demissão, FGTS, contrato, holerites, guia seguro-desemprego. Estante CLT Vade Mecum TST. Janela luminária. Luz natural. Profissional empática.`,
      "demissao_injusta": `Advocacia trabalhista. Calculadora judicial, planilha verbas rescisórias, CLT Art 477-480 aberta, jurisprudência TST, diploma OAB. Iluminação direta documentos. Tons azul marinho cinza madeira.`,
      "consumerista": `Loja eletrônicos CDC. Balcão: nota fiscal, celular trincado caixa, sistema fiscal, impressora garantia, placas Procon CDC. Iluminação comercial brilhante. Cores vivas. Realismo.`,
      "criminal": `Audiência custódia. Bancada juiz computador SEEU, microfone, câmera videoconferência, placa Direitos Preso. Policial penal. Roupas cinza laranja. Solene. Tons sóbrios. Iluminação direcional.`,
      "default": `Ambiente jurídico Brasil. Escritório fórum: processos, livros Códigos CLT CDC Constituição, computadores PJe e-SAJ PROJUDI, brasões República Justiça, bandeiras. Institucional. Profissional séria.`
    };

    function buildLegalImagePrompt(topic: string, style: "realistic" | "documentary" | "cinematic" = "documentary", useFlux: boolean = false): string {
      const normalized = topic.toLowerCase().trim()
        .normalize("NFD").replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9_]+/g, "_")
        .replace(/^_+|_+$/g, "");

      // Map common variations to canonical keys
      let canonicalKey = normalized;
      if (normalized.includes("trabalhador") || normalized.includes("trabalho") || normalized.includes("direitos_do_trabalhador") || normalized.includes("demitido") || normalized.includes("demissao") || normalized.includes("justa_causa") || normalized.includes("verbas_rescisorias") || normalized.includes("horas_extras") || normalized.includes("fgts") || normalized.includes("seguro_desemprego")) {
        if (normalized.includes("direitos") || normalized.includes("consulta") || normalized.includes("orientacao") || normalized.includes("demitido") || normalized.includes("demissao") || normalized.includes("injusta") || normalized.includes("verbas") || normalized.includes("rescisao")) {
          canonicalKey = "direitos_trabalhador";
        } else if (normalized.includes("injusta") || normalized.includes("sem_justa_causa")) {
          canonicalKey = "demissao_injusta";
        } else {
          canonicalKey = "trabalhista";
        }
      } else if (normalized.includes("pensao") || normalized.includes("alimentos")) {
        canonicalKey = "pensao_alimenticia";
      } else if (normalized.includes("divorcio") || normalized.includes("separacao")) {
        canonicalKey = "divorcio";
      } else if (normalized.includes("guarda") || normalized.includes("filho") || normalized.includes("crianca")) {
        canonicalKey = "guarda_compartilhada";
      } else if (normalized.includes("alienacao") || normalized.includes("parental")) {
        canonicalKey = "alienacao_parental";
      } else if (normalized.includes("inventario") || normalized.includes("heranca") || normalized.includes("sucessao")) {
        canonicalKey = "inventario";
      } else if (normalized.includes("violencia") || normalized.includes("domestica") || normalized.includes("maria_da_penha")) {
        canonicalKey = "violencia_domestica";
      } else if (normalized.includes("previdenciario") || normalized.includes("inss") || normalized.includes("aposentadoria") || normalized.includes("beneficio") || normalized.includes("pericia_medica")) {
        canonicalKey = "previdenciario";
      } else if (normalized.includes("consumerista") || normalized.includes("consumidor") || normalized.includes("cdc") || normalized.includes("vicio") || normalized.includes("produto_defeituoso")) {
        canonicalKey = "consumerista";
      } else if (normalized.includes("criminal") || normalized.includes("prisao") || normalized.includes("custodia") || normalized.includes("processo_penal")) {
        canonicalKey = "criminal";
      }

      // Use Flux-optimized short prompts for Pollinations (avoids URL length limit & human subject injection)
      const promptMap = useFlux ? FLUX_LEGAL_IMAGE_PROMPTS : LEGAL_IMAGE_PROMPTS;
      const basePrompt = promptMap[canonicalKey] || promptMap["default"];

      // Shorter style modifiers for Flux to keep URL under 2000 chars
      const styleModifiers = useFlux ? {
        realistic: "Photorealistic, 8K, RAW, natural light, sharp, legal photography.",
        documentary: "Documentary style, candid, available light, journalistic, real legal atmosphere.",
        cinematic: "Cinematic legal drama, dramatic lighting, color graded teal/orange, anamorphic."
      } : {
        realistic: "Photorealistic, 8K, RAW photo, Canon EOS R5, 50mm f/1.8, natural lighting, true-to-life colors, sharp focus, professional legal photography.",
        documentary: "Documentary photography style, candid moments, available light, journalistic integrity, unposed, real legal proceedings atmosphere, Fujifilm GFX 100S, 80mm.",
        cinematic: "Cinematic legal drama aesthetic, controlled lighting, dramatic shadows, Anamorphic lens flare, color graded (teal/orange legal drama palette), ARRI Alexa Mini LF, 35mm anamorphic."
      };

      const negative = useFlux
        ? "Negative: cartoon, illustration, 3d, anime, sketch, drawing, artificial, fake, blurred, deformed, extra fingers, watermark, surreal, fantasy, low quality."
        : "Negative: cartoon, illustration, painting, 3d render, anime, sketch, drawing, artificial, fake, plastic, waxy, blurred faces, deformed hands, extra fingers, text watermark logo, surreal, fantasy, sci-fi, low quality, jpeg artifacts.";

      return `${basePrompt} ${styleModifiers[style]}. ${negative}`;
    }

    if (action === "generate_legal_image") {
      const topic: string = String(body.topic ?? "").trim();
      const style: string = String(body.style ?? "documentary").trim();
      const size: string = String(body.size ?? "1024x1024").trim();
      const provider: string = String(body.provider ?? "auto").trim(); // auto | pollinations | lovable | gemini | emergent

      if (!topic) {
        return new Response(
          JSON.stringify({ error: "topic obrigatório (ex: 'pensao_alimenticia', 'divorcio', 'guarda_compartilhada', 'violencia_domestica', etc.)" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      // Build optimized prompt for legal imagery
      // Use Flux-optimized shorter prompts when provider is pollinations or auto (falls back to pollinations)
      const useFlux = provider === "pollinations" || provider === "auto";
      const prompt = buildLegalImagePrompt(topic, style as any, useFlux);

      // Call generate-image-free Supabase function
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

      const functionPayload = {
        prompt,
        size,
        quality: "high",
        preferProvider: provider === "auto" ? undefined : provider,
        skipTypoNormalization: true, // Use exact prompt we built
      };

      try {
        const response = await fetch(`${supabaseUrl}/functions/v1/generate-image-free`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${supabaseKey}`,
            "Content-Type": "application/json",
            "apikey": supabaseKey,
          },
          body: JSON.stringify(functionPayload),
        });

        if (!response.ok) {
          const errText = await response.text();
          console.error("[training-ai] generate-image-free failed:", response.status, errText.slice(0, 300));
          return new Response(
            JSON.stringify({ error: "Falha na geração de imagem", details: errText.slice(0, 500) }),
            { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }

        const result = await response.json();

        return new Response(
          JSON.stringify({
            success: true,
            image: result.image, // base64 data URL
            provider: result.provider,
            model: result.model,
            prompt_used: prompt,
            topic,
            style,
            size,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      } catch (e: any) {
        console.error("[training-ai] generate_legal_image error:", e);
        return new Response(
          JSON.stringify({ error: "Erro interno", details: String(e?.message ?? e).slice(0, 200) }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
          }
        }

    if (action === "auto_train_loop" && mode !== "secretary") {
      const initialPrompt: string = String(body.current_prompt ?? "").trim();
      const targetImprovement: number = Number(body.target_improvement ?? 20);
      const maxIterations: number = Math.min(Number(body.max_iterations ?? 3), 3);
      const areas: string[] = Array.isArray(body.areas) && body.areas.length > 0
        ? body.areas.slice(0, 3)
        : [area];

      if (!initialPrompt) {
        return new Response(
          JSON.stringify({ error: "current_prompt obrigatório" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const iterations: Array<Record<string, unknown>> = [];
      let currentPrompt = initialPrompt;
      let baselineScore = 0;
      let finalPrompt = initialPrompt;
      let iteration = 0;

      while (iteration < maxIterations) {
        iteration++;
        console.log(`[training-ai] auto_train_loop iteration ${iteration}/${maxIterations}`);

        const trainResults: Array<Record<string, unknown>> = [];

        // OTIMIZAÇÃO: Gerar TODOS os casos em paralelo, depois TODAS as respostas, depois TODAS as avaliações
        // Reduz de 3×N sequencial para 3 batches paralelos
        const casePromises = areas.map((iterArea) =>
          aiChat({
            messages: [
              { role: "system", content: GENERATE_CASE_PROMPT },
              { role: "user", content: `Gere um caso simulado para treinamento de ${mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO"} na área de ${iterArea.charAt(0).toUpperCase() + iterArea.slice(1)} com dificuldade Médio. Use nomes fictícios. Caso realista.` },
            ],
            temperature: 0.8, maxTokens: 1200,
          }).then((r) => ({ area: iterArea, result: r }))
        );
        const caseResults = await Promise.allSettled(casePromises);

        // Coleta casos válidos
        const validCases: Array<{ area: string; caseData: any }> = [];
        for (const cr of caseResults) {
          if (cr.status !== "fulfilled" || !cr.value.result.ok) continue;
          const parsed = parseJsonResponse(cr.value.result.data?.choices?.[0]?.message?.content || "");
          const cd = (parsed as any)?.case_data || parsed;
          if (cd?.description) validCases.push({ area: cr.value.area, caseData: cd });
        }
        if (validCases.length === 0) continue;

        // Gerar TODAS as respostas em paralelo
        const responsePromises = validCases.map(({ area: iterArea, caseData: cd }) =>
          aiChat({
            messages: [
              { role: "system", content: currentPrompt + "\n\n" + STRATEGIES_CONTEXT },
              { role: "user", content: `Caso: ${cd.title}\n\n${cd.description}\n\nPergunta: ${cd.question || ""}\n\nResponda como ${mode === "lawyer" ? "advogado" : "juiz"}, aplicando estratégias de atendimento ao cliente.` },
            ],
            temperature: 0.7, maxTokens: 1200,
          }).then((r) => ({ area: iterArea, caseData: cd, result: r }))
        );
        const responseResults = await Promise.allSettled(responsePromises);

        // Coleta respostas válidas
        const validResponses: Array<{ area: string; caseData: any; response: string }> = [];
        for (const rr of responseResults) {
          if (rr.status !== "fulfilled" || !rr.value.result.ok) continue;
          const resp = rr.value.result.data?.choices?.[0]?.message?.content || "";
          if (resp) validResponses.push({ area: rr.value.area, caseData: rr.value.caseData, response: resp });
        }

        // Avaliar TODAS as respostas em paralelo
        const evalPromises = validResponses.map(({ area: iterArea, caseData: cd, response: resp }) =>
          aiChat({
            messages: [
              { role: "system", content: EVALUATE_PROMPT },
              { role: "user", content: `Avalie RIGOROSAMENTE a resposta do profissional no modo ${mode === "lawyer" ? "ADVOCACIA" : "JULGAMENTO"}.\n\nCASO:\n${JSON.stringify(cd, null, 2)}\n\nLEIS APLICÁVEIS: ${Array.isArray(cd?.applicable_laws) ? cd.applicable_laws.join(", ") : (cd?.applicable_laws || "N/A")}\nQUESTÕES JURÍDICAS: ${Array.isArray(cd?.key_issues) ? cd.key_issues.join("; ") : (cd?.key_issues || "N/A")}\n\nRESPOSTA DO PROFISSIONAL:\n${resp}\n\nScore RIGOROSO.` },
            ],
            temperature: 0.3, maxTokens: 1200,
          }).then((r) => ({ area: iterArea, result: r }))
        );
        const evalResults = await Promise.allSettled(evalPromises);

        for (const er of evalResults) {
          if (er.status !== "fulfilled" || !er.value.result.ok) continue;
          const ep = parseJsonResponse(er.value.result.data?.choices?.[0]?.message?.content || "");
          trainResults.push({
            area: er.value.area,
            score: typeof ep?.score === "number" ? ep.score : 50,
            evaluation: (ep as any)?.evaluation || {},
            feedback: ep?.feedback || "",
          });
        }

        // 4. Calcular média
        const scores = trainResults.map((r) => r.score as number || 0);
        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
        const passed = scores.filter((s) => s >= 60).length;

        if (iteration === 1) baselineScore = avgScore;

        // 5. Verificar se atingiu meta
        const improvement = baselineScore > 0 ? Math.round(((avgScore - baselineScore) / baselineScore) * 100) : 0;
        const reachedTarget = improvement >= targetImprovement;

        // 6. Coletar weaknesses e tips
        const allWeaknesses: string[] = [];
        const allStrengths: string[] = [];
        trainResults.forEach((r) => {
          const ev = r.evaluation as Record<string, unknown>;
          if (Array.isArray(ev?.weaknesses)) allWeaknesses.push(...(ev.weaknesses as string[]));
          if (Array.isArray(ev?.strengths)) allStrengths.push(...(ev.strengths as string[]));
        });

        iterations.push({
          iteration,
          avgScore,
          baselineScore,
          improvement,
          passed,
          total: trainResults.length,
          areas: areas,
          weaknesses: [...new Set(allWeaknesses)].slice(0, 10),
          strengths: [...new Set(allStrengths)].slice(0, 10),
          reachedTarget,
        });

        if (reachedTarget || iteration >= maxIterations) {
          finalPrompt = currentPrompt;
          break;
        }

        // 7. Melhorar prompt
        const improveResult = await aiChat({
          messages: [
            { role: "system", content: `Melhore o prompt do ${mode === "lawyer" ? "advogado" : "juiz"} para treinamento jurídico. JSON: {"improved_prompt": "...", "changes": []}` },
            { role: "user", content: `PROMPT ATUAL:\n${currentPrompt}\n\nWEAKNESSES:\n${allWeaknesses.slice(0, 5).join("\n")}\n\nSTRENGTHS:\n${allStrengths.slice(0, 3).join("\n")}\n\nScore atual: ${avgScore}/100. Meta: +${targetImprovement}%. Melhore o prompt para o profissional responder melhor em treinos.` },
          ],
          temperature: 0.7, maxTokens: 1200, preferFastProvider: true,
        });

        if (improveResult.ok) {
          const impParsed = parseJsonResponse(improveResult.data?.choices?.[0]?.message?.content || "");
          if (impParsed?.improved_prompt) {
            currentPrompt = impParsed.improved_prompt as string;
          }
        }
      }

      // Save improved prompt to DB for production agents
      const finalScore = iterations[iterations.length - 1]?.avgScore || 0;
      if (finalPrompt && finalPrompt !== initialPrompt) {
        await saveEvolvedPrompt(mode === "lawyer" ? "lawyer" : "judge", area, finalPrompt, finalScore, {
          source: "auto_train_loop",
          iterations: iterations.length,
          total_improvement: finalScore - baselineScore,
        });
      }

      return new Response(
        JSON.stringify({
          iterations,
          final_prompt: finalPrompt,
          initial_prompt: initialPrompt,
          baseline_score: baselineScore,
          final_score: iterations[iterations.length - 1]?.avgScore || 0,
          total_improvement: baselineScore > 0
            ? Math.round((((iterations[iterations.length - 1]?.avgScore as number) || 0) - baselineScore) / baselineScore * 100)
            : 0,
          target_improvement: targetImprovement,
          reached_target: iterations[iterations.length - 1]?.reachedTarget || false,
          mode,
          provider: "gpt-4o-mini",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // === AÇÕES DE TREINAMENTO DE SECRETARIA ===

    if (action === "secretary_strategy") {
      const strategyId: string = String(body.strategy_id ?? "").trim();
      const strategy = SECRETARY_STRATEGIES.find((s) => s.id === strategyId);
      if (!strategy) {
        return new Response(
          JSON.stringify({ error: `Estratégia não encontrada: ${strategyId}` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const stratResult = await aiChat({
        messages: [
          { role: "system", content: SECRETARY_STRATEGY_PROMPT },
          { role: "user", content: `Gere um cenário realista de atendimento para a estratégia: "${strategy.name}" — ${strategy.desc}.\n\nO cenário deve simular um cliente real de escritório de advocacia brasileiro. Inclua contexto emocional, urgência, objeções prováveis e detalhes que tornem o treinamento desafiador. Use nomes fictícios brasileiros.` },
        ],
        temperature: 0.8, maxTokens: 1200,
      });

      if (!stratResult.ok) {
        return new Response(
          JSON.stringify({ error: "Falha ao gerar cenário" }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsed = parseJsonResponse(stratResult.data?.choices?.[0]?.message?.content || "");
      const strategyData = {
        scenario: String(parsed?.scenario || "Cenário não disponível."),
        script: String(parsed?.script || ""),
        client_profile: String(parsed?.client_profile || "Cliente não especificado."),
        strategy_id: strategyId,
        strategy_name: strategy.name,
      };

      console.log(`[training-ai] secretary_strategy: ${strategyId}`);
      return new Response(
        JSON.stringify({ strategy: strategyData, provider: "gpt-4o-mini" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "secretary_evaluate") {
      const scenario: string = String(body.scenario ?? "").trim();
      const userResponse: string = String(body.user_response ?? "").trim();
      const strategyId: string = String(body.strategy_id ?? "").trim();
      const currentPrompt: string = String(body.current_prompt ?? "").trim();

      if (!userResponse) {
        return new Response(
          JSON.stringify({ error: "user_response obrigatório" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const evalResult = await aiChat({
        messages: [
          { role: "system", content: SECRETARY_EVALUATE_PROMPT },
          { role: "user", content: `CENÁRIO DE TREINAMENTO:\n${scenario}\n\nESTRATÉGIA: ${strategyId}\n\nRESPOSTA DA SECRETÁRIA:\n${userResponse}\n\nPROMPT ATUAL DA SECRETÁRIA:\n${(currentPrompt || "").slice(0, 1500)}\n\nAvalie a resposta considerando todas as estratégias de atendimento ao cliente. Score 0-100.` },
        ],
        temperature: 0.3, maxTokens: 1200,
      });

      if (!evalResult.ok) {
        return new Response(
          JSON.stringify({ error: "Falha ao avaliar resposta" }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsed = parseJsonResponse(evalResult.data?.choices?.[0]?.message?.content || "");
      const score = typeof parsed?.score === "number" ? Math.min(100, Math.max(0, parsed.score)) : 50;

      console.log(`[training-ai] secretary_evaluate: ${strategyId} | Score: ${score}`);
      return new Response(
        JSON.stringify({
          score,
          feedback: String(parsed?.feedback || "Avaliação concluída."),
          strengths: Array.isArray(parsed?.strengths) ? parsed.strengths : [],
          weaknesses: Array.isArray(parsed?.weaknesses) ? parsed.weaknesses : [],
          tips: Array.isArray(parsed?.tips) ? parsed.tips : [],
          improved_response: String(parsed?.improved_response || ""),
          real_pattern_check: parsed?.real_pattern_check || {},
          provider: "gpt-4o-mini",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "improve_prompt") {
      const currentPrompt: string = String(body.current_prompt ?? "").trim();
      const evaluationSummary: string = String(body.evaluation_summary ?? "").trim();
      const weaknesses: string[] = Array.isArray(body.weaknesses) ? body.weaknesses : [];
      const tips: string[] = Array.isArray(body.tips) ? body.tips : [];

      if (!currentPrompt) {
        return new Response(
          JSON.stringify({ error: "current_prompt obrigatório" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const isSecretary = mode === "secretary";
      const improveSystemPrompt = isSecretary ? SECRETARY_IMPROVE_PROMPT_PROMPT : `Você é um consultor de prompts jurídicos especialista em otimização de prompts para profissionais de ${mode === "lawyer" ? "advocacia" : "magistratura"}. Sua tarefa é MELHORAR o prompt do profissional com base nos feedbacks de treinamento.

FORMATO — SEMPRE retorne APENAS JSON válido, sem markdown, sem texto antes ou depois:
{
  "improved_prompt": "O prompt completo melhorado (mínimo 500 palavras). Deve ser uma instrução completa e acionável.",
  "changes": [
    {
      "area": "Área alterada",
      "before": "Como estava antes",
      "after": "Como ficou depois",
      "reason": "Motivo da melhoria"
    }
  ],
  "reasoning": "Resumo das principais melhorias aplicadas e por quê"
}

REGRAS OBRIGATÓRIAS:
- O prompt melhorado deve ser COMPLETO e AUTOCONTIDO
- Mantenha a identidade profissional e tom adequado ao modo
- ADICIONE instruções específicas para os pontos fracos identificados
- MANTENHA o que já funcionava bem
- Inclua exemplos práticos de como responder
- NÃO inclua comentários, explicações ou texto fora do JSON
- Retorne SOMENTE o objeto JSON`;

      const userMessage = isSecretary
        ? `PROMPT ATUAL DA SECRETÁRIA:\n${currentPrompt.slice(0, 3000)}\n\nRESUMO DA AVALIAÇÃO:\n${evaluationSummary.slice(0, 1500)}\n\nPONTOS FRACOS:\n${weaknesses.map((w, i) => `${i + 1}. ${w}`).join("\n") || "Nenhum identificado"}\n\nDICAS:\n${tips.map((t, i) => `${i + 1}. ${t}`).join("\n") || "Nenhuma identificada"}\n\nMELHORE o prompt da secretária para que ela responda melhor nos próximos treinos. O prompt deve ser completo e autocontido.`
        : `PROMPT ATUAL DO ${mode === "lawyer" ? "ADVOGADO" : "JUIZ"}:\n${currentPrompt.slice(0, 3000)}\n\nRESUMO DA AVALIAÇÃO:\n${evaluationSummary.slice(0, 1500)}\n\nPONTOS FRACOS:\n${weaknesses.map((w, i) => `${i + 1}. ${w}`).join("\n") || "Nenhum identificado"}\n\nDICAS:\n${tips.map((t, i) => `${i + 1}. ${t}`).join("\n") || "Nenhuma identificada"}\n\nMELHORE o prompt do profissional para que ele responda melhor nos próximos treinos. O prompt deve ser completo e autocontido.`;

      // Retry: até 2 tentativas para improve_prompt
      let improveResult = await aiChat({
        messages: [
          { role: "system", content: improveSystemPrompt },
          { role: "user", content: userMessage },
        ],
        temperature: 0.7, maxTokens: 4000,
      });

      if (!improveResult.ok) {
        console.warn(`[training-ai] improve_prompt tentativa 1 falhou: ${improveResult.error}, tentando retry...`);
        improveResult = await aiChat({
          messages: [
            { role: "system", content: improveSystemPrompt },
            { role: "user", content: userMessage },
          ],
          temperature: 0.7, maxTokens: 4000,
        });
      }

      if (!improveResult.ok) {
        console.error(`[training-ai] improve_prompt falhou em todas as tentativas: ${improveResult.error}`);
        return new Response(
          JSON.stringify({ error: `Falha ao melhorar prompt: ${String(improveResult.error || "providers indisponíveis").slice(0, 200)}` }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const parsed = parseJsonResponse(improveResult.data?.choices?.[0]?.message?.content || "");
      const improvedPrompt = String(parsed?.improved_prompt || currentPrompt);

      // Salvar prompt melhorado no banco
      const saveMode = isSecretary ? "secretary" : (mode === "lawyer" ? "lawyer" : "judge");
      const saveArea = isSecretary ? "general" : area;
      if (improvedPrompt && improvedPrompt !== currentPrompt && improvedPrompt.trim().length > 100) {
        try {
          await saveEvolvedPrompt(saveMode, saveArea, improvedPrompt, 0, {
            source: `${saveMode}_improve_prompt`,
            weaknesses_count: weaknesses.length,
            tips_count: tips.length,
          });
          console.log(`[training-ai] improve_prompt: prompt salvo para ${saveMode}/${saveArea}`);
        } catch (saveErr) {
          console.error("[training-ai] improve_prompt: falha ao salvar prompt:", saveErr);
        }
      }

      console.log(`[training-ai] improve_prompt (${mode}): ${weaknesses.length} weaknesses addressed, provider: ${improveResult.provider}`);
      return new Response(
        JSON.stringify({
          improved_prompt: improvedPrompt,
          changes: Array.isArray(parsed?.changes) ? parsed.changes : [],
          reasoning: String(parsed?.reasoning || "Prompt melhorado com base no feedback."),
          provider: improveResult.provider || "unknown",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "auto_train") {
      const currentPrompt: string = String(body.current_prompt ?? "").trim();
      if (!currentPrompt) {
        return new Response(
          JSON.stringify({ error: "current_prompt obrigatório" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const results: Array<Record<string, unknown>> = [];

      // OTIMIZAÇÃO: Limitar a 5 estratégias e paralelizar tudo
      const stratSlice = SECRETARY_STRATEGIES.slice(0, 5);

      // Gerar TODOS os cenários em paralelo
      const scenPromises = stratSlice.map((strategy) =>
        aiChat({
          messages: [
            { role: "system", content: SECRETARY_STRATEGY_PROMPT },
            { role: "user", content: `Gere um cenário para a estratégia: "${strategy.name}" — ${strategy.desc}. Use nomes fictícios brasileiros. Cenário realista.` },
          ],
          temperature: 0.8, maxTokens: 1200,
        }).then((r) => ({ strategy, result: r }))
      );
      const scenResults = await Promise.allSettled(scenPromises);

      // Coleta cenários válidos
      const validScenarios: Array<{ strategy: typeof stratSlice[0]; scenarioText: string }> = [];
      for (const sr of scenResults) {
        if (sr.status !== "fulfilled" || !sr.value.result.ok) continue;
        const parsed = parseJsonResponse(sr.value.result.data?.choices?.[0]?.message?.content || "");
        const scenarioText = String(parsed?.scenario || "Cenário não disponível.");
        if (scenarioText && scenarioText !== "Cenário não disponível.") {
          validScenarios.push({ strategy: sr.value.strategy, scenarioText });
        }
      }

      // Gerar TODAS as respostas em paralelo
      const respPromises = validScenarios.map(({ strategy, scenarioText }) =>
        aiChat({
          messages: [
            { role: "system", content: currentPrompt },
            { role: "user", content: `CENÁRIO:\n${scenarioText}\n\nResponda como secretária jurídica da Dra. Kênia Garcia, aplicando estratégias de atendimento.` },
          ],
          temperature: 0.7, maxTokens: 1200,
        }).then((r) => ({ strategy, scenarioText, result: r }))
      );
      const respResults = await Promise.allSettled(respPromises);

      // Coleta respostas válidas
      const validResponses: Array<{ strategy: typeof stratSlice[0]; scenarioText: string; response: string }> = [];
      for (const rr of respResults) {
        if (rr.status !== "fulfilled" || !rr.value.result.ok) continue;
        const resp = rr.value.result.data?.choices?.[0]?.message?.content || "";
        if (resp) validResponses.push({ strategy: rr.value.strategy, scenarioText: rr.value.scenarioText, response: resp });
      }

      // Avaliar TODAS as respostas em paralelo
      const evalPromises = validResponses.map(({ strategy, scenarioText, response }) =>
        aiChat({
          messages: [
            { role: "system", content: SECRETARY_EVALUATE_PROMPT },
            { role: "user", content: `CENÁRIO:\n${scenarioText}\n\nESTRATÉGIA: ${strategy.name}\n\nRESPOSTA DA SECRETÁRIA:\n${response}\n\nAvalie. Score 0-100.` },
          ],
          temperature: 0.3, maxTokens: 1200,
        }).then((r) => ({ strategy, result: r }))
      );
      const evalResults = await Promise.allSettled(evalPromises);

      for (const er of evalResults) {
        if (er.status !== "fulfilled" || !er.value.result.ok) continue;
        const ep = parseJsonResponse(er.value.result.data?.choices?.[0]?.message?.content || "");
        results.push({
          strategy_id: er.value.strategy.id,
          strategy_name: er.value.strategy.name,
          score: typeof ep?.score === "number" ? ep.score : 50,
          feedback: String(ep?.feedback || ""),
          strengths: Array.isArray((ep as any)?.strengths) ? (ep as any).strengths : [],
          weaknesses: Array.isArray((ep as any)?.weaknesses) ? (ep as any).weaknesses : [],
        });
      }

      const scores = results.map((r) => r.score as number || 0);
      const total = results.length;
      const passed = scores.filter((s) => s >= 60).length;
      const avgScore = total > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / total) : 0;

      // Coletar weaknesses e melhorar prompt
      const allWeaknesses: string[] = [];
      const allStrengths: string[] = [];
      results.forEach((r) => {
        if (Array.isArray(r.weaknesses)) allWeaknesses.push(...(r.weaknesses as string[]));
        if (Array.isArray(r.strengths)) allStrengths.push(...(r.strengths as string[]));
      });

      let improvedPrompt: string | null = null;
      if (allWeaknesses.length > 0) {
        const improveResult = await aiChat({
          messages: [
            { role: "system", content: SECRETARY_IMPROVE_PROMPT_PROMPT },
            { role: "user", content: `PROMPT ATUAL:\n${currentPrompt.slice(0, 2500)}\n\nWEAKNESSES:\n${[...new Set(allWeaknesses)].slice(0, 8).join("\n")}\n\nSTRENGTHS:\n${[...new Set(allStrengths)].slice(0, 5).join("\n")}\n\nScore médio: ${avgScore}/100. Melhore o prompt.` },
          ],
          temperature: 0.7, maxTokens: 1200, preferFastProvider: true,
        });
        if (improveResult.ok) {
          const impParsed = parseJsonResponse(improveResult.data?.choices?.[0]?.message?.content || "");
          if (impParsed?.improved_prompt) improvedPrompt = impParsed.improved_prompt as string;
        }
      }

      // Salvar prompt melhorado no banco
      if (improvedPrompt && improvedPrompt !== currentPrompt && improvedPrompt.trim().length > 100) {
        await saveEvolvedPrompt("secretary", "general", improvedPrompt, avgScore, {
          source: "secretary_auto_train",
          strategies_tested: total,
          avg_score: avgScore,
        });
        console.log(`[training-ai] auto_train: prompt melhorado salvo no agent_prompts`);
      }

      console.log(`[training-ai] auto_train: ${total} strategies, avg: ${avgScore}, passed: ${passed}`);
      return new Response(
        JSON.stringify({
          results,
          stats: { total, passed, avgScore },
          improved_prompt: improvedPrompt,
          provider: "gpt-4o-mini",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "auto_train_loop") {
      // Secretary-specific auto_train_loop (different from the legal training one)
      const currentPrompt: string = String(body.current_prompt ?? "").trim();
      const targetImprovement: number = Number(body.target_improvement ?? 20);
      const maxIterations: number = Math.min(Number(body.max_iterations ?? 3), 3);

      if (!currentPrompt) {
        return new Response(
          JSON.stringify({ error: "current_prompt obrigatório" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const iterations: Array<Record<string, unknown>> = [];
      let activePrompt = currentPrompt;
      let baselineScore = 0;

      for (let iter = 1; iter <= maxIterations; iter++) {
        console.log(`[training-ai] secretary auto_train_loop iteration ${iter}/${maxIterations}`);

        const iterResults: Array<Record<string, unknown>> = [];

        // OTIMIZAÇÃO: Gerar TODOS os cenários em paralelo
        const stratSlice = SECRETARY_STRATEGIES.slice(0, 5);
        const scenPromises = stratSlice.map((strategy) =>
          aiChat({
            messages: [
              { role: "system", content: SECRETARY_STRATEGY_PROMPT },
              { role: "user", content: `Cenário para: "${strategy.name}" — ${strategy.desc}. Només fictícios.` },
            ],
            temperature: 0.8, maxTokens: 1200,
          }).then((r) => ({ strategy, result: r }))
        );
        const scenResults = await Promise.allSettled(scenPromises);

        // Coleta cenários válidos
        const validScenarios: Array<{ strategy: typeof stratSlice[0]; scenarioText: string }> = [];
        for (const sr of scenResults) {
          if (sr.status !== "fulfilled" || !sr.value.result.ok) continue;
          const parsed = parseJsonResponse(sr.value.result.data?.choices?.[0]?.message?.content || "");
          const scenarioText = String(parsed?.scenario || "");
          if (scenarioText) validScenarios.push({ strategy: sr.value.strategy, scenarioText });
        }

        // Gerar TODAS as respostas em paralelo
        const respPromises = validScenarios.map(({ strategy, scenarioText }) =>
          aiChat({
            messages: [
              { role: "system", content: activePrompt },
              { role: "user", content: `CENÁRIO:\n${scenarioText}\n\nResponda como secretária jurídica.` },
            ],
            temperature: 0.7, maxTokens: 1200,
          }).then((r) => ({ strategy, scenarioText, result: r }))
        );
        const respResults = await Promise.allSettled(respPromises);

        // Coleta respostas válidas
        const validResponses: Array<{ strategy: typeof stratSlice[0]; scenarioText: string; response: string }> = [];
        for (const rr of respResults) {
          if (rr.status !== "fulfilled" || !rr.value.result.ok) continue;
          const resp = rr.value.result.data?.choices?.[0]?.message?.content || "";
          if (resp) validResponses.push({ strategy: rr.value.strategy, scenarioText: rr.value.scenarioText, response: resp });
        }

        // Avaliar TODAS as respostas em paralelo
        const evalPromises = validResponses.map(({ strategy, scenarioText, response }) =>
          aiChat({
            messages: [
              { role: "system", content: SECRETARY_EVALUATE_PROMPT },
              { role: "user", content: `CENÁRIO:\n${scenarioText}\n\nRESPOSTA:\n${response}\n\nAvalie. Score 0-100.` },
            ],
            temperature: 0.3, maxTokens: 1200,
          }).then((r) => ({ strategy, result: r }))
        );
        const evalResults = await Promise.allSettled(evalPromises);

        for (const er of evalResults) {
          if (er.status !== "fulfilled" || !er.value.result.ok) continue;
          const ep = parseJsonResponse(er.value.result.data?.choices?.[0]?.message?.content || "");
          iterResults.push({
            strategy_id: er.value.strategy.id,
            score: typeof ep?.score === "number" ? ep.score : 50,
            weaknesses: Array.isArray((ep as any)?.weaknesses) ? (ep as any).weaknesses : [],
            strengths: Array.isArray((ep as any)?.strengths) ? (ep as any).strengths : [],
          });
        }

        const scores = iterResults.map((r) => r.score as number || 0);
        const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
        if (iter === 1) baselineScore = avgScore;

        const improvement = baselineScore > 0 ? Math.round(((avgScore - baselineScore) / baselineScore) * 100) : 0;
        const reachedTarget = improvement >= targetImprovement;

        const allWeaknesses: string[] = [];
        const allStrengths: string[] = [];
        iterResults.forEach((r) => {
          if (Array.isArray(r.weaknesses)) allWeaknesses.push(...(r.weaknesses as string[]));
          if (Array.isArray(r.strengths)) allStrengths.push(...(r.strengths as string[]));
        });

        iterations.push({
          iteration: iter,
          avgScore,
          baselineScore,
          improvement,
          passed: scores.filter((s) => s >= 60).length,
          total: iterResults.length,
          weaknesses: [...new Set(allWeaknesses)].slice(0, 10),
          strengths: [...new Set(allStrengths)].slice(0, 10),
          reachedTarget,
        });

        if (reachedTarget || iter >= maxIterations) break;

        // Melhorar prompt
        const improveResult = await aiChat({
          messages: [
            { role: "system", content: SECRETARY_IMPROVE_PROMPT_PROMPT },
            { role: "user", content: `PROMPT ATUAL:\n${activePrompt.slice(0, 2500)}\n\nWEAKNESSES:\n${allWeaknesses.slice(0, 5).join("\n")}\n\nSTRENGTHS:\n${allStrengths.slice(0, 3).join("\n")}\n\nScore: ${avgScore}/100. Meta: +${targetImprovement}%. Melhore o prompt.` },
          ],
          temperature: 0.7, maxTokens: 1200, preferFastProvider: true,
        });
        if (improveResult.ok) {
          const impParsed = parseJsonResponse(improveResult.data?.choices?.[0]?.message?.content || "");
          if (impParsed?.improved_prompt) activePrompt = impParsed.improved_prompt as string;
        }
      }

      const finalScore = iterations[iterations.length - 1]?.avgScore || 0;
      const totalImprovement = baselineScore > 0
        ? Math.round(((finalScore as number) - baselineScore) / baselineScore * 100)
        : 0;

      // Save evolved prompt
      if (activePrompt !== currentPrompt) {
        await saveEvolvedPrompt("secretary", "general", activePrompt, finalScore as number, {
          source: "secretary_auto_train_loop",
          iterations: iterations.length,
          total_improvement: totalImprovement,
        });
      }

      console.log(`[training-ai] secretary auto_train_loop done: score ${finalScore}, improvement: +${totalImprovement}%`);
      return new Response(
        JSON.stringify({
          iterations,
          final_prompt: activePrompt,
          initial_prompt: currentPrompt,
          baseline_score: baselineScore,
          final_score: finalScore,
          total_improvement: totalImprovement,
          target_improvement: targetImprovement,
          reached_target: iterations[iterations.length - 1]?.reachedTarget || false,
          provider: "gpt-4o-mini",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!action && !caseData) {
      const clientMessage: string = String(body.message ?? body.client_message ?? "").trim();
      if (!clientMessage) {
        return new Response(
          JSON.stringify({ error: "action ou message obrigatório" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const isSecretary = mode === "secretary";
      const secretarySystem = `Você é a secretária jurídica da Dra. Kênia Garcia Advocacia.
Responda de forma profissional, empática ejurídica em português brasileiro.
Não invente informações jurídicas — apenas oriente sobre procedimentos e agendamentos.
Seja breve e direta.`;

      const messages = [
        { role: "system", content: isSecretary ? secretarySystem : systemPrompt },
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: clientMessage },
      ];

      const aiResult = await aiChat({
        messages,
        temperature: 0.5,
        maxTokens: 1500,
        preferFastProvider: true,
      });

      if (!aiResult.ok) {
        return new Response(
          JSON.stringify({ error: "Nenhum provider de IA disponível", details: String(aiResult.error || "").slice(0, 200) }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      const reply = aiResult.data?.choices?.[0]?.message?.content || "Desculpe, não consegui processar.";
      return new Response(
        JSON.stringify({
          response: reply,
          provider: aiResult.provider || "unknown",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const messages = [
      { role: "system", content: systemPrompt },
      ...history.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: userContent },
    ];

    console.log("[training-ai] Calling AI, action:", action);

    let aiResult;
    let rawText = "";
    let parsed: any = null;

    // Para evaluate: os 2 LLM calls já foram feitos em paralelo acima
    if (action === "evaluate") {
      const evalOk = _evalResult && _evalResult.status === "fulfilled" && _evalResult.value?.ok;
      if (evalOk) {
        rawText = _evalResult.value.data?.choices?.[0]?.message?.content || "";
        aiResult = _evalResult.value;
      } else {
        console.error("[training-ai] Evaluate LLM failed:", _evalResult?.status);
        return new Response(
          JSON.stringify({ error: "Nenhum provider de IA disponível para avaliação", details: String((_evalResult?.status === "fulfilled" ? _evalResult.value?.error : _evalResult?.reason) || "Tente novamente").slice(0, 300) }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    } else {
      // Higher token limits for judge actions due to very long PROTOCOLO v8.0 prompt
      const judgeMaxTokens = 8000;
      const standardMaxTokens = action === "generate_case" ? 2000 : 4000;
      const maxTokensForAction = action === "improve_judge_sentence" || action === "auto_correct" ? judgeMaxTokens : standardMaxTokens;

      aiResult = await aiChat({
        messages,
        temperature: action === "improve_judge_sentence" ? 0.2 : action === "evaluate_and_correct" ? 0.5 : 0.8,
        maxTokens: maxTokensForAction,
        preferFastProvider: true,
      });

      if (!aiResult.ok) {
        console.warn("[training-ai] chatCompletion failed, tentando sem modelo específico:", aiResult.error);
        aiResult = await aiChat({
          messages,
          temperature: action === "evaluate_and_correct" ? 0.5 : 0.8,
          maxTokens: action === "improve_judge_sentence" || action === "auto_correct" ? judgeMaxTokens : standardMaxTokens,
        });
      }

      if (!aiResult.ok) {
        console.error("[training-ai] AI failed:", aiResult.status, aiResult.error);
        return new Response(
          JSON.stringify({ error: "Nenhum provider de IA disponível", details: String(aiResult.error || "").slice(0, 200) }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      rawText = aiResult.data?.choices?.[0]?.message?.content || "";
    }

    console.log("[training-ai] Got response, length:", rawText.length, "provider:", aiResult?.provider);

    parsed = parseJsonResponse(rawText);

    if (!parsed && rawText.length > 100) {
      console.warn("[training-ai] Primeira tentativa de parse falhou, tentando com provider diferente...");
      const judgeMaxTokens = 8000;
      const retryMaxTokens = action === "improve_judge_sentence" || action === "auto_correct" ? judgeMaxTokens : 5000;
      const retryResult = await aiChat({
        messages: [...messages, { role: "user", content: action === "improve_judge_sentence"
          ? "ERRO CRÍTICO: Você retornou texto solto em vez de JSON. Responda AGORA APENAS com o JSON válido completo: {\"corrected_response\":\"...\",\"changes\":[],\"summary\":\"...\"}. NENHUM texto fora do JSON."
          : "IMPORTANTE: Responda APENAS em JSON válido, sem texto adicional." }],
        temperature: action === "improve_judge_sentence" ? 0.1 : 0.2,
        maxTokens: retryMaxTokens,
      });
      if (retryResult.ok) {
        const retryText = retryResult.data?.choices?.[0]?.message?.content || "";
        parsed = parseJsonResponse(retryText);
        if (parsed) console.log("[training-ai] Parse OK no retry");
      }
    }

    // Second retry specifically for improve_judge_sentence/auto_correct with even stricter prompt
    if (!parsed && (action === "improve_judge_sentence" || action === "auto_correct") && rawText.length > 100) {
      console.warn("[training-ai] Segunda tentativa de parse para", action, "...");
      const retry2Result = await aiChat({
        messages: [
          { role: "system", content: `RETORNE SOMENTE JSON VÁLIDO. FORMATO EXATO:
{
  "corrected_response": "SENTENÇA COMPLETA AQUI COM \\n PARA QUEBRAS",
  "changes": [{"original":"...","corrected":"...","reason":"..."}],
  "summary": "RESUMO"
}
NÃO ESCREVA A SENTENÇA FORA DO JSON.` },
          { role: "user", content: userContent },
        ],
        temperature: 0.05,
        maxTokens: 8000,
      });
      if (retry2Result.ok) {
        const retry2Text = retry2Result.data?.choices?.[0]?.message?.content || "";
        parsed = parseJsonResponse(retry2Text);
        if (parsed) {
          console.log("[training-ai] Parse OK na segunda tentativa");
          aiResult = retry2Result;
        }
      }
    }

    if (!parsed) {
      console.error("[training-ai] Parse failed. Raw length:", rawText.length, "provider:", aiResult.provider);
      return new Response(
        JSON.stringify({ error: "Não foi possível parsear resposta da IA", debug: rawText.slice(0, 500), provider: aiResult.provider }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "generate_case") {
      const case_data = normalizeCaseData(parsed.case_data || parsed);
      console.log("[training-ai] Case generated via", aiResult.provider);
      return new Response(
        JSON.stringify({ case_data, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "evaluate") {
      const evalScore = Number.isFinite(Number(parsed.score)) && parsed.score !== null && parsed.score !== "" ? Math.round(Math.min(100, Math.max(0, Number(parsed.score)))) : 50;
      const evalData = normalizeEvaluation(parsed.evaluation || { criteria: parsed.criteria, strengths: parsed.strengths, weaknesses: parsed.weaknesses });
      const feedback = asText(parsed.feedback) || "Avaliação concluída.";
      console.log("[training-ai] Evaluated via", aiResult.provider, "Score:", evalScore);
      return new Response(
        JSON.stringify({ score: evalScore, feedback: lawyerFeedback + "\n\n---\n\n" + feedback, evaluation: evalData, lawyer_feedback: lawyerFeedback, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "evaluate_and_correct") {
      const correctedResponseText = String(parsed.corrected_response || "");
      const changes = Array.isArray(parsed.changes) ? parsed.changes : [];
      const summary = String(parsed.summary || "Correção aplicada.");
      console.log("[training-ai] Corrected via", aiResult.provider, "Changes:", changes.length);
      return new Response(
        JSON.stringify({ corrected_response: correctedResponseText, changes, summary, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "improve_judge_sentence") {
      const correctedResponseText = String(parsed.corrected_response || "");
      const changes = Array.isArray(parsed.changes) ? parsed.changes : [];
      const summary = String(parsed.summary || "Sentença melhorada.");
      console.log("[training-ai] Judge sentence improved via", aiResult.provider, "Changes:", changes.length);
      return new Response(
        JSON.stringify({ corrected_response: correctedResponseText, changes, summary, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (action === "improve_argument") {
      const suggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
      const prioritySuggestion = String(parsed.priority_suggestion || "");
      const quickWins = Array.isArray(parsed.quick_wins) ? parsed.quick_wins : [];
      console.log("[training-ai] Suggestions via", aiResult.provider, "Count:", suggestions.length);
      return new Response(
        JSON.stringify({ suggestions, priority_suggestion: prioritySuggestion, quick_wins: quickWins, provider: aiResult.provider }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({ error: "Ação desconhecida" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[training-ai] fatal:", err);
    return new Response(
      JSON.stringify({ error: `Erro interno: ${String(err?.message || err).slice(0, 300)}` }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
