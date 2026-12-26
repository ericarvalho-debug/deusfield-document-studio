import { describe, expect, it, vi } from "vitest";
import { withBackendFallback } from "../kenia/lib/ai-fallback";
import { requestJudgeReply } from "../kenia/lib/judge-response";

const options = { baseUrl: "https://cloud", authorization: "Bearer sessao", apiKey: "anon", model: "big-pickle", area: "penal",
  messages: [{ role: "user", content: "caso" }], onDelta: () => {}, onReset: () => {} };

describe("reserva no backend", () => {
  it("o juiz responde pelo backend quando a nuvem está sem provedor", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ error: "Nenhum provider disponível" }, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ response: "parecer" }));
    const onFallback = vi.fn();
    expect(await requestJudgeReply(options, withBackendFallback(onFallback, fetcher))).toBe("parecer");
    const [url, init] = fetcher.mock.calls[1];
    expect(url).toMatch(/\/api\/training-ai\/chat$/);
    expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: "Bearer sessao" });
    expect(JSON.parse(init.body).system).toContain("CONTEXTO TEMPORAL");
    expect(onFallback).toHaveBeenCalledOnce();
  });

  it("não usa o backend quando a nuvem responde", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ response: "ok" }));
    expect(await requestJudgeReply(options, withBackendFallback(undefined, fetcher))).toBe("ok");
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
