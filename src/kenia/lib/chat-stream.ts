/** Leitor usado pelo chat: não silencia erros SSE ou respostas vazias. */
export async function readChatSse(res: Response, onDelta: (text: string) => void): Promise<string> {
  if (!res.body) throw new Error("Resposta sem corpo");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullResponse = "";
  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    let data;
    try { data = JSON.parse(payload); } catch { return; }
    if (data.error) {
      const message = typeof data.error === "string" ? data.error : data.error.message;
      throw new Error(message || "O provedor interrompeu a resposta.");
    }
    const delta = data.choices?.[0]?.delta?.content ?? data.choices?.[0]?.message?.content
      ?? data.delta?.text ?? data.response ?? "";
    if (typeof delta === "string" && delta) {
      fullResponse += delta;
      onDelta(delta);
    }
  };
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) handleLine(line);
    }
    buffer += decoder.decode();
    if (buffer) handleLine(buffer);
    if (!fullResponse.trim()) throw new Error("O provedor retornou uma resposta vazia.");
    return fullResponse;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
