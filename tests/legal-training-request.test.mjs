import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLegalReviewPrompt, buildTrainingRequest, normalizeCorrection, LEGAL_REVIEW_AREAS, correctionResponseText } from '../src/kenia/lib/legal-training-request.mjs';

test('o prompt proíbe jurisprudência inventada e declara limites de pesquisa', () => {
 const p = buildLegalReviewPrompt('civel');
 assert.match(p, /NÃO INVENTAR JURISPRUDÊNCIA/);
 assert.match(p, /Não declare ter pesquisado/);
 assert.match(p, /Não foi localizado precedente específico suficientemente verificado/);
 assert.match(p, /Não prometa resultados judiciais/);
});
for (const [area, specialty] of Object.entries(LEGAL_REVIEW_AREAS)) {
 test(`adapta a resposta do advogado à área ${area}`, () => {
  const body = {action:'generate_lawyer_response', mode:'lawyer', area, case_data:{description:'Caso de teste'}};
  const result = buildTrainingRequest(body);
  assert.ok(result.case_data.legal_review_instructions.includes(specialty));
  assert.equal(result.case_data.description, body.case_data.description);
  assert.equal(body.case_data.legal_review_instructions, undefined);
 });
}
test('aplica as mesmas regras à correção e avaliação de todos os advogados', () => {
 for(const action of ['evaluate','evaluate_and_correct','improve_argument']) {
  const body = buildTrainingRequest({action,mode:'lawyer',area:'penal',user_response:'Resposta original'});
  assert.match(body.case_data.legal_review_instructions,/Direito Penal/);
  assert.equal(body.user_response,'Resposta original');
 }
});
test('preserva o prompt escolhido na simulação e acrescenta confiabilidade', () => {
 const r=buildTrainingRequest({action:'simulate_whatsapp',mode:'lawyer',area:'trabalhista',custom_prompt:'Meu estilo'});
 assert.ok(r.custom_prompt.startsWith('Meu estilo'));
 assert.match(r.custom_prompt,/TST e TRT/);
});
test('não muda as orientações de secretária e juiz', () => {
 for(const mode of ['secretary','judge']) {
  const body={mode,action:'evaluate_and_correct',case_data:{title:'Caso'}};
  assert.equal(buildTrainingRequest(body),body);
 }
});
test('não inventa competência para área desconhecida', () => {
 assert.match(buildLegalReviewPrompt('nova área'),/sem presumir competência ou normas/);
});
test('correção vazia ou falha não é apresentada como sucesso', () => {
 for(const data of [null,{}, {corrected_response:'  '},{error:'Falha'}]) assert.throws(()=>normalizeCorrection(data));
});
test('normaliza a comparação sem perder a resposta corrigida', () => {
 assert.deepEqual(normalizeCorrection({corrected_response:' Texto ',changes:[null,{original:'A',corrected:'B',reason:'Motivo'}],summary:{}}),{corrected_response:'Texto',changes:[{original:'A',corrected:'B',reason:'Motivo'}],summary:'Correção concluída.'});
});

test('corrige a resposta mesmo sem nota prévia', () => {
 assert.equal(correctionResponseText({score:null,messages:[{role:'user',content:'Minha resposta'},{role:'assistant',content:'Avaliação'}]}),'Minha resposta');
});
test('solicita resposta quando ainda não há texto do advogado', () => {
 assert.throws(()=>correctionResponseText({score:50,messages:[{role:'assistant',content:'Caso'}]}),/Envie uma resposta/);
});
