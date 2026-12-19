/**
 * Lector de cartolas bancarias (CSV o Excel ya convertido a filas).
 *
 * Acepta lo que suelen exportar los bancos chilenos:
 * - filas de título antes de la tabla (se busca la fila de encabezados)
 * - fechas `DD/MM/AAAA`, `DD-MM-AAAA` o `AAAA-MM-DD`
 * - montos con punto de miles (`1.234.567`), signo `-` o paréntesis, y `$`
 * - una columna `monto` con signo, o dos columnas `cargo` y `abono`
 * - una columna `saldo` opcional: se usa el último saldo como saldo de la cuenta
 *
 * Devuelve montos en CLP enteros: positivo = entra plata, negativo = sale.
 */

import { buscarEncabezado, leerCsv, leerFecha, leerMonto } from "./comunes.ts";

export type FilaCartola = {
  fecha: string; // AAAA-MM-DD
  descripcion: string;
  nro_documento: string | null;
  monto: number; // CLP entero, nunca 0
};

export type ResultadoCartola =
  | { ok: true; filas: FilaCartola[]; saldoFinal: { fecha: string; saldo: number } | null }
  | { ok: false; error: string };

export const MAX_FILAS = 5000;

const ALIAS: Record<string, string[]> = {
  fecha: ["fecha", "fecha movimiento", "fecha operacion", "fecha contable", "fecha transaccion"],
  descripcion: ["descripcion", "glosa", "detalle", "descripcion movimiento", "concepto", "movimiento"],
  nro_documento: ["nro documento", "n documento", "numero documento", "documento", "n doc", "nro doc", "n operacion"],
  monto: ["monto", "importe"],
  cargo: ["cargo", "cargos", "cargo clp", "egreso", "debe", "giros", "cargos clp"],
  abono: ["abono", "abonos", "abono clp", "ingreso", "haber", "depositos", "abonos clp"],
  saldo: ["saldo", "saldo disponible", "saldo contable", "saldo clp"],
};

export function leerCartola(contenido: string): ResultadoCartola {
  return leerCartolaFilas(leerCsv(contenido));
}

export function leerCartolaFilas(tabla: string[][]): ResultadoCartola {
  const enc = buscarEncabezado(tabla, ALIAS, [
    ["fecha", "descripcion", "monto"],
    ["fecha", "descripcion", "cargo", "abono"],
  ]);
  if (!enc) {
    return {
      ok: false,
      error: "No encontré las columnas Fecha, Descripción y Cargo/Abono (o Monto).",
    };
  }

  const datos = tabla.slice(enc.fila + 1);
  if (datos.length === 0) return { ok: false, error: "El archivo solo trae encabezados." };
  if (datos.length > MAX_FILAS) {
    return {
      ok: false,
      error: `El archivo trae más de ${MAX_FILAS.toLocaleString("es-CL")} líneas. Divídelo en partes más chicas.`,
    };
  }

  const iFecha = enc.columna("fecha");
  const iDesc = enc.columna("descripcion");
  const iDoc = enc.columna("nro_documento");
  const iMonto = enc.columna("monto");
  const iCargo = enc.columna("cargo");
  const iAbono = enc.columna("abono");
  const iSaldo = enc.columna("saldo");

  const filas: FilaCartola[] = [];
  const saldos: { fecha: string; saldo: number; orden: number }[] = [];
  const fechas: string[] = [];

  for (let n = 0; n < datos.length; n++) {
    const campos = datos[n];
    const nLinea = enc.fila + n + 2;
    if (campos.every((c) => String(c ?? "").trim() === "")) continue;

    const textoFecha = String(campos[iFecha] ?? "").trim();
    const fecha = leerFecha(textoFecha);
    if (!fecha) {
      // Fila de totales o pie de página al final de la tabla: se ignora.
      if (!/\d/.test(textoFecha) || /total/i.test(campos.join(" "))) continue;
      return { ok: false, error: `Línea ${nLinea}: la fecha "${textoFecha}" no es válida.` };
    }

    fechas.push(fecha);

    let monto: number | null;
    if (iMonto >= 0) {
      monto = leerMonto(campos[iMonto] ?? "");
    } else {
      const cargo = leerMonto(campos[iCargo] ?? "");
      const abono = leerMonto(campos[iAbono] ?? "");
      monto = cargo === null || abono === null ? null : abono - Math.abs(cargo);
    }
    if (monto === null) {
      return { ok: false, error: `Línea ${nLinea}: el monto no es un número entero en pesos.` };
    }

    if (iSaldo >= 0 && String(campos[iSaldo] ?? "").trim() !== "") {
      const saldo = leerMonto(campos[iSaldo]);
      if (saldo !== null) saldos.push({ fecha, saldo, orden: n });
    }

    if (monto === 0) continue; // líneas informativas (saldo inicial, etc.)

    filas.push({
      fecha,
      descripcion: String(campos[iDesc] ?? "").replace(/\s+/g, " ").trim(),
      nro_documento: iDoc >= 0 && String(campos[iDoc] ?? "").trim() ? String(campos[iDoc]).trim() : null,
      monto,
    });
  }

  if (filas.length === 0) {
    return { ok: false, error: "El archivo no trae movimientos con monto." };
  }

  return { ok: true, filas, saldoFinal: saldoFinal(saldos, fechas) };
}

/**
 * El saldo de la fecha más reciente. Si hay varias líneas ese día, la última
 * según el orden del archivo (o la primera si el banco ordena de nuevo a antiguo).
 */
function saldoFinal(
  saldos: { fecha: string; saldo: number; orden: number }[],
  fechas: string[],
): { fecha: string; saldo: number } | null {
  if (saldos.length === 0) return null;
  const descendente = fechas[0] > fechas[fechas.length - 1];
  const max = saldos.reduce((m, s) => (s.fecha > m ? s.fecha : m), saldos[0].fecha);
  const delDia = saldos.filter((s) => s.fecha === max);
  const elegido = descendente ? delDia[0] : delDia[delDia.length - 1];
  return { fecha: elegido.fecha, saldo: elegido.saldo };
}
