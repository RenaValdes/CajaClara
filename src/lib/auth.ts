import "server-only";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type Usuario = { id: string; email: string };

/**
 * Usuario de la sesión actual, validado contra Supabase.
 * Si no hay sesión, redirige a /login. Úsalo dentro de un <Suspense>.
 */
export async function getUsuario(): Promise<Usuario> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims) {
    redirect("/login");
  }

  return { id: data.claims.sub, email: String(data.claims.email ?? "") };
}
