import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "npm:@lovable.dev/ai-gateway@0.4.1": "@lovable.dev/ai-gateway",
      "npm:zod@3.25.76": "zod",
      "npm:@supabase/supabase-js@2/cors": "@supabase/supabase-js/cors",
      "npm:@supabase/supabase-js@2": "@supabase/supabase-js",
      "https://esm.sh/@supabase/supabase-js@2": "@supabase/supabase-js",
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    setupFiles: ["./src/test/setup.ts"],
  },
});
