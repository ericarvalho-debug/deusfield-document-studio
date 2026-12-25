import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { responseText, secretaryResponse, sendSidecarText, withDeadline, hostedProviders, requestCloudSecretary, requestGeminiSecretary } from '../whatsapp-response.js';
import { SECRETARIA_SYSTEM_PROMPT } from '../legal-training.js';
const source = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
const fakeConsole = { log() {}, warn() {}, error() {} };
const incoming = { phone: '5511999990000', jid: '123@lid', name: 'Cliente', text: 'Preciso de ajuda', message_id: 'test-id' };
function runtime(overrides = {}) {
 const sent = [], messages = [];
 const context = vm.createContext({
  console: fakeConsole, process: { env: { BAILEYS_URL: 'https://example.invalid' } }, Buffer,
  responseText, secretaryResponse, withDeadline, SUPABASE_URL: "https://example.invalid", SUPABASE_ANON_KEY: "public-test", requestCloudSecretary: async () => { throw Error("Use simulated backend providers"); }, sendSidecarText: async data => { sent.push(data); return { ok: true }; },
  whatsappConfig: { bot_enabled: true }, aiHistory: new Map(), conversationMode: new Map(),
  upsertContact() {}, appendMessage(jid, data) { messages.push(data); },
  SECRETARIA_SYSTEM_PROMPT, buildLocalLegalReply: () => 'Pode me contar o que aconteceu?',
  buildNonRepeatingFallback: () => 'Qual é sua dúvida?', isNearDuplicateReply: () => false,
  callChatAiFunction: async () => ({ response: 'Como posso ajudar?', provider: 'edge' }),
  callAI: async () => ({ ok: true, reply: 'Resposta alternativa.', provider: 'test' }),
  transcribeAudioBuffer: async () => 'Pedido por áudio', trimAiHistory: h => h,
  recordAutoReply() {}, OPENAI_API_KEY: '', EMERGENT_API_KEY: '', LOVABLE_API_KEY: '',
  sock: {}, connectionState: 'open', supabaseDb: null, loadPersistedAiHistory: async jid => context.aiHistory.get(jid) || [],
  loadConversationMode: async () => 'secretary', jidToPhone: () => '5511999990000',
  isConversationEnding: () => false, isThanksMessage: () => false, userAskedOfficeInfo: () => false,
  isHandoffRequest: () => false, isLegalCaseDescription: () => false,
  recentAssistantReplies: () => [], cleanRepeatedText: x => x, removeTemporalLeaks: x => x,
  parseAppointmentBlock: () => null, persistAiTurn: async () => {}, shouldScheduleWaitFollowUp: () => false,
  sendBotText: async (jid, reply, meta) => { sent.push({ jid, reply, meta }); return { attempt: 1 }; },
  queueAutoReply: (jid, reply, meta) => sent.push({ jid, reply, meta, queued: true }), ...overrides,
 });
 vm.runInContext(source.slice(source.indexOf('async function primarySecretary('), source.indexOf('async function callChatAiFunction(')), context);
 vm.runInContext(source.slice(source.indexOf('async function autoReply('), source.indexOf('async function generateJudgeReport(')), context);
 vm.runInContext(source.slice(source.indexOf('async function processBaileysWebhook('), source.indexOf('// ---- Fallback /api/* ----')), context);
 return { context, sent, messages };
}
test('success uses the edge response without fallback', async () => {
 let called = false;
 const result = await secretaryResponse(async () => ({ response: 'Olá' }), async () => { called = true; }, () => 'Local');
 assert.equal(result.reply, 'Olá'); assert.equal(called, false);
});
test('an empty 200 response tries the existing providers', async () => {
 const result = await secretaryResponse(async () => ({}), async () => ({ ok: true, reply: 'Alternativa' }), () => 'Local');
 assert.equal(result.reply, 'Alternativa');
});
test('provider error uses the existing fallback chain', async () => {
 const result = await secretaryResponse(async () => { throw new Error('503'); }, async () => ({ ok: true, reply: 'Alternativa' }), () => 'Local');
 assert.equal(result.reply, 'Alternativa');
});
test('failure of all providers still yields a nonempty local reply', async () => {
 const result = await secretaryResponse(async () => { throw new Error('503'); }, async () => { throw new Error('402'); }, () => 'Pode me contar o que aconteceu?');
 assert.equal(result.reply, 'Pode me contar o que aconteceu?'); assert.equal(result.fallback, true);
});
test('internal reasoning and structured errors are not client replies', () => {
 assert.equal(responseText({ response: '<think>interno</think>Olá' }), 'Olá');
 assert.equal(responseText({ error: 'quota', response: 'inválida' }), '');
 assert.equal(responseText({ response: {} }), '');
});
test('bounded operation rejects a provider that never resolves', async () => {
 await assert.rejects(withDeadline(() => new Promise(() => {}), 5, 'provedor'), /timeout/);
});
test('HTTP 200 with ok false is a failed delivery', async () => {
 await assert.rejects(sendSidecarText({ baseUrl: 'https://example.invalid', token: 'test', ...incoming }, async () => Response.json({ ok: false })), /recusou/);
});
test('confirmed delivery preserves the original lid JID and secret header', async () => {
 let request;
 await sendSidecarText({ baseUrl: 'https://example.invalid/', token: 'test-token', ...incoming }, async (url, options) => { request = { url, options }; return Response.json({ ok: true, id: 'sent' }); });
 assert.equal(request.url, 'https://example.invalid/send-text'); assert.equal(JSON.parse(request.options.body).jid, '123@lid');
 assert.equal(request.options.headers['x-internal-token'], 'test-token');
});
test('real autoReply sends an edge response without result scope errors', async () => {
 const { context, sent } = runtime(); await context.autoReply(incoming.jid, incoming.text, incoming.name);
 assert.equal(sent.length, 1); assert.equal(sent[0].reply, 'Como posso ajudar?'); assert.equal(sent[0].meta.source, 'edge');
});
test('real autoReply still sends when all AI providers fail', async () => {
 const { context, sent } = runtime({ callChatAiFunction: async () => { throw Error('503'); }, callAI: async () => { throw Error('402'); } });
 await context.autoReply(incoming.jid, incoming.text, incoming.name);
 assert.equal(sent.length, 1); assert.equal(sent[0].reply, 'Pode me contar o que aconteceu?');
});
test('real webhook sends and records only one incoming turn', async () => {
 const { context, sent } = runtime(); const result = await context.processBaileysWebhook(incoming);
 assert.equal(result.sent, true); assert.equal(sent[0].jid, incoming.jid);
 const history = context.aiHistory.get(incoming.jid); assert.equal(history.length, 2); assert.equal(history[0].content, incoming.text);
});
test('failed delivery does not record an assistant turn', async () => {
 const { context } = runtime({ sendSidecarText: async () => { throw Error('failed'); } });
 await assert.rejects(context.processBaileysWebhook(incoming), /failed/); assert.equal(context.aiHistory.has(incoming.jid), false);
});
test('audio without text is transcribed and replied to', async () => {
 const { context, sent, messages } = runtime(); await context.processBaileysWebhook({ ...incoming, text: '', audio_base64: 'dGVzdA==' });
 assert.equal(sent.length, 1); assert.equal(messages[0].text, 'Pedido por áudio');
});
test('failed transcription asks for clarification instead of losing the message', async () => {
 const { context, sent, messages } = runtime({ transcribeAudioBuffer: async () => { throw Error('failed'); } });
 await context.processBaileysWebhook({ ...incoming, text: '', audio_base64: 'dGVzdA==' });
 assert.equal(sent.length, 1); assert.match(messages[0].text, /sem transcrição/);
});
test('disabled bot stores the incoming message without sending', async () => {
 const { context, sent } = runtime({ whatsappConfig: { bot_enabled: false } });
 const result = await context.processBaileysWebhook(incoming); assert.equal(result.reason, 'bot_disabled'); assert.equal(sent.length, 0);
});
function webhookHandler(processing) {
 let handler;
 const context = vm.createContext({ app: { post(path, fn) { handler = fn; } }, console: fakeConsole,
  process: { env: { BAILEYS_INTERNAL_TOKEN: 'test' } }, seenWebhookIds: new Set(), inFlightWebhookIds: new Map(), processBaileysWebhook: processing,
 });
 vm.runInContext(source.slice(source.indexOf('app.post("/api/whatsapp/webhook/baileys"'), source.indexOf('const seenWebhookIds = new Set();')), context);
 const call = async body => { const res = { code: 200, status(c) { this.code = c; return this; }, json(data) { this.data = data; this.headersSent = true; return this; } }; await handler({ body }, res); return res; };
 return { call, context };
}
test('webhook keeps authentication and accepts audio-only payloads', async () => {
 let calls = 0; const { call } = webhookHandler(async () => { calls++; return { sent: true }; });
 assert.equal((await call({ ...incoming, token: 'wrong' })).code, 401);
 const res = await call({ ...incoming, token: 'test', text: '', audio_base64: 'dGVzdA==' });
 assert.equal(res.code, 200); assert.equal(res.data.sent, true); assert.equal(calls, 1);
});
test('failed send permits retry with the same message id', async () => {
 let calls = 0; const { call } = webhookHandler(async () => { if (++calls === 1) throw Error('send failed'); return { sent: true }; });
 assert.equal((await call({ ...incoming, token: 'test' })).code, 500);
 assert.equal((await call({ ...incoming, token: 'test' })).data.sent, true);
 assert.equal((await call({ ...incoming, token: 'test' })).data.duplicate, true); assert.equal(calls, 2);
});
test('concurrent webhook duplicates await the same delivery', async () => {
 let calls = 0, release; const barrier = new Promise(resolve => { release = resolve; });
 const { call } = webhookHandler(async () => { calls++; await barrier; return { sent: true }; });
 const a = call({ ...incoming, token: 'test' }), b = call({ ...incoming, token: 'test' }); release();
 const responses = await Promise.all([a,b]); assert.equal(calls, 1); assert.equal(responses[1].data.duplicate, true);
});

test('WhatsApp and judge cloud selection excludes computer-dependent providers', () => {
  assert.deepEqual(hostedProviders(['fcc','nvidia','zen','openrouter','emergent','ollama','pollinations']), ['nvidia','zen','openrouter','emergent','pollinations']);
});

test('inactive provider error encoded as success is not a secretary reply', async () => {
  const result = await secretaryResponse(async () => ({ response: 'Erro: todos provedores falharam. Último erro: API key is inactive' }), async () => ({ ok: true, reply: 'Resposta do multimodelo' }), () => 'Local');
  assert.equal(result.reply, 'Resposta do multimodelo');
});
test('cloud secretary reads fragmented UTF-8 and preserves history and system', async () => {
  let payload;
  const bytes = new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Olá, como posso ajudar?"}}]}');
  const response = new Response(new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(new Uint8Array([byte])); controller.close(); } }));
  const history = [{ role: 'assistant', content: 'Diga seu nome' }, { role: 'user', content: 'Ana' }];
  const result = await requestCloudSecretary({ baseUrl: 'https://example.invalid', apiKey: 'public', messages: history, system: 'Secretária jurídica' }, async (url, options) => { assert.equal(url, 'https://example.invalid/functions/v1/multi-model-chat'); payload = JSON.parse(options.body); return response; });
  assert.equal(result.reply, 'Olá, como posso ajudar?'); assert.equal(result.provider, 'multimodelo'); assert.deepEqual(payload.messages, history); assert.equal(payload.cloudOnly, true); assert.equal(payload.system, 'Secretária jurídica');
});
test('real webhook recovers through cloud multimodel before backend fallback', async () => {
  let fallbackCalls = 0;
  const { context, sent } = runtime({ callChatAiFunction: async () => { throw Error('inactive key'); }, requestCloudSecretary: async () => ({ ok: true, reply: 'Resposta hospedada', provider: 'multimodelo' }), callAI: async () => { fallbackCalls++; return { ok: false }; } });
  await context.processBaileysWebhook(incoming); assert.equal(sent[0].text, 'Resposta hospedada'); assert.equal(fallbackCalls, 0);
});


test('both WhatsApp paths prefer the same multimodel provider with complete context', async () => {
  for (const path of ['autoReply', 'webhook']) {
    let request, alternativeCalls = 0;
    const prior = [{ role: 'user', content: 'Meu nome é Ana e moro em Recife' }, { role: 'assistant', content: 'Qual é a sua dúvida?' }];
    const { context, sent } = runtime({
      loadPersistedAiHistory: async () => prior.slice(),
      requestCloudSecretary: async data => { request = data; return { ok: true, reply: 'Ana, qual documento você recebeu?', provider: 'multimodelo' }; },
      callChatAiFunction: async () => { alternativeCalls++; throw Error('must not run'); },
    });
    if (path === 'autoReply') await context.autoReply(incoming.jid, incoming.text, incoming.name);
    else await context.processBaileysWebhook(incoming);
    assert.equal(alternativeCalls, 0);
    assert.equal(request.messages.length, 3);
    assert.equal(request.messages[0].content, prior[0].content);
    assert.equal(request.messages[2].content, incoming.text);
    assert.match(request.system, /Secretária/);
    assert.match(request.system, /RACIOCÍNIO E RESPOSTA CONTEXTUAL/);
    assert.match(request.system, /Não exponha raciocínio interno/);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].reply || sent[0].text, 'Ana, qual documento você recebeu?');
  }
});
test('cloud failure passes the secretary instructions and history to chat-ai', async () => {
  for (const path of ['autoReply', 'webhook']) {
    let request;
    const { context, sent } = runtime({
      loadPersistedAiHistory: async () => [{ role: 'user', content: 'Sou Ana' }],
      requestCloudSecretary: async () => { throw Error('503'); },
      callChatAiFunction: async data => { request = data; return { response: 'Ana, pode enviar o documento?', provider: 'edge' }; },
    });
    if (path === 'autoReply') await context.autoReply(incoming.jid, incoming.text, incoming.name);
    else await context.processBaileysWebhook(incoming);
    assert.match(request.systemPrompt, /Secretária/);
    assert.equal(request.history[0].content, 'Sou Ana');
    assert.equal(sent[0].reply || sent[0].text, 'Ana, pode enviar o documento?');
  }
});
test('an empty chat-ai fallback still tries backend providers', async () => {
  const { context, sent } = runtime({ callChatAiFunction: async () => ({ response: '' }) });
  await context.processBaileysWebhook(incoming);
  assert.equal(sent[0].text, 'Resposta alternativa.');
});
test('webhook persists the conversation only after confirmed delivery', async () => {
  const calls = [];
  const { context } = runtime({
    sendSidecarText: async () => { calls.push('send'); return { ok: true }; },
    persistAiTurn: async (jid, text, reply) => { calls.push('persist'); assert.equal(jid, incoming.jid); assert.equal(text, incoming.text); assert.equal(reply, 'Como posso ajudar?'); },
  });
  await context.processBaileysWebhook(incoming);
  assert.deepEqual(calls, ['send', 'persist']);
});
test('a failed delivery never persists an unsent assistant response', async () => {
  let writes = 0;
  const { context } = runtime({ sendSidecarText: async () => { throw Error('failed'); }, persistAiTurn: async () => { writes++; } });
  await assert.rejects(context.processBaileysWebhook(incoming), /failed/);
  assert.equal(writes, 0);
});
test('cloud multimodel request selects the existing chat model', async () => {
  await requestCloudSecretary({ baseUrl: 'https://example.invalid', apiKey: 'public', messages: [{ role: 'user', content: 'Olá' }], system: 'Secretária' }, async (_url, options) => {
    assert.equal(JSON.parse(options.body).model, 'big-pickle');
    return Response.json({ response: 'Olá, como posso ajudar?' });
  });
});
test('lawyer mode keeps its specialist prompt but uses the multimodel provider', async () => {
  let request;
  const { context, sent } = runtime({
    loadConversationMode: async () => 'lawyer', buildLawyerSystemPrompt: () => 'Orientação jurídica especializada', saveConversationMode: async () => {},
    requestCloudSecretary: async data => { request = data; return { ok: true, reply: 'Pode enviar o contrato para análise?', provider: 'multimodelo' }; },
    callAI: async () => { throw Error('must not run'); },
  });
  await context.autoReply(incoming.jid, incoming.text, incoming.name);
  assert.match(request.system, /Orientação jurídica especializada/);
  assert.equal(sent[0].meta.source, 'multimodelo');
});

test("secretária usa o Gemini com a chave no cabeçalho e o histórico", async () => {
  let call;
  const result = await requestGeminiSecretary({ apiKey: "k", system: "s", messages: [{ role: "user", content: "oi" }, { role: "assistant", content: "olá" }, { role: "user", content: "2+2?" }] },
    async (url, init) => { call = { url, init }; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "4" }] } }] })); });
  assert.equal(result.reply, "4");
  assert.ok(!call.url.includes("key="));
  assert.equal(call.init.headers["x-goog-api-key"], "k");
  assert.deepEqual(JSON.parse(call.init.body).contents.map(c => c.role), ["user", "model", "user"]);
  await assert.rejects(requestGeminiSecretary({ apiKey: "k", system: "s", messages: [] }, async () => new Response("", { status: 403 })), /Gemini 403/);
});
