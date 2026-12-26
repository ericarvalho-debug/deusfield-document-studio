import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// Guarda contatos e mensagens em um volume, para o histórico sobreviver a reinícios.
// Sem volume (DATA_DIR vazio) não faz nada.
export function createWaStore(contacts, messages, { dir = process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.DATA_DIR, delayMs = 1000 } = {}) {
  if (!dir) return { save() {}, flush() {} };
  const file = join(dir, "whatsapp.json");
  try {
    mkdirSync(dir, { recursive: true });
    const data = JSON.parse(readFileSync(file, "utf8"));
    for (const [id, contact] of data.contacts) contacts.set(id, contact);
    for (const [id, list] of data.messages) messages.set(id, list);
  } catch (error) {
    if (error.code !== "ENOENT") console.warn("[wa-store] histórico não carregado:", error.message);
  }
  let timer = null;
  const flush = () => {
    clearTimeout(timer);
    timer = null;
    try {
      writeFileSync(`${file}.tmp`, JSON.stringify({ contacts: [...contacts], messages: [...messages].map(([id, list]) => [id, list.slice(-500)]) }), { mode: 0o600 });
      renameSync(`${file}.tmp`, file);
    } catch (error) {
      console.warn("[wa-store] histórico não salvo:", error.message);
    }
  };
  return { save() { timer ||= setTimeout(flush, delayMs); }, flush };
}
