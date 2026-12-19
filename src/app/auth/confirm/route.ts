import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Destino del enlace del correo de confirmación de Supabase. Acepta los dos formatos:
 * - ?code=...                      (plantilla de correo por defecto, flujo PKCE)
 * - ?token_hash=...&type=email     (plantilla personalizada, ver README)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/inicio";
  // Solo rutas internas, para que nadie use este enlace para redirigir afuera.
  const destino = next.startsWith("/") && !next.startsWith("//") ? next : "/inicio";

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect(destino);
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect(destino);
  }

  redirect("/auth/error");
}
