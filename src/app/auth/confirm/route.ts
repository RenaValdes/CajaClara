import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Destino del enlace del correo de confirmación de Supabase.
 * En Supabase → Authentication → Email Templates, el enlace debe ser:
 * {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/inicio
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/inicio";
  // Solo rutas internas, para que nadie use este enlace para redirigir afuera.
  const destino = next.startsWith("/") && !next.startsWith("//") ? next : "/inicio";

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect(destino);
  }

  redirect("/auth/error");
}
