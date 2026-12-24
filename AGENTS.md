# Architecture

- The imported product remains a Vite + React application rooted at `src/kenia/App.jsx`; keep feature work inside that structure instead of creating a second app.
- Lovable Cloud owns the generated Supabase client, database types, environment file and project-level `supabase/config.toml`; do not replace these files with copies from the source repository.
- Document-generation rules and response normalization live in focused, testable modules rather than inside the page component so regressions can be tested without rendering the full app.
- WhatsApp secretary inference and the Cloud option in multi-model chat share the server-side cloud-text module; webhook history is service-only and delivery claims are durable to prevent duplicate replies.
