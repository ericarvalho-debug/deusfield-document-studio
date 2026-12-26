import { useState } from "react";
import { KeyRound, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/kenia/components/ui/card";
import { Button } from "@/kenia/components/ui/button";
import { Input } from "@/kenia/components/ui/input";
import { Badge } from "@/kenia/components/ui/badge";
import { invokeKeys } from "@/kenia/lib/training-api";

const STATUS = {
  em_uso: ["Em uso", "bg-emerald-100 text-emerald-800"],
  reserva: ["Reserva", "bg-nude-100 text-nude-700"],
  esgotada: ["Esgotada", "bg-rose-100 text-rose-700"],
};

const hour = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

export default function ApiKeys() {
  const [password, setPassword] = useState("");
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ provider: "gemini", key: "", label: "" });

  const call = async (action, extra) => {
    setBusy(true);
    const { data: result, error } = await invokeKeys(action, { password, ...extra });
    setBusy(false);
    if (error) { toast.error(error.message); return false; }
    setData(result);
    return true;
  };

  const add = async (event) => {
    event.preventDefault();
    if (await call("add", form)) {
      setForm({ ...form, key: "", label: "" });
      toast.success("Chave adicionada");
    }
  };

  const remove = (item) => {
    if (window.confirm(`Remover a chave terminada em ${item.last4}?`)) call("remove", { id: item.id });
  };

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="font-display text-2xl font-semibold text-nude-900 flex items-center gap-2">
          <KeyRound className="w-6 h-6 text-gold-700" /> Chaves de IA
        </h1>
        <p className="text-sm text-nude-600">Quando uma chave atinge o limite ou deixa de funcionar, a próxima do mesmo provedor entra sozinha.</p>
      </div>

      {!data ? (
        <Card className="p-4 border-nude-200">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); call("list"); }}>
            <Input type="password" placeholder="Senha de administrador" value={password} onChange={(e) => setPassword(e.target.value)} />
            <Button type="submit" disabled={busy || !password} className="bg-gold-600 hover:bg-gold-700 text-white">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Entrar"}
            </Button>
          </form>
        </Card>
      ) : (
        <>
          {!data.persistent && (
            <Card className="p-3 border-amber-300 bg-amber-50 text-sm text-amber-900">
              O servidor não tem disco permanente: as chaves adicionadas aqui somem quando ele reiniciar. Adicione um volume ao serviço na Railway.
            </Card>
          )}

          <Card className="p-4 border-nude-200">
            <form onSubmit={add} className="grid gap-2 md:grid-cols-[160px_1fr_160px_auto]">
              <select aria-label="Provedor" className="border border-nude-300 rounded-md px-2 text-sm bg-white h-9"
                value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
                {data.providers.map((p) => <option key={p.provider} value={p.provider}>{p.label}</option>)}
              </select>
              <Input type="password" autoComplete="off" placeholder="Cole a chave" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} />
              <Input placeholder="Apelido (opcional)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
              <Button type="submit" disabled={busy || !form.key.trim()} className="bg-gold-600 hover:bg-gold-700 text-white">
                <Plus className="w-4 h-4 mr-1" /> Adicionar
              </Button>
            </form>
          </Card>

          {data.providers.map((p) => (
            <Card key={p.provider} className="p-4 border-nude-200">
              <h2 className="font-medium text-nude-900 mb-2">{p.label}</h2>
              {!p.keys.length && <p className="text-sm text-nude-500">Nenhuma chave.</p>}
              <ul className="space-y-2">
                {p.keys.map((item) => (
                  <li key={item.id} className="flex items-center gap-2 text-sm">
                    <code className="text-nude-700">••••{item.last4}</code>
                    <span className="flex-1 truncate text-nude-600">{item.label}</span>
                    <Badge className={STATUS[item.status][1]}>
                      {STATUS[item.status][0]}{item.returnsAt ? ` até ${hour(item.returnsAt)}` : ""}
                    </Badge>
                    {!item.server && (
                      <Button variant="ghost" size="sm" aria-label="Remover chave" onClick={() => remove(item)} disabled={busy}>
                        <Trash2 className="w-4 h-4 text-rose-600" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          <Button variant="outline" onClick={() => call("list")} disabled={busy}>Atualizar situação</Button>
        </>
      )}
    </div>
  );
}
