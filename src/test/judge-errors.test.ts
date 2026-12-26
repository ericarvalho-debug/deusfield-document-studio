import { describe, expect, it, vi } from "vitest";
import { requestJudgeReply } from "../kenia/lib/judge-response";
import { requestJudgeAction } from "../kenia/lib/judge-actions";

const options = { baseUrl: "https://example.invalid", authorization: "Bearer test", apiKey: "public", model: "big-pickle", area: "", messages: [{ role: "user", content: "Meu caso" }], onDelta: vi.fn(), onReset: vi.fn() };

describe("Falhas do juiz não repetem consultas", () => {
  it.each([401, 402, 403, 429, 502, 503])("preserva falha HTTP %s sem reenvio", async (status) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"error":"Falha"}', { status }));
    await expect(requestJudgeReply(options, fetcher)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("explica o saldo insuficiente sem exibir erro técnico", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"error":"Not enough credits"}', { status: 402 }));
    await expect(requestJudgeReply(options, fetcher)).rejects.toThrow("sem créditos de IA");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("não repete uma geração com resultado de rede desconhecido", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(requestJudgeReply(options, fetcher)).rejects.toThrow("Failed to fetch");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("não cancela a geração por cronômetro", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"response":"Parecer"}', { headers: { "Content-Type": "application/json" } }));
    expect(await requestJudgeReply(options, fetcher)).toBe("Parecer");
    expect(fetcher.mock.calls[0]?.[1]?.signal).toBeUndefined();
  });
  it("melhorar sentença explica o bloqueio de créditos também", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"error":"Not enough credits"}', { status: 402 }));
    await expect(requestJudgeAction({ ...options, messages: [{ role: "assistant", content: "Sentença" }], action: "improve_judge_sentence", index: 0 }, fetcher)).rejects.toThrow("sem créditos de IA");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});