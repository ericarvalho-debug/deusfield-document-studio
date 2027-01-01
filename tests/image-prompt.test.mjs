import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFreeImagePrompt, buildImagePrompt } from '../backend/image-prompt.mjs';

test('a cena pedida vem antes do estilo', () => {
  const scene = 'A lawyer meeting a construction worker.';
  assert.ok(buildImagePrompt(scene, 'STYLE').startsWith('A lawyer meeting a construction worker.'));
  assert.ok(buildFreeImagePrompt(scene).startsWith('A lawyer meeting a construction worker. Realistic'));
});

test('o prompt gratuito é curto', () => {
  assert.ok(buildFreeImagePrompt('x'.repeat(5000)).length < 700);
});
