import { buildMultimodelCorrectionRequest, readProviderText, parseMultimodelObject } from './legal-training-correction.mjs';

export function normalizeTrainingEvaluation(data) {
  if (!data || data.error || typeof data.score !== 'number' || !Number.isFinite(data.score)
      || data.score < 0 || data.score > 100 || typeof data.feedback !== 'string' || !data.feedback.trim()) {
    throw new Error('A IA não retornou uma avaliação válida. Sua resposta foi preservada; tente novamente.');
  }
  const evaluation = data.evaluation || data;
  const strings = value => Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
  return { ...data, score: Math.round(data.score), feedback: data.feedback.trim(),
    evaluation: { ...evaluation, criteria: Array.isArray(evaluation.criteria) ? evaluation.criteria.filter(c => c && typeof c.name === 'string') : [],
      strengths: strings(evaluation.strengths), weaknesses: strings(evaluation.weaknesses) },
    strengths: strings(data.strengths || evaluation.strengths), weaknesses: strings(data.weaknesses || evaluation.weaknesses), tips: strings(data.tips),
    lawyer_feedback: typeof data.lawyer_feedback === 'string' ? data.lawyer_feedback : '' };
}

export function buildMultimodelEvaluationRequest(body) {
  const request = buildMultimodelCorrectionRequest(body);
  const instructions = body.case_data?.legal_review_instructions || '';
  request.system = `Você é um examinador jurídico brasileiro rigoroso e justo. Avalie a resposta fornecida, sem substituí-la por uma resposta inventada.
Retorne APENAS JSON válido: {"score":0,"feedback":"comentários específicos e construtivos","evaluation":{"criteria":[{"name":"Fundamentação Legal","met":false,"score":0,"max":25,"feedback":"justificativa"}],"strengths":[],"weaknesses":[],"suggested_improvement":"melhoria concreta"},"lawyer_feedback":"orientação jurídica complementar","strengths":[],"weaknesses":[],"tips":[]}.
A nota deve estar entre 0 e 100 e refletir a resposta efetivamente apresentada. Avalie fundamentação legal, argumentação, conclusão, jurisprudência e procedência; na secretaria, avalie foco na pergunta, clareza e atendimento. Não invente fatos, leis ou jurisprudência e não declare ter pesquisado fontes sem evidência. Declare limitações de verificação. Responda em português do Brasil.
${instructions}`;
  const caseData = { ...(body.case_data || {}) }; delete caseData.legal_review_instructions;
  request.messages = [{ role: 'user', content: `MODO: ${body.mode || (body.action === 'secretary_evaluate' ? 'secretary' : 'lawyer')}\nCASO: ${JSON.stringify(caseData)}\nCENÁRIO: ${body.scenario || ''}\nESTRATÉGIA: ${body.strategy_id || ''}\nPROMPT ATUAL: ${body.current_prompt || ''}\nRESPOSTA A AVALIAR: ${body.user_response || ''}` }];
  return request;
}

export async function requestTrainingEvaluation(options) {
  try {
    const result = await options.primary();
    if (result?.error) throw result.error;
    return normalizeTrainingEvaluation(result?.data);
  } catch (error) {
    console.warn('[legal-training] Avaliação principal indisponível; usando contingência:', error?.message || String(error));
  }
  try {
    const response = await (options.fetcher || globalThis.fetch)(`${options.baseUrl.replace(/\/+$/, '')}/functions/v1/multi-model-chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.accessToken || options.apiKey}`, apikey: options.apiKey },
      body: JSON.stringify(buildMultimodelEvaluationRequest(options.body)), signal: AbortSignal.timeout(150000),
    });
    return normalizeTrainingEvaluation(parseMultimodelObject(await readProviderText(response)));
  } catch (error) {
    throw new Error(`Não foi possível avaliar a resposta no momento. ${error?.message || String(error)}`);
  }
}
