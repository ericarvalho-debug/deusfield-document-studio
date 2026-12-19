export type ContentPart = {
  type: string;
  text?: string;
  image_url?: { url: string };
  file?: { filename: string; file_data: string };
};
export type JudgeMessage = { role: string; content: string | ContentPart[] };

/** Mantém os papéis e os documentos; nunca reduz a conversa a uma string. */
export async function requestJudgeChat(options: {
  baseUrl: string;
  authorization: string | null;
  apiKey: string;
  model: string;
  system: string;
  messages: JudgeMessage[];
  signal?: AbortSignal;
}, fetcher: typeof fetch = fetch): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: options.apiKey,
  };
  if (options.authorization) headers["Authorization"] = options.authorization;
  return fetcher(`${options.baseUrl.replace(/\/+$/, "")}/functions/v1/multi-model-chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ model: options.model, system: options.system, messages: options.messages, cloudOnly: true }),
    signal: options.signal ?? AbortSignal.timeout(150_000),
  });
}

function dataSource(url: string) {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(url);
  const mime = match?.[1];
  const data = match?.[2];
  return mime && data ? { mime, data } : null;
}

export function convertMessagesForProvider(messages: JudgeMessage[], provider: "openai" | "anthropic") {
  return messages.map((message) => {
    let content = message.content;
    if (typeof content === "string" && content.startsWith("data:image/")) {
      content = [{ type: "image_url", image_url: { url: content } }];
    }
    if (provider === "openai" || typeof content === "string") return { ...message, content };
    return { ...message, content: content.map((part) => {
      if (part.type === "image_url" && part.image_url) {
        const source = dataSource(part.image_url.url);
        return { type: "image", source: source
          ? { type: "base64", media_type: source.mime, data: source.data }
          : { type: "url", url: part.image_url.url } };
      }
      if (part.type === "file" && part.file) {
        const source = dataSource(part.file.file_data);
        if (!source) throw new Error(`Documento inválido: ${part.file.filename}`);
        return { type: "document", title: part.file.filename,
          source: { type: "base64", media_type: source.mime, data: source.data } };
      }
      return part;
    }) };
  });
}

export function convertMessagesForGemini(messages: JudgeMessage[]) {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: typeof message.content === "string" ? [{ text: message.content }] : message.content.map((part) => {
      if (part.type === "text") return { text: part.text ?? "" };
      const url = part.image_url?.url ?? part.file?.file_data;
      const source = url ? dataSource(url) : null;
      if (!source) throw new Error("O Gemini precisa de anexos em base64.");
      return { inline_data: { mime_type: source.mime, data: source.data } };
    }),
  }));
}
