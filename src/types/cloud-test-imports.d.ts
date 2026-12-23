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