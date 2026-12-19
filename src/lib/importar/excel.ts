import "server-only";

import { readSheet } from "read-excel-file/node";

/**
 * Primera hoja de un Excel (.xlsx) → filas de texto, con el mismo formato que
 * un CSV: fechas como DD/MM/AAAA y números sin separador de miles.
 */
export async function leerExcel(bytes: Uint8Array): Promise<string[][]> {
  const filas = await readSheet(Buffer.from(bytes));
  return filas.map((fila) =>
    fila.map((celda) => {
      if (celda === null || celda === undefined) return "";
      if (celda instanceof Date) {
        const d = String(celda.getUTCDate()).padStart(2, "0");
        const m = String(celda.getUTCMonth() + 1).padStart(2, "0");
        return `${d}/${m}/${celda.getUTCFullYear()}`;
      }
      if (typeof celda === "number") return Number.isInteger(celda) ? String(celda) : String(celda);
      return String(celda);
    }),
  );
}

/** Los .xlsx son un ZIP: empiezan con "PK". */
export function esExcel(nombre: string, bytes: Uint8Array): boolean {
  return /\.xlsx$/i.test(nombre) || (bytes[0] === 0x50 && bytes[1] === 0x4b);
}
