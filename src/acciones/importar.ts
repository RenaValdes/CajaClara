"use server";

import { createHash } from "node:crypto";

import { revalidatePath } from "next/cache";

import { leerCartola, leerCartolaFilas } from "@/lib/importar/cartola";
import { esExcel, leerExcel } from "@/lib/importar/excel";
import { leerRcv, leerRcvFilas } from "@/lib/importar/rcv";
import { createClient } from "@/lib/supabase/server";

export type EstadoImportacion = {
  error?: string;
  aviso?: string;
  resultado?: {
    leidas: number;
    nuevas: number;
    repetido: boolean;
    contrapartesNuevas?: number;
    /** Documentos ya cargados a los que se les corrigió el IVA no recuperable. */
    actualizados?: number;
  };
};

const MAX_BYTES = 1_000_000; // 1 MB: varios meses de cartola o de RCV pesan mucho menos

/** Lee el archivo como UTF-8; si trae caracteres inválidos, prueba Latin-1 (Excel en Windows). */
function decodificar(bytes: Uint8Array): string {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  return utf8.includes("\uFFFD") ? new TextDecoder("latin1").decode(bytes) : utf8;
}

async function leerArchivo(formData: FormData) {
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige un archivo." } as const;
  if (archivo.size > MAX_BYTES) return { error: "El archivo pesa más de 1 MB. Divídelo en meses más cortos." } as const;
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  return {
    nombre: archivo.name.slice(0, 200),
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  } as const;
}

function mensajeError(code: string | undefined) {
  return code === "42501" ? "No tienes acceso a esta empresa." : "No pudimos guardar el archivo. Intenta de nuevo.";
}

export async function importarCartola(
  _prev: EstadoImportacion,
  formData: FormData,
): Promise<EstadoImportacion> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const banco = String(formData.get("banco") ?? "").trim();
  const numero = String(formData.get("numero") ?? "").trim();
  if (!banco || !numero) return { error: "Indica el banco y el número de cuenta." };

  const archivo = await leerArchivo(formData);
  if ("error" in archivo) return { error: archivo.error };

  let lectura;
  if (esExcel(archivo.nombre, archivo.bytes)) {
    try {
      lectura = leerCartolaFilas(await leerExcel(archivo.bytes));
    } catch {
      return { error: "No pudimos abrir el Excel. Guárdalo como .xlsx o expórtalo a CSV." };
    }
  } else {
    lectura = leerCartola(decodificar(archivo.bytes));
  }
  if (!lectura.ok) return { error: lectura.error };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("importar_cartola", {
    p_empresa_id: empresaId,
    p_banco: banco,
    p_numero: numero,
    p_nombre_archivo: archivo.nombre,
    p_sha256: archivo.sha256,
    p_filas: lectura.filas,
    p_saldo_final: lectura.saldoFinal,
  });
  if (error) return { error: mensajeError(error.code) };

  revalidatePath(`/empresas/${empresaId}`, "layout");
  return {
    resultado: { leidas: data.filas_leidas, nuevas: data.filas_nuevas, repetido: data.archivo_repetido },
    aviso: lectura.saldoFinal ? undefined : "El archivo no trae columna Saldo: ingresa el saldo de la cuenta en Flujo 90 días.",
  };
}

export async function importarRcv(
  _prev: EstadoImportacion,
  formData: FormData,
): Promise<EstadoImportacion> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const direccion = String(formData.get("direccion") ?? "");
  if (direccion !== "venta" && direccion !== "compra") return { error: "Elige si es el registro de ventas o de compras." };

  const archivo = await leerArchivo(formData);
  if ("error" in archivo) return { error: archivo.error };

  let lectura;
  if (esExcel(archivo.nombre, archivo.bytes)) {
    try {
      lectura = leerRcvFilas(await leerExcel(archivo.bytes));
    } catch {
      return { error: "No pudimos abrir el Excel. Descarga el RCV en CSV desde el SII." };
    }
  } else {
    lectura = leerRcv(decodificar(archivo.bytes));
  }
  if (!lectura.ok) return { error: lectura.error };

  if (lectura.direccionDetectada && lectura.direccionDetectada !== direccion) {
    return {
      error:
        lectura.direccionDetectada === "venta"
          ? "Este archivo parece ser el registro de VENTAS (trae la columna Rut cliente). Cambia la opción y vuelve a subirlo."
          : "Este archivo parece ser el registro de COMPRAS (trae la columna RUT Proveedor). Cambia la opción y vuelve a subirlo.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("importar_rcv", {
    p_empresa_id: empresaId,
    p_direccion: direccion,
    p_nombre_archivo: archivo.nombre,
    p_sha256: archivo.sha256,
    p_filas: lectura.filas,
  });
  if (error) return { error: mensajeError(error.code) };

  revalidatePath(`/empresas/${empresaId}`, "layout");
  return {
    resultado: {
      leidas: data.filas_leidas,
      nuevas: data.filas_nuevas,
      repetido: data.archivo_repetido,
      contrapartesNuevas: data.contrapartes_nuevas,
      actualizados: data.documentos_actualizados ?? 0,
    },
  };
}
