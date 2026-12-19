/**
 * Variables públicas de Supabase. Ambas son seguras en el navegador:
 * la protección real de los datos la da Row Level Security en la base.
 *
 * La clave secreta (service_role / sb_secret_...) NUNCA va aquí ni lleva
 * el prefijo NEXT_PUBLIC_.
 */
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. " +
        "Copia .env.example a .env.local y completa los valores (ver README).",
    );
  }

  return { url, key };
}
