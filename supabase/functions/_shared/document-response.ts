export type GeneratedDocument = {
  response: string;
  files: Record<string, string>;
};

const DOCUMENT_STYLES = `
  body { font-family: 'Times New Roman', Times, serif; max-width: 800px; margin: 40px auto; padding: 20px; line-height: 1.8; color: #1a1a1a; font-size: 14px; }
  h1, h2, h3 { font-family: 'Times New Roman', Times, serif; text-align: center; margin-bottom: 1em; }
  h1 { font-size: 18px; text-transform: uppercase; letter-spacing: 1px; }
  p { text-indent: 2em; margin-bottom: 0.8em; text-align: justify; }
  .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 1em; margin-bottom: 2em; }
  .clause { margin-bottom: 1.5em; }
  .clause-title { font-weight: bold; text-transform: uppercase; margin-bottom: 0.5em; }
  .signature { margin-top: 3em; text-align: center; }
  .signature-line { border-top: 1px solid #333; width: 300px; margin: 2em auto 0.5em; }
  @page { size: A4; margin: 2.5cm; }
`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, "&");
}

export function htmlToPlainText(html: string): string {
  return decodeEntities(
    html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<\/(?:p|div|h[1-6]|li|tr|section|article)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  ).replace(/\n{3,}/g, "\n\n").trim();
}

export function ensureHtmlDocument(content: string, documentType = "Documento jurídico"): string {
  const trimmed = content.trim();
  if (/<!DOCTYPE\s+html/i.test(trimmed) || /<html[\s>]/i.test(trimmed)) return trimmed;

  const body = /<\/?(?:p|div|h[1-6]|section|article|ul|ol|table|blockquote|header|main)[\s>]/i.test(trimmed)
    ? trimmed
    : `<pre style="white-space: pre-wrap; font-family: inherit; text-indent: 0;">${escapeHtml(trimmed)}</pre>`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(documentType)}</title>
<style>${DOCUMENT_STYLES}</style>
</head>
<body>
${body}
</body>
</html>`;
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function extractStructuredResponse(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const candidates = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    const parsed = parseJson(candidate);
    if (parsed) return parsed;
  }
  return null;
}

function firstString(values: unknown[]): string {
  return values.find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim() || "";
}

export function parseDocumentBuilderResponse(rawText: string, documentType = "Documento jurídico"): GeneratedDocument {
  const raw = String(rawText || "").trim();
  const parsed = extractStructuredResponse(raw);
  const legacyFiles = parsed?.files && typeof parsed.files === "object" && !Array.isArray(parsed.files)
    ? Object.values(parsed.files as Record<string, unknown>)
    : [];

  const legacyHtml = firstString(legacyFiles.filter((value) => typeof value === "string" && /<!DOCTYPE|<html|<p[\s>]|<div[\s>]/i.test(value as string)));
  const legacyText = firstString(legacyFiles.filter((value) => typeof value === "string" && !/<!DOCTYPE|<html|<p[\s>]|<div[\s>]/i.test(value as string)));
  const fencedHtml = raw.match(/```html\s*([\s\S]*?)```/i)?.[1]?.trim() || "";
  const directHtml = /<!DOCTYPE\s+html|<html[\s>]/i.test(raw) ? raw.replace(/```(?:html)?/gi, "").trim() : "";

  const html = firstString([parsed?.html, parsed?.document_html, legacyHtml, fencedHtml, directHtml]);
  const plainText = firstString([parsed?.plain_text, parsed?.text, legacyText]);
  const response = firstString([parsed?.response]) || "Documento gerado com sucesso.";

  if (!html && !plainText && !raw) return { response: "", files: {} };

  const finalHtml = ensureHtmlDocument(html || plainText || raw, documentType);
  const finalText = plainText || htmlToPlainText(finalHtml);
  const files: Record<string, string> = { "documento.html": finalHtml };
  if (finalText) files["documento.txt"] = finalText;

  return { response, files };
}
