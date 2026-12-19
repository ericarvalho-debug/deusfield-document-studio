import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
const stub = (name: string) => fileURLToPath(new URL(`./src/test/judge-stubs/${name}.ts`, import.meta.url));
export default defineConfig({
  resolve: { alias: [
    { find: "npm:@supabase/supabase-js@2/cors", replacement: stub("supabase") },
    { find: "npm:@supabase/supabase-js@2", replacement: stub("supabase") },
    { find: "../_shared/prompts.ts", replacement: stub("prompts") },
  ] },
  test: { environment: "node", include: ["src/test/judge-virtual.test.ts"], maxWorkers: 2 },
});
