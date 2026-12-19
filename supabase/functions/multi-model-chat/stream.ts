/** Gemini SSE → OpenAI SSE; mantém eventos completos entre blocos de rede. */
export function convertGeminiStream(source: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let hasText = false;
  const emit = (line: string, controller: TransformStreamDefaultController<Uint8Array>) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    let data;
    try { data = JSON.parse(payload); } catch { return; }
    if (data.error) throw new Error("O Gemini retornou um erro.");
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const text = parts.filter((part: { text?: string; thought?: boolean }) => !part.thought)
      .map((part: { text?: string }) => part.text ?? "").join("");
    if (text) {
      hasText = true;
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
    }
  };
  return source.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) emit(line, controller);
    },
    flush(controller) {
      buffer += decoder.decode();
      if (buffer) emit(buffer, controller);
      if (!hasText) throw new Error("O Gemini retornou uma resposta vazia.");
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
    },
  }));
}
