/**
 * Utilidades compartidas por los lectores de archivos (cartola y RCV).
 * Sin dependencias de Node ni de Next, para poder probarlas solas.
 */

/** "Nº Documento" → "n documento" ; "Razón Social" → "razon social" */
export function normalizarEncabezado(texto: string): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[º°]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Separa una línea CSV respetando comillas dobles. */
function separarLinea(linea: string, sep: string): string[] {
  const campos: string[] = [];
  let actual = "";
  let enComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (enComillas) {
      if (c === '"' && linea[i + 1] === '"') {
        actual += '"';
        i++;
      } else if (c === '"') {
        enComillas = false;
      } else {
        actual += c;
      }
    } else if (c === '"') {
      enComillas = true;
    } else if (c === sep) {
      campos.push(actual.trim());
      actual = "";
    } else {
      actual += c;
    }
  }
  campos.push(actual.trim());
  return campos;
}

/** Texto CSV → filas de celdas. Detecta el separador (`;` o `,`) mirando las primeras líneas. */
export function leerCsv(contenido: string): string[][] {
  const lineas = contenido
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");
  const muestra = lineas.slice(0, 15).join("\n");
  const sep = (muestra.match(/;/g)?.length ?? 0) >= (muestra.match(/,/g)?.length ?? 0) ? ";" : ",";
  return lineas.map((l) => separarLinea(l, sep));
}

/**
 * Busca la fila de encabezados: la primera (de las 30 primeras) que tenga todas
 * las columnas requeridas. Los bancos suelen poner el nombre del cliente, el
 * número de cuenta, etc. antes de la tabla.
 */
export function buscarEncabezado(
  filas: string[][],
  alias: Record<string, string[]>,
  requeridas: string[][],
): { fila: number; columna: (campo: string) => number } | null {
  for (let i = 0; i < Math.min(filas.length, 30); i++) {
    const h = filas[i].map(normalizarEncabezado);
    const columna = (campo: string) => h.findIndex((x) => alias[campo].includes(x));
    if (requeridas.some((grupo) => grupo.every((campo) => columna(campo) >= 0))) {
      return { fila: i, columna };
    }
  }
  return null;
}

/** "15/03/2026" → "2026-03-15". null si no es una fecha válida. */
export function leerFecha(texto: string): string | null {
  const t = String(texto ?? "").trim();
  let a: number, m: number, d: number;
  let r = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(t);
  if (r) {
    [d, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])];
  } else if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) {
    [a, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  } else {
    return null;
  }
  const fecha = new Date(Date.UTC(a, m - 1, d));
  if (fecha.getUTCFullYear() !== a || fecha.getUTCMonth() !== m - 1 || fecha.getUTCDate() !== d) {
    return null;
  }
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * "$1.234.567" → 1234567 ; "-5.000" → -5000 ; "(5.000)" → -5000 ; "" → 0.
 * null si no es un monto entero en pesos (el CLP no tiene decimales).
 */
export function leerMonto(texto: string): number | null {
  let t = String(texto ?? "").trim().replace(/\$|\s/g, "");
  if (t === "" || t === "-") return 0;
  let negativo = false;
  if (/^\(.*\)$/.test(t)) {
    negativo = true;
    t = t.slice(1, -1);
  }
  if (t.startsWith("-")) {
    negativo = !negativo;
    t = t.slice(1);
  }
  t = t.replace(/,0+$/, "");
  if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(t)) return null;
  const n = Number(t.replace(/\./g, ""));
  if (!Number.isSafeInteger(n)) return null;
  return negativo ? -n : n;
}

/** "76.123.456-k" → "76123456-K". null si no tiene forma de RUT o el dígito verificador no calza. */
export function normalizarRut(texto: string): string | null {
  const t = String(texto ?? "").replace(/[.\s]/g, "").toUpperCase();
  const r = /^(\d{7,8})-?([0-9K])$/.exec(t);
  if (!r) return null;
  let suma = 0;
  let mult = 2;
  for (const d of r[1].split("").reverse()) {
    suma += Number(d) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const resto = 11 - (suma % 11);
  const dv = resto === 11 ? "0" : resto === 10 ? "K" : String(resto);
  return dv === r[2] ? `${r[1]}-${r[2]}` : null;
}
