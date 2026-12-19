// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  buildDocumentPreviewHtml,
  downloadBlob,
  getPrimaryDocumentName,
  htmlToPlainText,
  htmlToWordDocument,
  sanitizeDocumentHtml,
} from "../kenia/lib/document-utils";

describe("utilitários da tela de documentos", () => {
  it("reconhece o HTML principal mesmo com outro nome de arquivo", () => {
    const documents = { "peticao-inicial.html": "<h1>Petição</h1>" };
    expect(getPrimaryDocumentName(documents)).toBe("peticao-inicial.html");
    expect(buildDocumentPreviewHtml(documents)).toContain("<h1>Petição</h1>");
  });

  it("escapa texto simples na pré-visualização", () => {
    expect(buildDocumentPreviewHtml({ "documento.txt": "2 < 3 & 5 > 4" })).toContain("2 &lt; 3 &amp; 5 &gt; 4");
  });

  it("remove scripts e manipuladores ativos do documento", () => {
    const result = sanitizeDocumentHtml("<html><body onload='alert(1)'><script>alert(1)</script><a href='javascript:alert(1)'>Link</a><p onclick='alert(1)'>Texto</p></body></html>");
    expect(result).not.toContain("<script");
    expect(result).not.toContain("onload");
    expect(result).not.toContain("onclick");
    expect(result).not.toContain("javascript:");
    expect(result).toContain("Texto");
  });

  it("gera um arquivo Word completo e sem scripts", () => {
    const result = htmlToWordDocument("<!DOCTYPE html><html><head><style>p{color:#111}</style></head><body><p>Cláusula</p><script>alert(1)</script></body></html>");
    expect(result).toContain("Cláusula");
    expect(result).toContain("p{color:#111}");
    expect(result).not.toContain("<script");
    expect(result.trim().endsWith("</html>")).toBe(true);
  });

  it("extrai somente o texto visível para copiar", () => {
    expect(htmlToPlainText("<html><head><style>p{color:red}</style></head><body><h1>Título</h1><p>Conteúdo</p></body></html>")).toBe("TítuloConteúdo");
  });

  it("mantém o endereço do download até o navegador concluir a leitura", () => {
    vi.useFakeTimers();
    const create = vi.fn(() => "blob:documento");
    const revoke = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: create, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revoke, configurable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadBlob(new Blob(["conteúdo"]), "documento.txt");
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30_000);
    expect(revoke).toHaveBeenCalledWith("blob:documento");
    expect(click).toHaveBeenCalledOnce();
    delete URL.createObjectURL;
    delete URL.revokeObjectURL;
    click.mockRestore(); vi.useRealTimers();
  });
});
