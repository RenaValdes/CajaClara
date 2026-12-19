"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type EstadoLogin = { error?: string; aviso?: string };

function leerFormulario(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  };
}

export async function entrar(_prev: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const { email, password } = leerFormulario(formData);
  if (!email || !password) return { error: "Ingresa tu correo y tu contraseña." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Correo o contraseña incorrectos." };

  redirect("/inicio");
}

export async function crearCuenta(_prev: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const { email, password } = leerFormulario(formData);
  if (!email || password.length < 8) {
    return { error: "Usa un correo válido y una contraseña de al menos 8 caracteres." };
  }

  const origen = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origen}/auth/confirm?next=/inicio` },
  });
  if (error) return { error: "No pudimos crear la cuenta. Intenta de nuevo." };

  // Si el proyecto no exige confirmar el correo, ya hay sesión.
  if (data.session) redirect("/inicio");

  return { aviso: "Te enviamos un correo para confirmar tu cuenta." };
}

export async function salir() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
