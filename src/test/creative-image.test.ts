import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));

import { generateCreative } from "@/kenia/lib/training-api";

const backend = vi.fn(async () => new Response(JSON.stringify({ image_b64: "/9j/abc" })));

describe("generateCreative", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", backend);
  });

  it("usa a nuvem com o pedido no começo do prompt", async () => {
    invoke.mockResolvedValue({ data: { image: "data:image/png;base64,ok" }, error: null });
    expect(await generateCreative({ topic: "advogada e operário" })).toEqual({ image: "data:image/png;base64,ok" });
    expect(invoke.mock.calls[0][1].body.prompt.startsWith("advogada e operário")).toBe(true);
    expect(backend).not.toHaveBeenCalled();
  });

  it("cai para o serviço gratuito quando a nuvem falha", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("sem créditos") });
    expect((await generateCreative({ topic: "x" })).image).toBe("data:image/jpeg;base64,/9j/abc");
  });

  it("respeita a escolha do gratuito", async () => {
    await generateCreative({ topic: "x", provider: "pollinations" });
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("generate-image com Gemini", () => {
  it("chama o Gemini pelo gateway da Lovable", async () => {
    vi.stubGlobal("Deno", { env: { get: (k: string) => (k === "LOVABLE_API_KEY" ? "k" : undefined) } });
    const gateway = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({
      choices: [{ message: { images: [{ image_url: { url: "data:image/png;base64,abc" } }] } }],
    })));
    vi.stubGlobal("fetch", gateway);
    const { generateImage } = await import("../../supabase/functions/_shared/llm.ts");
    const result = await generateImage({ prompt: "advogada", preferProvider: "lovable-gemini", skipTypoNormalization: true });
    expect(result).toMatchObject({ ok: true, b64: "abc" });
    expect(JSON.parse(String(gateway.mock.calls[0][1].body)).model).toBe("google/gemini-2.5-flash-image");
  });
});
