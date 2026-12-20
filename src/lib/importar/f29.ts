/**
 * Lector de la plantilla CSV del F29 de CajaClara (no es un archivo del SII).
 *
 * Una fila por mes. Encabezado:
 *   periodo;502;510;538;520;528;504;537;89;77;563;142
 * El período va como AAAA-MM o MM/AAAA. Los montos, en pesos enteros
 * (con o sin puntos de miles). Las columnas se buscan por código, no por posición.
 */

import { CAMPOS_F29, leerPeriodo, type DeclaracionF29 } from "../cuadre-f29.ts";
import { leerCsv, leerMonto, normalizarEncabezado } from "./comunes.ts";

export type ResultadoF29 = { ok: true; filas: DeclaracionF29[] } | { ok: false; error: string };

export const MAX_MESES = 120;

export const ENCABEZADO_PLANTILLA = ["periodo", ...CAMPOS_F29.map((c) => c.codigo)].join(";");

/** "11/2026", "2026-11" o "2026-11-01" → "2026-11-01". */
function periodoDesdeTexto(texto: string): string | null {
  const t = texto.trim();
  const mmaaaa = /^(\d{1,2})[/-](\d{4})$/.exec(t);
  if (mmaaaa) return leerPeriodo(`${mmaaaa[2]}-${mmaaaa[1].padStart(2, "0")}`);
  return leerPeriodo(t);
}

/** Índice de la columna de un código: acepta "502", "c502", "codigo 502" o "cod. 502". */
function columnaDeCodigo(encabezados: string[], codigo: string): number {
  return encabezados.findIndex((h) => {
    const n = normalizarEncabezado(h).replace(/^(codigo|cod|c)\s*/, "");
    return n === codigo || n === codigo.padStart(3, "0");
  });
}

export function leerF29(contenido: string): ResultadoF29 {
  const tabla = leerCsv(contenido);
  const iEnc = tabla.findIndex((f) => f.some((c) => ["periodo", "mes"].includes(normalizarEncabezado(c))));
  if (iEnc < 0) {
    return { ok: false, error: `No reconozco la plantilla del F29: la primera fila debe ser "${ENCABEZADO_PLANTILLA}".` };
  }
  const enc = tabla[iEnc];
  const iPeriodo = enc.findIndex((c) => ["periodo", "mes"].includes(normalizarEncabezado(c)));
  const columnas = CAMPOS_F29.map((c) => ({ ...c, i: columnaDeCodigo(enc, c.codigo) }));
  const faltan = columnas.filter((c) => c.i < 0 && !("opcional" in c));
  if (faltan.length > 0) {
    return { ok: false, error: `Faltan las columnas ${faltan.map((c) => c.codigo).join(", ")} en la plantilla.` };
  }

  const datos = tabla.slice(iEnc + 1).filter((f) => f.some((c) => String(c ?? "").trim() !== ""));
  if (datos.length === 0) return { ok: false, error: "La plantilla no trae meses." };
  if (datos.length > MAX_MESES) return { ok: false, error: `La plantilla trae más de ${MAX_MESES} meses.` };

  const vistos = new Set<string>();
  const filas: DeclaracionF29[] = [];
  for (let n = 0; n < datos.length; n++) {
    const fila = datos[n];
    const linea = iEnc + n + 2;
    const periodo = periodoDesdeTexto(String(fila[iPeriodo] ?? ""));
    if (!periodo) return { ok: false, error: `Línea ${linea}: el período "${fila[iPeriodo] ?? ""}" no es válido. Usa AAAA-MM, por ejemplo 2026-11.` };
    if (vistos.has(periodo)) return { ok: false, error: `Línea ${linea}: el mes ${periodo.slice(0, 7)} está repetido.` };
    vistos.add(periodo);

    const d: Record<string, number | null> = {};
    for (const c of columnas) {
      const texto = c.i >= 0 ? String(fila[c.i] ?? "").trim() : "";
      if (texto === "") {
        d[c.campo] = "opcional" in c ? null : 0;
        continue;
      }
      const m = leerMonto(texto);
      if (m === null || m < 0) {
        return { ok: false, error: `Línea ${linea}: el código ${c.codigo} ("${texto}") debe ser un monto entero en pesos, sin signo.` };
      }
      d[c.campo] = m;
    }
    if ((d.c089 ?? 0) > 0 && (d.c077 ?? 0) > 0) {
      return { ok: false, error: `Línea ${linea}: un F29 tiene IVA a pagar (89) o remanente (77), no los dos.` };
    }
    filas.push({ periodo, ...d } as DeclaracionF29);
  }
  return { ok: true, filas };
}
