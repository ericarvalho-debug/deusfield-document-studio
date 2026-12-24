// Tests import Cloud functions; resolve Deno specifiers to the installed SDK types.
declare module "https://esm.sh/@supabase/supabase-js@2" {
  export { createClient } from "@supabase/supabase-js";
}

declare module "npm:@supabase/supabase-js@2" {
  export { createClient } from "@supabase/supabase-js";
}

declare module "npm:@supabase/supabase-js@2/cors" {
  export { corsHeaders } from "@supabase/supabase-js/cors";
}

declare module "npm:@lovable.dev/ai-gateway@0.4.1" {
  export { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
}

declare module "npm:zod@3.25.76" {
  export { z } from "zod";
}