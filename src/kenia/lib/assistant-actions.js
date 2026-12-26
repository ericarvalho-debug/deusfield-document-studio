/** Executa no painel as ações decididas pela Assistente Kênia. */
export const PAGES = {
  dashboard: "/app", agenda: "/app/agenda", crm: "/app/crm", processos: "/app/processes", financeiro: "/app/finance",
  whatsapp: "/app/whatsapp", mensagens: "/app/whatsapp-logs", configuracoes: "/app/settings",
  tarefas: "/app/secretary-tasks", metricas: "/app/analytics", chaves: "/app/keys",
};

export const DATA_CHANGED = "kenia:data-changed";

const list = (data) => (Array.isArray(data) ? data : data?.items || []);

/** Resumo com os ids, para a assistente saber qual registro alterar. */
export function panelContext({ appointments = [], leads = [], processes = [], transactions = [], contacts = [] } = {}) {
  const rows = (items, fields) => JSON.stringify(list(items).slice(-150).map((item) =>
    Object.fromEntries(fields.filter((f) => item[f] != null && item[f] !== "").map((f) => [f, item[f]]))));
  return [
    `AGENDAMENTOS: ${rows(appointments, ["id", "client_name", "phone", "appointment_date", "appointment_time", "starts_at", "legal_area", "status"])}`,
    `LEADS: ${rows(leads, ["id", "name", "phone", "case_type", "stage"])}`,
    `PROCESSOS: ${rows(processes, ["id", "client_name", "process_number", "case_type", "status"])}`,
    `LANÇAMENTOS: ${rows(transactions, ["id", "type", "description", "amount", "status"])}`,
    `CONTATOS: ${rows(contacts, ["name", "phone"])}`,
  ].join("\n");
}

const startsAt = (day, hour) => {
  const value = new Date(`${day}T${hour}:00`);
  if (Number.isNaN(value.getTime())) throw new Error("Data ou horário inválido");
  return value;
};

const find = (items, id) => {
  const item = list(items).find((i) => String(i.id) === String(id));
  if (!item) throw new Error("Registro não encontrado");
  return item;
};

const day = (a) => a.appointment_date || String(a.starts_at || "").slice(0, 10);
const hour = (a) => String(a.appointment_time || new Date(a.starts_at).toTimeString()).slice(0, 5);
const br = (iso) => String(iso).split("-").reverse().join("/");

async function run({ name, args }, { api, db, data, confirm, navigate }) {
  const check = ({ error, data: rows }) => {
    if (error) throw error;
    if (!rows?.length) throw new Error("Sem permissão para alterar este registro");
  };
  const remove = async (items, label, erase) => {
    const item = find(items, args.id);
    const title = item.client_name || item.name || item.description || args.id;
    if (!confirm(`Excluir ${label} "${title}"?`)) return `Exclusão de ${title} cancelada.`;
    await erase();
    return `${label} ${title} excluído.`;
  };

  switch (name) {
    case "open_page":
      if (!PAGES[args.page]) throw new Error("Tela desconhecida");
      navigate(PAGES[args.page]);
      return "Tela aberta.";
    case "create_appointment": {
      const when = startsAt(args.date, args.time);
      await api.post("/appointments", {
        client_name: args.client_name, phone: args.phone || null, legal_area: args.area || "Atendimento",
        starts_at: when.toISOString(), appointment_date: args.date, appointment_time: args.time, status: "scheduled", source: "voice_orb",
      });
      return `Agendado ${args.client_name} em ${br(args.date)} às ${args.time}.`;
    }
    case "update_appointment": {
      const item = find(data.appointments, args.id);
      const change = { updated_at: new Date().toISOString() };
      if (args.date || args.time) {
        change.appointment_date = args.date || day(item);
        change.appointment_time = args.time || hour(item);
        startsAt(change.appointment_date, change.appointment_time);
      }
      if (args.status) change.status = args.status;
      check(await db.from("appointments").update(change).eq("id", args.id).select("id"));
      const when = change.appointment_date ? ` para ${br(change.appointment_date)} às ${change.appointment_time}` : "";
      return `Agendamento de ${item.client_name} atualizado${when}.`;
    }
    case "delete_appointment":
      return remove(data.appointments, "Agendamento", async () => check(await db.from("appointments").delete().eq("id", args.id).select("id")));
    case "create_lead":
      await api.post("/leads", { name: args.name, phone: args.phone || "", case_type: args.case_type || "" });
      return `Lead ${args.name} cadastrado.`;
    case "update_lead":
      find(data.leads, args.id);
      await api.patch(`/leads/${args.id}`, { stage: args.stage });
      return "Etapa do lead atualizada.";
    case "delete_lead":
      return remove(data.leads, "Lead", () => api.delete(`/leads/${args.id}`));
    case "create_process":
      await api.post("/processes", { client_name: args.client_name, process_number: args.process_number, case_type: args.case_type || "", status: "Em andamento" });
      return `Processo de ${args.client_name} cadastrado.`;
    case "delete_process":
      return remove(data.processes, "Processo", () => api.delete(`/processes/${args.id}`));
    case "create_transaction":
      await api.post("/finance/transactions", { type: args.type, description: args.description, amount: Number(args.amount), status: args.status || "pendente" });
      return `Lançamento de ${args.type} registrado.`;
    case "update_transaction":
      find(data.transactions, args.id);
      await api.patch(`/finance/transactions/${args.id}`, { status: args.status });
      return "Lançamento atualizado.";
    case "delete_transaction":
      return remove(data.transactions, "Lançamento", () => api.delete(`/finance/transactions/${args.id}`));
    case "send_whatsapp": {
      if (!confirm(`Enviar para ${args.name || args.phone} (${args.phone}):\n\n${args.message}`)) return "Envio cancelado.";
      await api.post("/whatsapp/send", { phone: args.phone, contact_phone: args.phone, text: args.message, from_me: true });
      return `Mensagem enviada para ${args.name || args.phone}.`;
    }
    default:
      throw new Error("Ação desconhecida");
  }
}

/** Devolve uma frase por ação, inclusive as que falharam. */
export async function runActions(actions, deps) {
  const results = [];
  for (const action of actions) {
    try {
      results.push(await run({ name: action.name, args: action.args || {} }, deps));
    } catch (error) {
      results.push(`Não consegui: ${error.message}.`);
    }
  }
  return results;
}
