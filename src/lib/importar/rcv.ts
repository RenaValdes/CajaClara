/**
 * Lector del Registro de Compras y Ventas (RCV) que se descarga del SII en CSV.
 *
 * Columnas típicas (ventas): Nro; Tipo Doc; Tipo Venta; Rut cliente; Razon Social;
 * Folio; Fecha Docto; ...; Monto Exento; Monto Neto; Monto IVA; Monto total; ...
 * En compras cambia "Rut cliente" por "RUT Proveedor" y el IVA viene como
 * "Monto IVA Recuperable". Las columnas se buscan por nombre, no por posición.
 */

import { buscarEncabezado, leerCsv, leerFecha, leerMonto, normalizarRut } from "./comunes.ts";

export type Direccion = "venta" | "compra";

export type FilaRcv = {
  tipo_dte: number;
  folio: number;
  rut: string;
  razon_social: string;
  fecha_emision: string;
  monto_exento: number;
  monto_neto: number;
  /** IVA total del documento (recuperable + no recuperable). */
  monto_iva: number;
  /** Parte del IVA que no da derecho a crédito fiscal (solo compras). */
  monto_iva_no_recuperable: number;
  monto_total: number;
};

export type ResultadoRcv =
  | { ok: true; filas: FilaRcv[]; direccionDetectada: Direccion | null }
  | { ok: false; error: string };

export const MAX_DOCUMENTOS = 10000;

const ALIAS: Record<string, string[]> = {
  tipo: ["tipo doc", "tipo documento", "tipo dte", "tipo"],
  rut_cliente: ["rut cliente", "rut receptor"],
  rut_proveedor: ["rut proveedor", "rut emisor"],
  rut: ["rut", "rut contraparte"],
  razon: ["razon social", "nombre", "razon social cliente", "razon social proveedor"],
  folio: ["folio", "n folio", "nro folio"],
  fecha: ["fecha docto", "fecha documento", "fecha emision", "fecha"],
  exento: ["monto exento"],
  neto: ["monto neto"],
  iva: ["monto iva", "monto iva recuperable", "iva"],
  iva_no_rec: ["monto iva no recuperable"],
  total: ["monto total", "total"],
};

export function leerRcv(contenido: string): ResultadoRcv {
  return leerRcvFilas(leerCsv(contenido));
}

export function leerRcvFilas(tabla: string[][]): ResultadoRcv {
  const enc = buscarEncabezado(tabla, ALIAS, [
    ["tipo", "folio", "fecha", "total", "rut_cliente"],
    ["tipo", "folio", "fecha", "total", "rut_proveedor"],
    ["tipo", "folio", "fecha", "total", "rut"],
  ]);
  if (!enc) {
    return {
      ok: false,
      error: "No reconozco el archivo como RCV del SII: faltan columnas como Tipo Doc, Folio, Fecha Docto, RUT o Monto Total.",
    };
  }

  const iCliente = enc.columna("rut_cliente");
  const iProveedor = enc.columna("rut_proveedor");
  const iRut = iCliente >= 0 ? iCliente : iProveedor >= 0 ? iProveedor : enc.columna("rut");
  const direccionDetectada: Direccion | null =
    iCliente >= 0 ? "venta" : iProveedor >= 0 ? "compra" : null;

  const col = {
    tipo: enc.columna("tipo"),
    razon: enc.columna("razon"),
    folio: enc.columna("folio"),
    fecha: enc.columna("fecha"),
    exento: enc.columna("exento"),
    neto: enc.columna("neto"),
    iva: enc.columna("iva"),
    ivaNoRec: enc.columna("iva_no_rec"),
    total: enc.columna("total"),
  };

  const datos = tabla.slice(enc.fila + 1);
  if (datos.length > MAX_DOCUMENTOS) {
    return { ok: false, error: `El archivo trae más de ${MAX_DOCUMENTOS.toLocaleString("es-CL")} documentos.` };
  }

  const filas: FilaRcv[] = [];
  for (let n = 0; n < datos.length; n++) {
    const c = datos[n];
    const nLinea = enc.fila + n + 2;
    const celda = (i: number) => (i >= 0 ? String(c[i] ?? "").trim() : "");
    if (c.every((x) => String(x ?? "").trim() === "")) continue;

    const tipo = Number(celda(col.tipo));
    const folio = Number(celda(col.folio));
    // Filas de resumen (boletas, totales) no traen RUT ni folio: se ignoran.
    if (!Number.isInteger(tipo) || tipo <= 0 || !Number.isInteger(folio) || folio <= 0) continue;

    const rut = normalizarRut(celda(iRut));
    if (!rut) return { ok: false, error: `Línea ${nLinea}: el RUT "${celda(iRut)}" no es válido.` };

    const fecha = leerFecha(celda(col.fecha));
    if (!fecha) return { ok: false, error: `Línea ${nLinea}: la fecha "${celda(col.fecha)}" no es válida.` };

    const montos = [col.exento, col.neto, col.iva, col.ivaNoRec, col.total].map((i) => leerMonto(celda(i)));
    if (montos.some((m) => m === null)) {
      return { ok: false, error: `Línea ${nLinea}: hay un monto que no es un número entero en pesos.` };
    }
    const [exento, neto, iva, ivaNoRec, total] = montos.map((m) => Math.abs(m as number));

    filas.push({
      tipo_dte: tipo,
      folio,
      rut,
      razon_social: celda(col.razon).replace(/\s+/g, " "),
      fecha_emision: fecha,
      monto_exento: exento,
      monto_neto: neto,
      monto_iva: iva + ivaNoRec,
      monto_iva_no_recuperable: ivaNoRec,
      monto_total: total,
    });
  }

  if (filas.length === 0) return { ok: false, error: "El archivo no trae documentos." };
  return { ok: true, filas, direccionDetectada };
}
