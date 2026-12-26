import { describe, it, expect, vi } from "vitest";
import { runActions } from "@/kenia/lib/assistant-actions";

const deps = (overrides = {}) => {
  const query = { eq: () => query, select: async () => ({ data: [{ id: "a1" }] }) };
  return {
    api: { post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
    db: { from: () => ({ update: vi.fn(() => query), delete: vi.fn(() => query) }) },
    data: { appointments: [{ id: "a1", client_name: "Maria", appointment_date: "2026-12-28", appointment_time: "10:00:00" }], leads: [{ id: "l1", name: "João" }] },
    confirm: () => true,
    navigate: vi.fn(),
    ...overrides,
  };
};

describe("ações da Assistente Kênia", () => {
  it("altera só o horário e mantém a data", async () => {
    const [result] = await runActions([{ name: "update_appointment", args: { id: "a1", time: "15:30" } }], deps());
    expect(result).toBe("Agendamento de Maria atualizado para 28/12/2026 às 15:30.");
  });

  it("não exclui sem confirmação", async () => {
    const d = deps({ confirm: () => false });
    const [result] = await runActions([{ name: "delete_lead", args: { id: "l1" } }], d);
    expect(result).toContain("cancelada");
    expect(d.api.delete).not.toHaveBeenCalled();
  });

  it("recusa id que não existe", async () => {
    const [result] = await runActions([{ name: "delete_lead", args: { id: "zzz" } }], deps());
    expect(result).toBe("Não consegui: Registro não encontrado.");
  });
});
