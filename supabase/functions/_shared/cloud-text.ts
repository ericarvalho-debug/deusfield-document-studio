import type {} from "./ai-gateway/models.d.ts";
import { streamResponse } from "npm:@lovable.dev/ai-gateway@0.4.1";
import { collectFinalText, SECRETARY_MODEL, type SecretaryTurn } from "./secretary-policy.ts";

export async function cloudText(messages: SecretaryTurn[], instructions: string) {
  const stream = await streamResponse({
    model: SECRETARY_MODEL,
    input: messages,
    instructions,
    reasoning: { effort: "medium" },
  });
  return collectFinalText(stream);
}