/**
 * Montagem do prompt de imagem.
 * O pedido vem SEMPRE primeiro: os geradores leem o começo do texto com mais peso
 * e cortam o final. Com instruções de estilo na frente, a cena era ignorada.
 */

// Curto e sem negativas: o serviço gratuito desenha o que é citado, mesmo após "no".
const FREE_STYLE = "Realistic photograph, natural light, sharp focus.";

export function buildFreeImagePrompt(scene) {
  return `${String(scene).trim().slice(0, 600).replace(/[.\s]+$/, "")}. ${FREE_STYLE}`;
}

export function buildImagePrompt(scene, style) {
  return `${String(scene).trim().replace(/[.\s]+$/, "")}.\n\nStyle: ${style}`;
}
