import { readProviderText, parseMultimodelObject } from './legal-training-correction.mjs';

export function normalizeImprovedPrompt(data, currentPrompt) {
  if (!data || data.error || typeof data.improved_prompt !== 'string' || !data.improved_prompt.trim()
      || data.improved_prompt.trim() === String(currentPrompt || '').trim()) {
    throw new Error('A IA não retornou um prompt melhorado válido. O prompt original foi preservado.');
  }
  return { ...data, improved_prompt: data.improved_prompt.trim(),
    changes: Array.isArray(data.changes) ? data.changes.filter(c => c && ['area','before','after','reason'].every(k => typeof c[k] === 'string')) : [],
    reasoning: typeof data.reasoning === 'string' ? data.reasoning : '' };
}

export function buildPromptImprovementRequest(body) {
  return { model: 'llama-3.3-70b-versatile', cloudOnly: true,
    system: `Você é um especialista em otimização de prompts jurídicos brasileiros. Melhore o prompt completo e autocontido, preservando identidade, tom, restrições e pontos que funcionam. Corrija os pontos fracos fornecidos e acrescente exemplos úteis. Não invente fatos, leis ou jurisprudência. Não inclua dados pessoais do caso no prompt reutilizável. Não prometa resultados ou verificação de fontes não consultadas. Retorne somente JSON válido: {"improved_prompt":"prompt completo melhorado","changes":[{"area":"área","before":"antes","after":"depois","reason":"motivo"}],"reasoning":"resumo das melhorias"}. Responda em português do Brasil.`,
    messages: [{ role: 'user', content: `MODO: ${body.mode || 'lawyer'}\nPROMPT ATUAL:\n${body.current_prompt}\nAVALIAÇÃO:\n${body.evaluation_summary || ''}\nPONTOS FRACOS:\n${JSON.stringify(body.weaknesses || [])}\nDICAS:\n${JSON.stringify(body.tips || [])}` }] };
}

export async function requestPromptImprovement(options) {
  if (!String(options.body.current_prompt || '').trim()) throw new Error('Informe o prompt atual antes de melhorá-lo.');
  try {
    const result = await options.primary();
    if (result?.error) throw result.error;
    return normalizeImprovedPrompt(result?.data, options.body.current_prompt);
  } catch (error) {
    console.warn('[legal-training] Melhoria principal indisponível; usando contingência:', error?.message || String(error));
  }
  try {
    const response = await (options.fetcher || globalThis.fetch)(`${options.baseUrl.replace(/\/+$/, '')}/functions/v1/multi-model-chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.accessToken || options.apiKey}`, apikey: options.apiKey },
      body: JSON.stringify(buildPromptImprovementRequest(options.body)), signal: AbortSignal.timeout(150000),
    });
    return normalizeImprovedPrompt(parseMultimodelObject(await readProviderText(response)), options.body.current_prompt);
  } catch (error) {
    throw new Error(`Não foi possível melhorar o prompt no momento. ${error?.message || String(error)}`);
  }
}
