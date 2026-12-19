import test from 'node:test';
import assert from 'node:assert/strict';
import { requestPromptImprovement, normalizeImprovedPrompt, buildPromptImprovementRequest } from '../src/kenia/lib/legal-training-prompt.mjs';
const body = { mode: 'lawyer', current_prompt: 'Prompt original', weaknesses: ['Falta fundamentação'], evaluation_summary: 'Nota 50' };
const data = { improved_prompt: 'Prompt melhorado com orientações específicas.', changes: [], reasoning: 'Inclui fundamentação.' };
const options = { body, baseUrl: 'https://example.invalid', apiKey: 'public' };
test('preserva melhoria principal válida', async () => {
  assert.equal((await requestPromptImprovement({ ...options, primary: async () => ({ data }), fetcher: () => assert.fail('contingência indevida') })).improved_prompt, data.improved_prompt);
});
for (const error of ['Failed to send a request to the Edge Function', 'Edge Function returned a non-2xx status code']) {
  test(`melhoria usa contingência para ${error}`, async () => {
    const result = await requestPromptImprovement({ ...options, primary: async () => { throw new Error(error); }, fetcher: async () => new Response(`data: ${JSON.stringify({choices:[{delta:{content:JSON.stringify(data)}}]})}\n\ndata: [DONE]\n`, {headers:{'Content-Type':'text/event-stream'}}) });
    assert.equal(result.improved_prompt, data.improved_prompt); assert.equal(result.provider, 'multi-model-chat');
  });
}
test('prompt inalterado ou vazio não é apresentado como melhoria', () => {
  for (const improved_prompt of ['', body.current_prompt]) assert.throws(() => normalizeImprovedPrompt({ improved_prompt }, body.current_prompt), /prompt melhorado válido/);
});
test('sem prompt atual não chama serviço', async () => {
  await assert.rejects(requestPromptImprovement({ ...options, body: {}, primary: () => assert.fail('não deve chamar') }), /Informe o prompt atual/);
});
test('falha dupla preserva o original sem sucesso falso', async () => {
  await assert.rejects(requestPromptImprovement({ ...options, primary: async () => ({data:null}), fetcher: async () => new Response('indisponível',{status:502}) }), /Não foi possível melhorar/);
});
test('melhoria usa prompt e pontos fracos fornecidos', () => {
  const request = buildPromptImprovementRequest(body);
  assert.match(request.messages[0].content, /Prompt original/); assert.match(request.messages[0].content, /Falta fundamentação/); assert.match(request.system, /Não invente/);
});
