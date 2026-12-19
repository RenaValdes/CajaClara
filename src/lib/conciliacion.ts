/**
 * Sugerencias de conciliación: qué movimiento de la cartola paga qué factura.
 *
 * Reglas (simples y explicables, el usuario confirma cada una):
 * - Ventas se cruzan con abonos (entra plata); compras con cargos (sale plata).
 * - El monto del movimiento debe ser EXACTO al saldo pendiente de la factura.
 * - El pago no puede ser anterior a la emisión (con 3 días de holgura).
 * - Suma puntos si la glosa o el Nº de documento traen el folio, el RUT o el
 *   nombre de la contraparte, y si la fecha está cerca del vencimiento.
 * - Cada factura y cada movimiento se usan una sola vez (primero los mejores).
 */

export type DocumentoParaConciliar = {
  id: string;
  direccion: "venta" | "compra";
  folio: number;
  rut: string;
  razon_social: string;
  fecha_emision: string;
  vencimiento: string;
  disponible: number; // saldo pendiente menos lo ya sugerido
};

export type MovimientoParaConciliar = {
  id: string;
  fecha: string;
  descripcion: string;
  nro_documento: string | null;
  monto: number; // con signo
  disponible: number; // |monto| menos lo ya conciliado o sugerido
};

export type Sugerencia = {
  documento_id: string;
  movimiento_id: string;
  monto: number;
  puntaje: number;
  motivos: string[];
};

export const PUNTAJE_MINIMO = 40;

const PALABRAS_VACIAS = new Set(["spa", "ltda", "limitada", "sa", "eirl", "cia", "comercial", "sociedad", "y", "de", "del", "la", "el", "los", "las"]);

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function palabraClave(razonSocial: string): string | null {
  return normalizar(razonSocial).split(" ").find((p) => p.length >= 4 && !PALABRAS_VACIAS.has(p)) ?? null;
}

function diasEntre(a: string, b: string): number {
  return Math.round(Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

export function puntuar(
  d: DocumentoParaConciliar,
  m: MovimientoParaConciliar,
): { puntaje: number; motivos: string[] } | null {
  const esAbono = m.monto > 0;
  if ((d.direccion === "venta") !== esAbono) return null;
  if (d.disponible <= 0 || m.disponible <= 0) return null;
  if (Math.abs(m.monto) !== d.disponible || m.disponible < d.disponible) return null;
  if (m.fecha < shift(d.fecha_emision, -3)) return null;

  let puntaje = 50;
  const motivos = ["Mismo monto"];
  const glosa = ` ${normalizar(m.descripcion)} `;
  const doc = normalizar(m.nro_documento ?? "");
  const folio = String(d.folio);

  if (doc === folio || glosa.includes(` ${folio} `)) {
    puntaje += 30;
    motivos.push(`Folio ${folio} en la cartola`);
  }
  const rutSinDv = d.rut.split("-")[0];
  if (glosa.replace(/ /g, "").includes(rutSinDv)) {
    puntaje += 20;
    motivos.push("RUT en la glosa");
  }
  const clave = palabraClave(d.razon_social);
  if (clave && glosa.includes(` ${clave} `)) {
    puntaje += 15;
    motivos.push(`"${clave.toUpperCase()}" en la glosa`);
  }
  const distancia = diasEntre(m.fecha, d.vencimiento);
  if (distancia <= 7) {
    puntaje += 5;
    motivos.push("Cerca del vencimiento");
  } else {
    puntaje -= Math.min(20, Math.floor(distancia / 5));
  }
  return { puntaje, motivos };
}

function shift(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function sugerirConciliaciones(
  documentos: DocumentoParaConciliar[],
  movimientos: MovimientoParaConciliar[],
): Sugerencia[] {
  const candidatos: Sugerencia[] = [];
  for (const d of documentos) {
    for (const m of movimientos) {
      const r = puntuar(d, m);
      if (r && r.puntaje >= PUNTAJE_MINIMO) {
        candidatos.push({ documento_id: d.id, movimiento_id: m.id, monto: d.disponible, ...r });
      }
    }
  }
  candidatos.sort((a, b) => b.puntaje - a.puntaje);

  const docsUsados = new Set<string>();
  const movsUsados = new Set<string>();
  const elegidas: Sugerencia[] = [];
  for (const c of candidatos) {
    if (docsUsados.has(c.documento_id) || movsUsados.has(c.movimiento_id)) continue;
    docsUsados.add(c.documento_id);
    movsUsados.add(c.movimiento_id);
    elegidas.push(c);
  }
  return elegidas;
}
