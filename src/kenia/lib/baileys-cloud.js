// Adaptador axios: as rotas /whatsapp/baileys/* passam pela função da nuvem.
import { AxiosError } from "axios";
import { supabase } from "@/integrations/supabase/client";

export async function baileysCloudAdapter(config) {
  const action = String(config.url || "").split("?")[0].replace(/^\/whatsapp\/baileys\//, "");
  const { data, error } = await supabase.functions.invoke("whatsapp-proxy", { body: { action } });
  const response = { data, status: 200, statusText: "OK", headers: {}, config, request: {} };
  if (!error) return response;
  response.status = error.context?.status || 503;
  response.data = (await error.context?.json?.().catch(() => null)) || { error: "Não foi possível falar com o serviço do WhatsApp." };
  throw new AxiosError(response.data.error, "ERR_BAD_RESPONSE", config, {}, response);
}
