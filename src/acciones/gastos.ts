"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type EstadoGasto = { error?: string };

const CATEGORIAS = ["sueldos", "arriendo", "impuestos", "servicios", "creditos", "otro"];
const FRECUENCIAS = ["semanal", "quincenal", "mensual", "anual", "unica"];

/** Crea o edita un gasto fijo (si viene `id`, edita). */
export async function guardarGasto(_prev: EstadoGasto, formData: FormData): Promise<EstadoGasto> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const id = String(formData.get("id") ?? "");
  const descripcion = String(formData.get("descripcion") ?? "").trim();
  const categoria = String(formData.get("categoria") ?? "otro");
  const frecuencia = String(formData.get("frecuencia") ?? "mensual");
  const monto = Number(String(formData.get("monto") ?? "").replace(/[.$\s]/g, ""));
  const diaTexto = String(formData.get("dia_pago") ?? "").trim();
  const dia = diaTexto === "" ? null : Number(diaTexto);
  const fechaInicio = String(formData.get("fecha_inicio") ?? "");
  const fechaFin = String(formData.get("fecha_fin") ?? "") || null;

  if (!descripcion) return { error: "Escribe una descripción." };
  if (!Number.isSafeInteger(monto) || monto <= 0) return { error: "El monto debe ser un número entero de pesos mayor que cero." };
  if (!CATEGORIAS.includes(categoria) || !FRECUENCIAS.includes(frecuencia)) return { error: "Revisa la categoría y la frecuencia." };
  if (dia !== null && (!Number.isInteger(dia) || dia < 1 || dia > 31)) return { error: "El día de pago va de 1 a 31." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaInicio)) return { error: "Indica desde cuándo corre el gasto." };
  if (fechaFin && fechaFin < fechaInicio) return { error: "La fecha de término no puede ser anterior al inicio." };

  const fila = {
    empresa_id: empresaId,
    descripcion,
    categoria,
    frecuencia,
    monto,
    dia_pago: dia,
    fecha_inicio: fechaInicio,
    fecha_fin: fechaFin,
  };
  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("gastos_recurrentes").update(fila).eq("empresa_id", empresaId).eq("id", id)
    : await supabase.from("gastos_recurrentes").insert(fila);
  if (error) return { error: "No pudimos guardar el gasto." };

  revalidatePath(`/empresas/${empresaId}`, "layout");
  redirect(`/empresas/${empresaId}/gastos`);
}

export async function cambiarActivo(formData: FormData) {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const id = String(formData.get("id") ?? "");
  const activo = formData.get("activo") === "true";
  const supabase = await createClient();
  await supabase.from("gastos_recurrentes").update({ activo }).eq("empresa_id", empresaId).eq("id", id);
  revalidatePath(`/empresas/${empresaId}`, "layout");
}

export async function eliminarGasto(formData: FormData) {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  await supabase.from("gastos_recurrentes").delete().eq("empresa_id", empresaId).eq("id", id);
  revalidatePath(`/empresas/${empresaId}`, "layout");
}
