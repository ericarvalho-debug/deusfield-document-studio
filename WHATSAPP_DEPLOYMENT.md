## Central WhatsApp — deploy and database requirements

The WhatsApp Node service persists its contacts and message history in Supabase. Run all SQL migrations under `supabase/migrations` on the Supabase project before relying on persistence (Dashboard → SQL Editor, or `supabase db push`). In particular, apply `20261129000000_persist_whatsapp_contacts.sql` and `20261130000000_whatsapp_messages_private_rls.sql`.

In Render, the `backend-gygy` Node web service must have:

- `SUPABASE_URL=https://uzzbgjwpfxokagrvmdoa.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` set to the Supabase **secret/service_role** key (never expose it as a `VITE_*` variable)
- `BAILEYS_INTERNAL_TOKEN` set to the same value configured on the frontend and Baileys service
- A persistent disk mounted at `/opt/render/project/src/auth_info` if WhatsApp auth is stored on disk

The frontend is built with `VITE_BACKEND_URL=https://backend-gygy.onrender.com` and `VITE_BAILEYS_URL=https://backend-gygy.onrender.com`. Rebuild/redeploy the static frontend after changing any `VITE_*` value; those are embedded at build time.

Check `https://backend-gygy.onrender.com/api/health` for the backend health response. The live QR and status endpoints are `/api/whatsapp/qr` and `/api/whatsapp/baileys/status` (the latter uses the internal token). If the health endpoint itself returns 404, confirm the Render service is named `backend-gygy`, runs `backend/server.js` with Node, and uses `/api/health` as its health-check path. A Render deploy does not execute Supabase SQL migrations automatically.
