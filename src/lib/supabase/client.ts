import { createBrowserClient } from "@supabase/ssr";

import { supabaseEnv } from "./env";

/** Cliente de Supabase para Client Components (corre en el navegador). */
export function createClient() {
  const { url, key } = supabaseEnv();
  return createBrowserClient(url, key);
}
