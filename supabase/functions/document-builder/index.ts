import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { GatewayError, streamResponse } from "npm:@lovable.dev/ai-gateway";
import { z } from "npm:zod@3.25.76";
import { parseDocumentBuilderResponse } from "../_shared/document-response.ts";

const REQUEST_SCHEMA = z.object({
  message: z.string().trim().min(1, "Descreva o documento que deseja criar.").max(20_000, "A descrição é muito longa. Reduza o texto e tente novamente."),
  history: z.array(z.object({
    role: z.string().optional(),
    content: z.unknown().optional(),
  })).max(30).optional().default([]),
  project_files: z.record(z.string(), z.unknown()).optional().default({}),
  document_type: z.string().trim().min(1).max(100).optional().default("Petição Inicial"),
}).strict();

const SYSTEM_PROMPT = `Você é um construtor de documentos jurídicos profissional brasileiro. Sua função é criar, editar e aprimorar documentos jurídicos completos e tecnicamente corretos.

REGRAS OBRIGATÓRIAS:
- Sempre use linguagem formal jurídica brasileira.
- Nunca invente artigos de lei, jurisprudência, fatos ou dados das partes; indique campos que precisam ser preenchidos quando faltar informação.
- Para petições, contratos e pareceres, produza HTML semântico completo com <!DOCTYPE html>, <html lang="pt-BR">, <head>, <meta charset="UTF-8"> e <body>.
- Inclua cabeçalho, endereçamento, fatos, fundamentação, pedidos, dispositivo e assinaturas quando forem pertinentes ao tipo de documento.
- Use CSS somente dentro de uma tag <style> no <head>, com apresentação adequada para impressão em papel A4.
- Não use Markdown, scripts, formulários ou links externos no documento.
- Retorne somente JSON válido no formato solicitado: response contém uma explicação breve; html contém o documento completo; plain_text contém o mesmo conteúdo em texto puro.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    response: { type: "string" },
    html: { type: "string" },
    plain_text: { type: "string" },
  },
  required: ["response", "html", "plain_text"],
  additionalProperties: false,
} as const;

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function gatewayFailure(error: GatewayError) {
  console.error("[document-builder] Gateway failure", {
    code: error.code,
    httpStatus: error.httpStatus,
    outcome: error.outcome,
    ids: error.ids,
  });

  if (error.code === "payment_required") {
    return jsonResponse({ error: "Os créditos de IA estão insuficientes. Revise o saldo antes de tentar novamente." }, 402);
  }
  if (error.code === "rate_limited") {
    return jsonResponse({ error: "O limite de uso da IA foi atingido. Aguarde antes de tentar novamente." }, 429);
  }
  if (error.code === "configuration_error" || error.code === "authentication_error") {
    return jsonResponse({ error: "O serviço de IA não está configurado no momento." }, 503);
  }
  if (error.code === "permission_denied") {
    return jsonResponse({ error: "O serviço de IA não autorizou esta solicitação." }, 403);
  }
  return jsonResponse({ error: "Não foi possível concluir a geração do documento. Revise o pedido antes de tentar novamente." }, 502);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Método não permitido." }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const message = String(body.message ?? "").trim();
    const history = Array.isArray(body.history) ? body.history : [];
    const projectFiles = body.project_files && typeof body.project_files === "object" ? body.project_files : {};
    const documentType = String(body.document_type ?? "Petição Inicial").trim().slice(0, 100);

    if (!message) return jsonResponse({ error: "Descreva o documento que deseja criar." }, 400);
    if (message.length > 20_000) return jsonResponse({ error: "A descrição é muito longa. Reduza o texto e tente novamente." }, 413);

    const contextParts = [`TIPO DE DOCUMENTO: ${documentType}`];
    const templates: Record<string, string> = {
      "Petição Inicial": `ESTRUTURA BASE: endereçamento ao Juízo competente; qualificação das partes; fatos em ordem cronológica; fundamentação; pedidos específicos; dispositivo; assinatura com OAB.`,
      "Contestação": `ESTRUTURA BASE: endereçamento; preliminares quando cabíveis; impugnação dos fatos e fundamentos; mérito; provas; pedidos; dispositivo e assinatura.`,
      "Recurso": `ESTRUTURA BASE: endereçamento ao Tribunal competente; qualificação; síntese do processo; análise dos erros da decisão; pedidos de reforma ou anulação; dispositivo e assinatura.`,
      "Recurso de Apelação": `ESTRUTURA BASE: endereçamento ao Tribunal competente; qualificação; síntese do processo; análise dos erros da sentença; pedidos de reforma ou anulação; dispositivo e assinatura.`,
    };
    if (templates[documentType]) contextParts.push(templates[documentType]);

    const existingFiles = Object.entries(projectFiles as Record<string, unknown>)
      .filter((entry): entry is [string, string] => typeof entry[1] === "string")
      .slice(0, 5);
    if (existingFiles.length > 0) {
      contextParts.push(`DOCUMENTOS ATUAIS PARA EDIÇÃO:\n${existingFiles.map(([name, content]) => `--- ${name} ---\n${content.slice(0, 8_000)}`).join("\n\n")}`);
    }

    const input = [
      ...history.slice(-15).map((item: { role?: unknown; content?: unknown }) => ({
        role: item?.role === "assistant" ? "assistant" as const : "user" as const,
        content: String(item?.content || "").slice(0, 8_000),
      })).filter((item: { content: string }) => item.content.trim()),
      {
        role: "user" as const,
        content: `${message}\n\nRetorne somente um objeto JSON válido com response, html e plain_text. Gere o documento completo, sem Markdown.`,
      },
    ];

    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: `${SYSTEM_PROMPT}\n\n${contextParts.join("\n\n")}`,
      input,
      max_output_tokens: 8_000,
      text: {
        format: {
          type: "json_schema",
          name: "legal_document",
          schema: RESPONSE_SCHEMA,
          strict: true,
        },
      },
    });

    let rawText = "";
    let refusal = "";
    let incomplete = false;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") rawText += event.delta;
      if (event.type === "response.refusal.delta") refusal += event.delta;
      if (event.type === "response.incomplete") incomplete = true;
      if (event.type === "response.failed") {
        console.error("[document-builder] Response failed", event.response.error);
        return jsonResponse({ error: "A IA não conseguiu concluir o documento." }, 502);
      }
    }

    if (refusal && !rawText) return jsonResponse({ error: "A IA recusou este pedido. Reformule a descrição do documento." }, 422);
    if (incomplete) return jsonResponse({ error: "A resposta ficou incompleta. Divida o pedido em partes menores e tente novamente." }, 502);
    if (!rawText.trim()) return jsonResponse({ error: "A IA retornou uma resposta vazia. Tente novamente sem enviar o mesmo pedido automaticamente." }, 502);

    const result = parseDocumentBuilderResponse(rawText, documentType);
    if (Object.keys(result.files).length === 0) return jsonResponse({ error: "Não foi possível montar o documento retornado pela IA." }, 502);

    return jsonResponse({ ...result, provider: "lovable" });
  } catch (error) {
    if (error instanceof GatewayError) return gatewayFailure(error);
    console.error("[document-builder] Unexpected failure", error);
    return jsonResponse({ error: "Ocorreu um erro interno ao gerar o documento." }, 500);
  }
});
