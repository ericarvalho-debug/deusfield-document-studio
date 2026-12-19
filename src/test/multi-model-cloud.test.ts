import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readChatSse } from "../kenia/lib/chat-stream";
import { convertGeminiStream } from "../../supabase/functions/multi-model-chat/stream";

function response(text = "Resposta na nuvem") {
  return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, {
    headers: { "Content-Type": "text/event-stream" },
  });
}
function chunks(...parts: string[]) {
  return new ReadableStream<Uint8Array>({ start(c) {
    for (const p of parts) c.enqueue(new TextEncoder().encode(p));
    c.close();
  } });
}
let handler: (req: Request) => Promise<Response>;
let env: Record<string, string>;
beforeEach(() => {
  vi.resetModules();
  env = {};
  vi.stubGlobal("Deno", { env: { get: (key: string) => env[key] }, serve: (fn: typeof handler) => { handler = fn; } });
});
afterEach(() => vi.unstubAllGlobals());
async function send(model: unknown) {
  await import("../../supabase/functions/multi-model-chat/index");
  return handler(new Request("https://test.invalid", { method: "POST", body: JSON.stringify({ model, messages: [{ role: "user", content: "Olá" }] }) }));
}
describe("chat na nuvem com computador desligado", () => {
  it("não chama FCC local; responde por OpenRouter", async () => {
    env["FCC_BASE_URL"] = "http://localhost:8000";
    env["OPENROUTER_API_KEY"] = "test-only";
    const fetcher = vi.fn(async (url: string) => { expect(url).toContain("openrouter.ai"); return response(); });
    vi.stubGlobal("fetch", fetcher);
    const res = await send("claude-fcc");
    expect(res.status).toBe(200);
    expect(await readChatSse(res, () => {})).toBe("Resposta na nuvem");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("falha de rede NVIDIA no fallback não impede FCC hospedado", async () => {
    env["NVIDIA_NIM_API_KEY"] = "test-only";
    env["FCC_BASE_URL"] = "https://fcc.example.com";
    const fetcher = vi.fn(async (url: string) => {
      if (url.includes("nvidia")) throw new TypeError("fetch failed");
      expect(url).toBe("https://fcc.example.com/v1/messages");
      return new Response('data: {"type":"content_block_delta","delta":{"text":"FCC hospedado respondeu"}}\n\n');
    });
    vi.stubGlobal("fetch", fetcher);
    const res = await send("unknown");
    expect(await readChatSse(res, () => {})).toBe("FCC hospedado respondeu");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("solicita SSE ao Gemini e normaliza o prefixo google", async () => {
    env["GEMINI_API_KEY"] = "test-only";
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toContain("/gemini-test:streamGenerateContent?alt=sse");
      expect(url).not.toContain("test-only");
      expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-only");
      expect(init.signal).toBeInstanceOf(AbortSignal);
      return new Response(chunks('data: {"candidates":[{"content":{"parts":[{"text":"Olá "}', ',{"text":"Kênia"}]}}]}'));
    }));
    const res = await send("google/gemini-test");
    expect(await readChatSse(res, () => {})).toBe("Olá Kênia");
  });
  it("envia o modelo Zen escolhido, sem substituí-lo por big-pickle", async () => {
    env["ZEN_API_KEY"] = "test-only";
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(String(init.body)).model).toBe("deepseek-v4-flash-free");
      return response();
    }));
    expect((await send("deepseek-v4-flash-free")).status).toBe(200);
  });
  it("retorna erro claro sem credenciais e não usa chave embutida", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect((await send("big-pickle")).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejeita modelo ausente em vez de falhar com startsWith", async () => {
    expect((await send(undefined)).status).toBe(400);
  });
  it("a alternativa chat-ai não tenta FCC e Ollama locais ou ngrok", async () => {
    env["FCC_BASE_URL"] = "http://localhost:8000";
    env["OLLAMA_URL"] = "https://my-pc.ngrok-free.app";
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    const { chatCompletion } = await import("../../supabase/functions/_shared/llm");
    const result = await chatCompletion({ messages: [{ role: "user", content: "Olá" }] });
    expect(result.ok).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("remove groq/ antes de chamar o provedor", async () => {
    env["GROQ_API_KEY"] = "test-only";
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(String(init.body)).model).toBe("openai/gpt-oss-20b");
      expect(init.signal).toBeInstanceOf(AbortSignal);
      return response();
    }));
    expect((await send("groq/openai/gpt-oss-20b")).status).toBe(200);
  });
  it("substitui modelo Groq retirado por modelo configurável", async () => {
    env["GROQ_API_KEY"] = "test-only";
    env["GROQ_MODEL"] = "configured-model";
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      expect(JSON.parse(String(init.body)).model).toBe("configured-model");
      return response();
    }));
    expect((await send("llama-3.1-70b-versatile")).status).toBe(200);
  });
  it("rejeita resposta SSE vazia", async () => {
    await expect(readChatSse(new Response("data: [DONE]\n\n"), () => {})).rejects.toThrow("vazia");
  });
  it("preserva mensagem de erro estruturada do provedor", async () => {
    await expect(readChatSse(new Response('data: {"error":{"message":"Limite atingido"}}\n\n'), () => {})).rejects.toThrow("Limite atingido");
  });
  it("suporta UTF-8 fragmentado e a última linha sem quebra", async () => {
    const bytes = new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Olá"}}]}');
    const body = new ReadableStream<Uint8Array>({ start(c) { for (const byte of bytes) c.enqueue(new Uint8Array([byte])); c.close(); } });
    expect(await readChatSse(new Response(body), () => {})).toBe("Olá");
  });
  it("Gemini não expõe partes de raciocínio", async () => {
    const body = convertGeminiStream(chunks('data: {"candidates":[{"content":{"parts":[{"text":"interno","thought":true},{"text":"final"}]}}]}\n\n'));
    expect(await readChatSse(new Response(body), () => {})).toBe("final");
  });
});
