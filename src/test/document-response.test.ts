import { describe, expect, it } from "vitest";
import { parseDocumentBuilderResponse } from "../../supabase/functions/_shared/document-response";

describe("interpretação da resposta do construtor de documentos", () => {
  it("aceita o formato estruturado e padroniza os arquivos reconhecidos pela tela", () => {
    const result = parseDocumentBuilderResponse(JSON.stringify({
      response: "Petição criada.",
      html: "<!DOCTYPE html><html><body><h1>Petição inicial</h1></body></html>",
      plain_text: "Petição inicial",
    }), "Petição Inicial");

    expect(result.response).toBe("Petição criada.");
    expect(result.files["documento.html"]).toContain("Petição inicial");
    expect(result.files["documento.txt"]).toBe("Petição inicial");
  });

  it("converte arquivos antigos com nomes arbitrários para documento.html", () => {
    const result = parseDocumentBuilderResponse(JSON.stringify({
      response: "Pronto",
      files: { "peticao-inicial.html": "<h1>Excelentíssimo</h1>" },
    }));
    expect(result.files["documento.html"]).toContain("<!DOCTYPE html>");
    expect(result.files["documento.html"]).toContain("Excelentíssimo");
  });

  it("lê JSON dentro de bloco de código", () => {
    const raw = "```json\n{\"response\":\"Pronto\",\"html\":\"<p>Conteúdo</p>\",\"plain_text\":\"Conteúdo\"}\n```";
    expect(parseDocumentBuilderResponse(raw).files["documento.html"]).toContain("<p>Conteúdo</p>");
  });

  it("aceita HTML direto sem expor marcações de bloco de código", () => {
    const result = parseDocumentBuilderResponse("```html\n<!DOCTYPE html><html><body><p>Contrato</p></body></html>\n```");
    expect(result.files["documento.html"]).toContain("Contrato");
    expect(result.files["documento.html"]).not.toContain("```");
  });

  it("transforma texto simples em HTML escapado", () => {
    const result = parseDocumentBuilderResponse("Notificação <destinatário> & anexos");
    expect(result.files["documento.html"]).toContain("&lt;destinatário&gt; &amp; anexos");
    expect(result.files["documento.html"]).not.toContain("Notificação <destinatário>");
  });

  it("não inventa um documento quando a resposta está vazia", () => {
    expect(parseDocumentBuilderResponse("").files).toEqual({});
  });
});
