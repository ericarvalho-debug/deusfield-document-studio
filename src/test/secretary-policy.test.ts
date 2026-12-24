import { describe, expect, it } from "vitest";
import { buildSecretaryInput, collectFinalText } from "../../supabase/functions/_shared/secretary-policy";

async function* events(values: { type: string; delta?: string }[]) { yield* values; }
describe("continuidade e conclusão da secretária", () => {
  it("preserva os fatos anteriores ao responder uma pergunta geral", () => {
    expect(buildSecretaryInput([{ role: "user", content: "Tenho 3 caixas de 12 lápis." }, { role: "assistant", content: "Entendido." }], "  E se eu der 5?  "))
      .toEqual([{ role: "user", content: "Tenho 3 caixas de 12 lápis." }, { role: "assistant", content: "Entendido." }, { role: "user", content: "E se eu der 5?" }]);
  });
  it("usa somente o texto final, sem divulgar raciocínio interno", async () => {
    await expect(collectFinalText(events([{ type: "response.reasoning_text.delta", delta: "pensamento interno" }, { type: "response.output_text.delta", delta: "Você fica com 31 lápis." }, { type: "response.completed" }])))
      .resolves.toBe("Você fica com 31 lápis.");
  });
  it("não envia uma resposta interrompida como se fosse concluída", async () => {
    await expect(collectFinalText(events([{ type: "response.output_text.delta", delta: "Parcial" }]))).rejects.toThrow();
  });
  it("descarta uma resposta recusada ou incompleta", async () => {
    for (const type of ["response.refusal.delta", "response.incomplete", "response.failed"]) {
      await expect(collectFinalText(events([{ type: "response.output_text.delta", delta: "Parcial" }, { type }]))).rejects.toThrow();
    }
  });
});