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
