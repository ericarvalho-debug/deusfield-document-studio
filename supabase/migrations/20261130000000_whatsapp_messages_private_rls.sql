-- The Node WhatsApp backend stores conversations here. Keep this table private:
-- backend access uses SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS.
create table if not exists public.whatsapp_messages (
  id uuid primary key,
  user_id uuid,
  contact_id text not null,
  contact_name text,
  contact_phone text,
  text text not null,
  from_me boolean not null default false,
  provider_message_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_whatsapp_messages_contact_created
  on public.whatsapp_messages (contact_id, created_at asc);

create index if not exists idx_whatsapp_messages_created
  on public.whatsapp_messages (created_at desc);

alter table public.whatsapp_messages enable row level security;

-- Contacts and message contents must not be readable using the public anon key.
-- The Node service uses the service-role key and remains able to read/write.
drop policy if exists whatsapp_contacts_select on public.whatsapp_contacts;
drop policy if exists whatsapp_contacts_insert on public.whatsapp_contacts;
drop policy if exists whatsapp_contacts_update on public.whatsapp_contacts;
drop policy if exists whatsapp_contacts_delete on public.whatsapp_contacts;
create policy whatsapp_contacts_service_role on public.whatsapp_contacts
  for all to service_role using (true) with check (true);

create policy whatsapp_messages_service_role on public.whatsapp_messages
  for all to service_role using (true) with check (true);

revoke all on public.whatsapp_contacts from anon, authenticated;
revoke all on public.whatsapp_messages from anon, authenticated;
grant all on public.whatsapp_contacts to service_role;
grant all on public.whatsapp_messages to service_role;
