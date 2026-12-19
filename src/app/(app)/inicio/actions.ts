"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export type EstadoEmpresa = { error?: string };

/** Crea una empresa y deja al usuario como dueño (función crear_empresa en la base). */
export async function crearEmpresa(
  _prev: EstadoEmpresa,
  formData: FormData,
): Promise<EstadoEmpresa> {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const rut = String(formData.get("rut") ?? "").trim();
  if (!nombre || !rut) return { error: "Ingresa nombre y RUT." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("crear_empresa", { p_nombre: nombre, p_rut: rut });
  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe una empresa con ese RUT." : "Revisa el RUT (ej: 76123456-K).",
    };
  }

  revalidatePath("/inicio");
  return {};
}
