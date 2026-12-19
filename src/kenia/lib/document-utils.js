const DOCUMENT_STYLES = `
  body { font-family: 'Times New Roman', Times, serif; max-width: 800px; margin: 40px auto; padding: 20px; line-height: 1.8; color: #1a1a1a; font-size: 14px; }
  h1, h2, h3 { font-family: 'Times New Roman', Times, serif; text-align: center; margin-bottom: 1em; }
  h1 { font-size: 18px; text-transform: uppercase; letter-spacing: 1px; }
  p { text-indent: 2em; margin-bottom: 0.8em; text-align: justify; }
  .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 1em; margin-bottom: 2em; }
  .signature { margin-top: 3em; text-align: center; }
  .signature-line { border-top: 1px solid #333; width: 300px; margin: 2em auto 0.5em; }
  @page { size: A4; margin: 2.5cm; }
`;

export function escapeDocumentText(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getPrimaryDocumentName(documents) {
  const names = Object.keys(documents || {});
  return names.find((name) => name === "documento.html")
    || names.find((name) => /\.html?$/i.test(name))
    || names.find((name) => name === "documento.txt")
    || names[0]
    || "";
}

export function buildDocumentPreviewHtml(documents) {
  const primaryName = getPrimaryDocumentName(documents);
  if (!primaryName) return "";

  const primary = String(documents[primaryName] || "");
  const css = String(documents["estilos.css"] || "");
  if (!/\.html?$/i.test(primaryName)) {
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><style>${DOCUMENT_STYLES}</style></head><body><pre style="white-space:pre-wrap;font-family:inherit;text-indent:0;">${escapeDocumentText(primary)}</pre></body></html>`;
  }

  if (/<!DOCTYPE\s+html|<html[\s>]/i.test(primary)) {
    if (css && !/<style[^>]*>/i.test(primary)) {
      return primary.replace(/<\/head>/i, `<style>${css}</style></head>`);
    }
    return primary;
  }

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${DOCUMENT_STYLES}\n${css}</style></head><body>${primary}</body></html>`;
}

export function sanitizeDocumentHtml(html) {
  const source = String(html || "");
  if (typeof DOMParser === "undefined") {
    return source
      .replace(/<(script|iframe|object|embed|base|link)[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<(script|iframe|object|embed|base|link)[^>]*\/?>/gi, "")
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\s(?:href|src)\s*=\s*(["']?)\s*javascript:[^"'\s>]*\1/gi, "");
  }

  const parsed = new DOMParser().parseFromString(source, "text/html");
  parsed.querySelectorAll("script, iframe, object, embed, base, link, meta[http-equiv]").forEach((element) => element.remove());
  parsed.querySelectorAll("*").forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim().toLowerCase();
      if (name.startsWith("on") || name === "srcdoc" || ((name === "href" || name === "src") && value.startsWith("javascript:"))) {
        element.removeAttribute(attribute.name);
      }
    }
  });
  return `<!DOCTYPE html>\n${parsed.documentElement.outerHTML}`;
}

export function htmlToWordDocument(html) {
  const sanitized = sanitizeDocumentHtml(html);
  const bodyMatch = sanitized.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const body = bodyMatch ? bodyMatch[1] : sanitized.replace(/<!DOCTYPE[^>]*>|<\/?html[^>]*>|<\/?head[^>]*>|<meta[^>]*>/gi, "");
  const styleMatches = [...sanitized.matchAll(/<style[^>]*>[\s\S]*?<\/style>/gi)].map((match) => match[0]).join("\n");

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="UTF-8">
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->
<style>${DOCUMENT_STYLES}</style>
${styleMatches}
</head>
<body>${body}</body>
</html>`;
}

export function htmlToPlainText(html) {
  const sanitized = sanitizeDocumentHtml(html);
  if (typeof DOMParser !== "undefined") {
    const parsed = new DOMParser().parseFromString(sanitized, "text/html");
    parsed.querySelectorAll("style, script, head").forEach((element) => element.remove());
    return (parsed.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
  }
  return sanitized.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function deliverFile(blob, filename) {
  const file = new File([blob], filename, { type: blob.type });
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}

export async function documentFunctionError(error) {
  let details = null;
  try {
    const response = error?.context;
    if (response instanceof Response) details = await response.clone().json();
  } catch {}
  const message = details?.error || details?.message || error?.message || String(error);
  return new Error(String(message || "Não foi possível gerar o documento."));
}
