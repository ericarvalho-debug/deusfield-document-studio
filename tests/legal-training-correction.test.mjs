import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMultimodelCorrectionRequest, parseMultimodelCorrection, requestTrainingCorrection } from '../src/kenia/lib/legal-training-correction.mjs';

const body = {
  action: 'evaluate_and_correct',
  mode: 'lawyer',
  area: 'civel',
  case_data: { title: 'Cobrança indevida', legal_review_instructions: 'Não invente jurisprudência.' },
  user_response: 'A empresa deve devolver os valores.',
  score: 50,
  evaluation: { weaknesses: ['Falta fundamentação'] },
  history: [{ role: 'user', content: 'A empresa deve devolver os valores.' }],
};

function sseResponse(data) {
  return new Response(`data: {"choices":[{"delta":{"content":"${data.replace(/"/g, '\\"')}"}}]}\n\ndata: [DONE]\n`, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

test('mantém a correção principal quando ela funciona', async () => {
  let fallbackCalled = false;
  const result = await requestTrainingCorrection({
    body,
    primary: async () => ({ data: { corrected_response: ' Resposta principal ' }, error: null }),
    fetcher: async () => { fallbackCalled = true; throw new Error('não deve chamar'); },
    baseUrl: 'https://example.invalid', apiKey: 'public', accessToken: 'token',
  });
  assert.equal(result.corrected_response, 'Resposta principal');
  assert.equal(fallbackCalled, false);
});

test('usa o multimodelo quando a função principal devolve non-2xx', async () => {
  let request;
  const corrected = JSON.stringify({ corrected_response: 'Resposta pela contingência', changes: [], summary: 'Corrigida' });
  const result = await requestTrainingCorrection({
    body,
    primary: async () => { throw new Error('Edge Function returned a non-2xx status code'); },
    fetcher: async (url, options) => {
      request = { url, options, payload: JSON.parse(options.body) };
      return sseResponse(corrected);
    },
    baseUrl: 'https://example.invalid/', apiKey: 'public', accessToken: 'token',
  });
  assert.equal(result.corrected_response, 'Resposta pela contingência');
  assert.equal(result.provider, 'multi-model-chat');
  assert.equal(request.url, 'https://example.invalid/functions/v1/multi-model-chat');
  assert.equal(request.payload.model, 'llama-3.3-70b-versatile');
  assert.equal(request.options.headers.Authorization, 'Bearer token');
});

test('também usa a contingência quando o timeout principal devolve dados vazios', async () => {
  const result = await requestTrainingCorrection({
    body,
    primary: async () => ({ data: null, error: null, fallback: true }),
    fetcher: async () => sseResponse(JSON.stringify({ corrected_response: 'Resposta após timeout' })),
    baseUrl: 'https://example.invalid', apiKey: 'public',
  });
  assert.equal(result.corrected_response, 'Resposta após timeout');
  assert.equal(result.provider, 'multi-model-chat');
});

test('aceita JSON em bloco de código e normaliza as alterações', () => {
  const result = parseMultimodelCorrection('```json\n{"corrected_response":" Texto corrigido ","changes":[{"original":"A","corrected":"B","reason":"Motivo"},"texto solto"],"summary":"Resumo"}\n```');
  assert.equal(result.corrected_response, 'Texto corrigido');
  assert.deepEqual(result.changes, [{ original: 'A', corrected: 'B', reason: 'Motivo' }]);
});

test('não apresenta sucesso quando a contingência também falha', async () => {
  await assert.rejects(() => requestTrainingCorrection({
    body,
    primary: async () => ({ data: null, error: new Error('non-2xx') }),
    fetcher: async () => new Response('{"error":"indisponível"}', { status: 502 }),
    baseUrl: 'https://example.invalid', apiKey: 'public',
  }), /Não foi possível corrigir a resposta no momento/);
});

test('envia as instruções jurídicas uma única vez e mantém o modo advocacia', () => {
  const request = buildMultimodelCorrectionRequest(body);
  assert.match(request.system, /Não invente jurisprudência/);
  assert.doesNotMatch(request.system, /"legal_review_instructions"/);
  assert.match(request.messages.at(-1).content, /modo ADVOCACIA/);
  assert.doesNotMatch(request.messages.at(-1).content, /legal_review_instructions/);
});

 test('usa o fetch do navegador quando a tela não injeta um cliente', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => sseResponse(JSON.stringify({ corrected_response: 'Resposta pelo navegador' })));
  const result = await requestTrainingCorrection({
    body, primary: async () => ({ data: null, error: new Error('non-2xx') }),
    baseUrl: 'https://example.invalid', apiKey: 'public',
  });
  assert.equal(result.corrected_response, 'Resposta pelo navegador');
  assert.equal(globalThis.fetch.mock.callCount(), 1);
});
