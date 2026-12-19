/**
 * Lector de cartolas bancarias en CSV.
 *
 * Acepta lo que suelen exportar los bancos chilenos:
 * - separador `;` o `,` (se detecta solo)
 * - fechas `DD/MM/AAAA`, `DD-MM-AAAA` o `AAAA-MM-DD`
 * - montos con punto de miles (`1.234.567`), signo `-` o paréntesis, y `$`
 * - una columna `monto` con signo, o dos columnas `cargo` y `abono`
 *
 * Devuelve montos en CLP enteros: positivo = entra plata, negativo = sale.
 * No usa nada de Node ni de Next, para poder probarlo solo.
 */

export type FilaCartola = {
  fecha: string; // AAAA-MM-DD
  descripcion: string;
  nro_documento: string | null;
  monto: number; // CLP entero, nunca 0
};

export type ResultadoCartola =
  | { ok: true; filas: FilaCartola[] }
  | { ok: false; error: string };

export const MAX_FILAS = 5000;

const ALIAS: Record<string, string[]> = {
  fecha: ["fecha", "fecha movimiento", "fecha operacion", "fecha contable"],
  descripcion: ["descripcion", "glosa", "detalle", "descripcion movimiento", "concepto"],
  nro_documento: ["nro documento", "n documento", "numero documento", "documento", "n doc", "nro doc"],
  monto: ["monto", "importe"],
  cargo: ["cargo", "cargos", "cargo clp", "egreso", "debe", "giros"],
  abono: ["abono", "abonos", "abono clp", "ingreso", "haber", "depositos"],
};

/** "Nº Documento" → "n documento" */
function normalizarEncabezado(texto: string): string {
  return texto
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

/** "15/03/2026" → "2026-03-15". null si no es una fecha válida. */
export function leerFecha(texto: string): string | null {
  const t = texto.trim();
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
  let t = texto.trim().replace(/\$|\s/g, "");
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
  // Puntos de miles: 1.234.567 (o sin separador). Se acepta ",00" final sin decimales reales.
  t = t.replace(/,0+$/, "");
  if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(t)) return null;
  const n = Number(t.replace(/\./g, ""));
  if (!Number.isSafeInteger(n)) return null;
  return negativo ? -n : n;
}

export function leerCartola(contenido: string): ResultadoCartola {
  const lineas = contenido
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "");

  if (lineas.length < 2) {
    return { ok: false, error: "El archivo está vacío o solo trae encabezados." };
  }
  if (lineas.length - 1 > MAX_FILAS) {
    return {
      ok: false,
      error: `El archivo trae más de ${MAX_FILAS.toLocaleString("es-CL")} líneas. Divídelo en partes más chicas.`,
    };
  }

  const primera = lineas[0];
  const sep = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const encabezados = separarLinea(primera, sep).map(normalizarEncabezado);

  const columna = (campo: string) => encabezados.findIndex((h) => ALIAS[campo].includes(h));
  const iFecha = columna("fecha");
  const iDesc = columna("descripcion");
  const iDoc = columna("nro_documento");
  const iMonto = columna("monto");
  const iCargo = columna("cargo");
  const iAbono = columna("abono");

  if (iFecha < 0 || iDesc < 0) {
    return { ok: false, error: "No encontré las columnas Fecha y Descripción en la primera línea." };
  }
  if (iMonto < 0 && (iCargo < 0 || iAbono < 0)) {
    return {
      ok: false,
      error: "Necesito una columna Monto, o dos columnas Cargo y Abono.",
    };
  }

  const filas: FilaCartola[] = [];
  for (let n = 1; n < lineas.length; n++) {
    const campos = separarLinea(lineas[n], sep);
    const nLinea = n + 1;

    const fecha = leerFecha(campos[iFecha] ?? "");
    if (!fecha) {
      return { ok: false, error: `Línea ${nLinea}: la fecha "${campos[iFecha] ?? ""}" no es válida.` };
    }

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
    if (monto === 0) continue; // líneas informativas sin movimiento

    filas.push({
      fecha,
      descripcion: (campos[iDesc] ?? "").replace(/\s+/g, " ").trim(),
      nro_documento: iDoc >= 0 && campos[iDoc] ? campos[iDoc] : null,
      monto,
    });
  }

  if (filas.length === 0) {
    return { ok: false, error: "El archivo no trae movimientos con monto." };
  }
  return { ok: true, filas };
}
