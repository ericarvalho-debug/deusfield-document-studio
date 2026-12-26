export class JudgeRequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function judgeHttpError(response: Response): Promise<JudgeRequestError> {
  const raw = await response.text();
  let detail = raw;
  try {
    const data = JSON.parse(raw);
    detail = [typeof data.error === "string" ? data.error : data.error?.message, data.message, data.details].filter(Boolean).join(" ");
  } catch { /* Non-JSON errors still retain their HTTP status. */ }
  const status = /payment_required|not enough credits/i.test(detail) ? 402 : response.status;
  if (status === 402) return new JudgeRequestError("O Juiz Virtual está sem créditos de IA. Recarregue os créditos da Lovable para gerar o parecer. Sua pergunta foi preservada.", 402);
  if (status === 401) return new JudgeRequestError("Sua sessão expirou. Entre novamente para consultar o Juiz Virtual.", 401);
  if (status === 403) return new JudgeRequestError("O acesso ao modelo foi recusado. Verifique as permissões de IA na Lovable.", 403);
  if (status === 429) return new JudgeRequestError("O limite de consultas de IA foi atingido. Aguarde antes de tentar novamente.", 429);
  if (status >= 500) return new JudgeRequestError(`O serviço de IA não conseguiu gerar o parecer (${status}). Verifique os créditos e a disponibilidade do modelo antes de tentar novamente.`, status);
  return new JudgeRequestError(`Não foi possível consultar o Juiz Virtual (${status}).`, status);
}