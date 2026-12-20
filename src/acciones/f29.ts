"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { CAMPOS_F29, leerPeriodo } from "@/lib/cuadre-f29";
import { leerF29 } from "@/lib/importar/f29";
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

export type EstadoImportarF29 = { error?: string; meses?: string[] };

const MAX_BYTES = 200_000;

/** Importa la plantilla CSV del F29: cada mes del archivo reemplaza al que ya estaba. */
export async function importarF29(_prev: EstadoImportarF29, formData: FormData): Promise<EstadoImportarF29> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige un archivo." };
  if (archivo.size > MAX_BYTES) return { error: "El archivo es demasiado grande para una plantilla del F29." };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  const texto = utf8.includes("\uFFFD") ? new TextDecoder("latin1").decode(bytes) : utf8;

  const lectura = leerF29(texto);
  if (!lectura.ok) return { error: lectura.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("declaraciones_f29")
    .upsert(
      lectura.filas.map((f) => ({ ...f, empresa_id: empresaId, origen: "archivo" })),
      { onConflict: "empresa_id,periodo" },
    );
  if (error) return { error: "No pudimos guardar el F29. Revisa que los montos del archivo sean correctos." };

  revalidatePath(`/empresas/${empresaId}`, "layout");
  return { meses: lectura.filas.map((f) => f.periodo) };
}
