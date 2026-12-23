## Central WhatsApp — deploy and database requirements

The WhatsApp Node service persists its contacts and message history in Supabase. Run all SQL migrations under `supabase/migrations` on the Supabase project before relying on persistence (Dashboard → SQL Editor, or `supabase db push`). In particular, apply `20261129000000_persist_whatsapp_contacts.sql` and `20261130000000_whatsapp_messages_private_rls.sql`.

In Render, the `backend-gygy` Node web service must have:

- `SUPABASE_URL=https://uzzbgjwpfxokagrvmdoa.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` set to the Supabase **secret/service_role** key (never expose it as a `VITE_*` variable)
- `BAILEYS_INTERNAL_TOKEN` set to the same value configured on the Baileys service (never expose it in the frontend)
- A persistent disk mounted at `/opt/render/project/src/auth_info` if WhatsApp auth is stored on disk

The frontend is built with `VITE_BACKEND_URL=https://backend-gygy.onrender.com`. Baileys requests go through this backend, which forwards them to Railway; keep `BAILEYS_URL` and `BAILEYS_INTERNAL_TOKEN` configured on the backend, not in frontend `VITE_*` variables. Set `CORS_ORIGIN` on the backend to the exact dashboard origin (comma-separated if there is more than one); published and current Lovable preview origins are included in the repository defaults.

Check `https://backend-gygy.onrender.com/api/health` for the backend health response. The dashboard reads QR and status through `/api/whatsapp/baileys/*`; the backend adds the private token when it forwards requests to the sidecar. If the health endpoint itself returns 404, confirm the Render service is named `backend-gygy`, runs `backend/server.js` with Node, and uses `/api/health` as its health-check path. A Render deploy does not execute Supabase SQL migrations automatically.
