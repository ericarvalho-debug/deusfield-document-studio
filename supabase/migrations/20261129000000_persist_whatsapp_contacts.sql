-- Persistência dos contatos do WhatsApp (a Central de Mensagens antes vivia
-- apenas em memória no backend Node e sumia a cada restart do Render).
create table if not exists public.whatsapp_contacts (
  id text primary key,
  user_id uuid,
  jid text,
  phone text,
  phone_normalized text,
  name text,
  last_message text default '',
  last_message_at timestamptz default now(),
  unread integer default 0,
  avatar_color text default 'bg-gold-600',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_whatsapp_contacts_last_message_at
  on public.whatsapp_contacts (last_message_at desc);

alter table public.whatsapp_contacts enable row level security;

drop policy if exists whatsapp_contacts_select on public.whatsapp_contacts;
create policy whatsapp_contacts_select on public.whatsapp_contacts
  for select to public
  using ((auth.uid() = user_id) or (user_id is null));

drop policy if exists whatsapp_contacts_insert on public.whatsapp_contacts;
create policy whatsapp_contacts_insert on public.whatsapp_contacts
  for insert to public
  with check ((auth.uid() = user_id) or (user_id is null));

drop policy if exists whatsapp_contacts_update on public.whatsapp_contacts;
create policy whatsapp_contacts_update on public.whatsapp_contacts
  for update to public
  using ((auth.uid() = user_id) or (user_id is null))
  with check ((auth.uid() = user_id) or (user_id is null));

drop policy if exists whatsapp_contacts_delete on public.whatsapp_contacts;
create policy whatsapp_contacts_delete on public.whatsapp_contacts
  for delete to public
  using ((auth.uid() = user_id) or (user_id is null));

grant select, insert, update, delete on public.whatsapp_contacts to anon, authenticated;
grant all on public.whatsapp_contacts to service_role;

-- Segurança: wa_auth_state guarda as credenciais da sessão do WhatsApp.
-- Antes qualquer portador da chave anon (pública) podia ler/escrever.
-- Agora só o service_role (backend no Render) acessa.
alter table public.wa_auth_state enable row level security;

drop policy if exists wa_auth_state_all on public.wa_auth_state;
drop policy if exists wa_auth_state_service_role on public.wa_auth_state;
create policy wa_auth_state_service_role on public.wa_auth_state
  for all to service_role
  using (true)
  with check (true);

revoke all on public.wa_auth_state from anon, authenticated;
grant all on public.wa_auth_state to service_role;
