"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { CAMPOS_F29, leerPeriodo } from "@/lib/cuadre-f29";
import { createClient } from "@/lib/supabase/server";

export type EstadoF29 = { error?: string; campo?: string };

/** "1.234.567", "$ 1234567" o "" → número entero (null si está vacío). */
function leerMontoCampo(texto: string): number | null | "invalido" {
  const limpio = texto.replace(/[.$\s]/g, "");
  if (limpio === "") return null;
  if (!/^\d+$/.test(limpio)) return "invalido";
  const n = Number(limpio);
  return Number.isSafeInteger(n) ? n : "invalido";
}

/** Guarda el F29 de un mes (si ya existía, lo reemplaza). */
export async function guardarF29(_prev: EstadoF29, formData: FormData): Promise<EstadoF29> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const periodo = leerPeriodo(String(formData.get("periodo") ?? ""));
  if (!periodo) return { error: "Elige el mes del F29.", campo: "periodo" };

  const fila: Record<string, string | number | null> = { empresa_id: empresaId, periodo, origen: "manual" };
  for (const c of CAMPOS_F29) {
    const valor = leerMontoCampo(String(formData.get(c.campo) ?? ""));
    if (valor === "invalido") {
      return { error: `El código ${c.codigo} debe ser un número entero de pesos, sin signo.`, campo: c.campo };
    }
    fila[c.campo] = valor ?? ("opcional" in c ? null : 0);
  }
  if (Number(fila.c089) > 0 && Number(fila.c077) > 0) {
    return {
      error: "Un F29 tiene IVA a pagar (89) o remanente (77), no los dos. Revisa esos códigos.",
      campo: "c089",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("declaraciones_f29").upsert(fila, { onConflict: "empresa_id,periodo" });
  if (error) return { error: "No pudimos guardar el F29." };

  revalidatePath(`/empresas/${empresaId}`, "layout");
  redirect(`/empresas/${empresaId}/f29/${periodo.slice(0, 7)}`);
}

export async function eliminarF29(formData: FormData) {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const periodo = leerPeriodo(String(formData.get("periodo") ?? ""));
  if (!periodo) return;
  const supabase = await createClient();
  await supabase.from("declaraciones_f29").delete().eq("empresa_id", empresaId).eq("periodo", periodo);
  revalidatePath(`/empresas/${empresaId}`, "layout");
  redirect(`/empresas/${empresaId}/f29`);
}
