"use server";

import { createHash } from "node:crypto";

import { revalidatePath } from "next/cache";

import { leerCartola } from "@/lib/importar/cartola";
import { createClient } from "@/lib/supabase/server";

export type EstadoImportacion = {
  error?: string;
  resultado?: { leidas: number; nuevas: number; repetido: boolean };
};

const MAX_BYTES = 1_000_000; // 1 MB: una cartola de varios meses pesa mucho menos

/** Lee el archivo como UTF-8; si trae caracteres inválidos, prueba Latin-1 (Excel en Windows). */
function decodificar(bytes: Uint8Array): string {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("\uFFFD") ? new TextDecoder("latin1").decode(bytes) : utf8;
}

export async function importarCartola(
  _prev: EstadoImportacion,
  formData: FormData,
): Promise<EstadoImportacion> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const banco = String(formData.get("banco") ?? "").trim();
  const numero = String(formData.get("numero") ?? "").trim();
  const archivo = formData.get("archivo");

  if (!banco || !numero) return { error: "Indica el banco y el número de cuenta." };
  if (!(archivo instanceof File) || archivo.size === 0) {
    return { error: "Elige un archivo CSV." };
  }
  if (archivo.size > MAX_BYTES) {
    return { error: "El archivo pesa más de 1 MB. Divídelo en meses más cortos." };
  }

  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const lectura = leerCartola(decodificar(bytes));
  if (!lectura.ok) return { error: lectura.error };

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("importar_cartola", {
    p_empresa_id: empresaId,
    p_banco: banco,
    p_numero: numero,
    p_nombre_archivo: archivo.name.slice(0, 200),
    p_sha256: sha256,
    p_filas: lectura.filas,
  });

  if (error) {
    return {
      error:
        error.code === "42501"
          ? "No tienes acceso a esta empresa."
          : "No pudimos guardar la cartola. Intenta de nuevo.",
    };
  }

  revalidatePath(`/empresas/${empresaId}`);
  return {
    resultado: {
      leidas: data.filas_leidas,
      nuevas: data.filas_nuevas,
      repetido: data.archivo_repetido,
    },
  };
}
