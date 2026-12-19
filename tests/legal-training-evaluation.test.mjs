import test from 'node:test';
import assert from 'node:assert/strict';
import { requestTrainingEvaluation, normalizeTrainingEvaluation, buildMultimodelEvaluationRequest } from '../src/kenia/lib/legal-training-evaluation.mjs';
const body = { action: 'evaluate', mode: 'lawyer', user_response: 'Restituir a cobrança indevida.', case_data: { legal_review_instructions: 'Não invente jurisprudência.' } };
const data = { score: 62, feedback: 'Falta fundamentação específica.', evaluation: { criteria: [], strengths: ['Identifica cobrança'], weaknesses: ['Falta fundamentação'] } };
const options = { body, baseUrl: 'https://example.invalid', apiKey: 'public' };
test('preserva avaliação principal válida sem chamar contingência', async () => {
  const result = await requestTrainingEvaluation({ ...options, primary: async () => ({ data }), fetcher: () => assert.fail('contingência indevida') });
  assert.equal(result.score, 62);
});
for (const primary of [async () => { throw new Error('Edge Function returned a non-2xx status code'); }, async () => ({ data: null })]) {
  test('autoavaliação usa contingência quando principal falha ou fica vazia', async () => {
    const result = await requestTrainingEvaluation({ ...options, primary, fetcher: async () => new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(data) } }] })}\n\ndata: [DONE]\n`, { headers: { 'Content-Type': 'text/event-stream' } }) });
    assert.equal(result.score, 62); assert.equal(result.feedback, data.feedback); assert.equal(result.provider, 'multi-model-chat');
  });
}
test('não inventa nota ou sucesso para avaliação inválida', () => {
  for (const score of [null, '62', NaN, -1, 101]) assert.throws(() => normalizeTrainingEvaluation({ ...data, score }), /avaliação válida/);
});
test('falha dupla não apresenta sucesso', async () => {
  await assert.rejects(requestTrainingEvaluation({ ...options, primary: async () => ({ data: null }), fetcher: async () => new Response('indisponível', { status: 502 }) }), /Não foi possível avaliar/);
});
test('prompt avalia a resposta original e preserva protocolo jurídico', () => {
  const payload = buildMultimodelEvaluationRequest(body);
  assert.match(payload.system, /Não invente jurisprudência/); assert.match(payload.messages[0].content, /Restituir a cobrança indevida/);
  assert.doesNotMatch(payload.messages[0].content, /legal_review_instructions/);
});
test('avalia secretaria com cenário e sem exigir campos de advocacia', async () => {
  const result = await requestTrainingEvaluation({ ...options, body: { action: 'secretary_evaluate', scenario: 'Cliente pede horário', user_response: 'Às 14h.' }, primary: async () => ({ data: { score: 80, feedback: 'Resposta objetiva.', strengths: ['Foco'], tips: ['Confirmar data'] } }) });
  assert.equal(result.score, 80); assert.deepEqual(result.strengths, ['Foco']); assert.deepEqual(result.tips, ['Confirmar data']);
});
