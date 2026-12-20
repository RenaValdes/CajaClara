/**
 * Proyección del flujo de caja a 90 días (13 semanas).
 *
 *   saldo de hoy + cobros esperados − pagos a proveedores − gastos fijos
 *
 * Es una ESTIMACIÓN: cada regla de abajo es un supuesto y la pantalla los
 * muestra todos (ver `SUPUESTOS`). Montos en CLP enteros.
 * Sin dependencias de Next ni de Supabase, para poder probarlo solo.
 */

export const SEMANAS = 13;
export const DIAS_RIESGO = 60; // facturas por cobrar con más atraso no se cuentan

export type DocumentoPendiente = {
  direccion: "venta" | "compra";
  saldo: number; // CLP, > 0
  vencimiento: string; // AAAA-MM-DD
  dias_vencido: number;
};

export type Frecuencia = "semanal" | "quincenal" | "mensual" | "anual" | "unica";

export type GastoFijo = {
  descripcion: string;
  categoria: string;
  monto: number; // CLP, > 0
  frecuencia: Frecuencia;
  dia_pago: number | null;
  fecha_inicio: string;
  fecha_fin: string | null;
  activo: boolean;
};

export type Semana = {
  numero: number; // 1..13
  inicio: string;
  fin: string;
  saldoInicial: number;
  cobros: number;
  pagos: number;
  gastos: number;
  saldoFinal: number;
};

export type Proyeccion = {
  hoy: string;
  hasta: string;
  saldoInicial: number;
  semanas: Semana[];
  totales: { cobros: number; pagos: number; gastos: number };
  saldoFinal: number;
  saldoMinimo: { monto: number; semana: number };
  primeraSemanaNegativa: number | null;
  cobrosEnRiesgo: { monto: number; documentos: number };
  cobrosFueraDeHorizonte: number;
  pagosFueraDeHorizonte: number;
};

export const SUPUESTOS = [
  "El punto de partida es el saldo de hoy en tus cuentas: el último saldo informado (por la cartola o a mano) más los movimientos posteriores.",
  "Cada cliente paga en la fecha de vencimiento de su factura. Si la factura no trae vencimiento, se usa la fecha de emisión más el plazo de pago del cliente.",
  `Las facturas por cobrar ya vencidas, con hasta ${DIAS_RIESGO} días de atraso, se cobran en la primera semana. Las de más de ${DIAS_RIESGO} días no se cuentan.`,
  "Los proveedores se pagan en la fecha de vencimiento, y lo ya vencido se paga en la primera semana.",
  "Los gastos fijos se repiten según su frecuencia y día de pago, mientras estén activos. Si un mes no tiene ese día (31 en febrero), se paga el último día.",
  "Las notas de crédito y los pagos parciales ya están descontados del saldo de cada factura. No se suman ventas ni compras futuras que aún no tienen factura.",
];

/** Escenario pesimista: los clientes pagan 30 días tarde y no se cuenta lo vencido hace más de 30 días. */
export const ESCENARIO_PESIMISTA = { atrasoCobrosDias: 30, diasRiesgo: 30 } as const;

export const SUPUESTO_PESIMISTA = `Escenario pesimista: cada cliente paga ${ESCENARIO_PESIMISTA.atrasoCobrosDias} días después del vencimiento y no se cuentan las facturas con más de ${ESCENARIO_PESIMISTA.diasRiesgo} días de atraso. Pagos a proveedores y gastos fijos, iguales.`;

export type Escenario = { atrasoCobrosDias: number; diasRiesgo: number };

// --- Fechas como texto AAAA-MM-DD, siempre en UTC para no depender del huso ---

export function sumarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000,
  );
}

function fechaDelMes(anio: number, mes0: number, dia: number): string {
  const ultimo = new Date(Date.UTC(anio, mes0 + 1, 0)).getUTCDate();
  return new Date(Date.UTC(anio, mes0, Math.min(dia, ultimo))).toISOString().slice(0, 10);
}

/** Fechas en que cae un gasto fijo entre `desde` y `hasta` (ambas incluidas). */
export function fechasDelGasto(g: GastoFijo, desde: string, hasta: string): string[] {
  if (!g.activo) return [];
  const inicio = g.fecha_inicio > desde ? g.fecha_inicio : desde;
  const fin = g.fecha_fin && g.fecha_fin < hasta ? g.fecha_fin : hasta;
  if (inicio > fin) return [];

  const fechas: string[] = [];
  const diaBase = g.dia_pago ?? Number(g.fecha_inicio.slice(8, 10));

  if (g.frecuencia === "unica") {
    if (g.fecha_inicio >= inicio && g.fecha_inicio <= fin) fechas.push(g.fecha_inicio);
  } else if (g.frecuencia === "semanal" || g.frecuencia === "quincenal") {
    const paso = g.frecuencia === "semanal" ? 7 : 14;
    const saltos = Math.max(0, Math.ceil(diasEntre(g.fecha_inicio, inicio) / paso));
    for (let f = sumarDias(g.fecha_inicio, saltos * paso); f <= fin; f = sumarDias(f, paso)) {
      fechas.push(f);
    }
  } else {
    const [a0, m0] = [Number(inicio.slice(0, 4)), Number(inicio.slice(5, 7)) - 1];
    const mesInicioGasto = Number(g.fecha_inicio.slice(5, 7)) - 1;
    for (let k = 0; k < 24; k++) {
      const anio = a0 + Math.floor((m0 + k) / 12);
      const mes = (m0 + k) % 12;
      if (g.frecuencia === "anual" && mes !== mesInicioGasto) continue;
      const f = fechaDelMes(anio, mes, diaBase);
      if (f > fin) break;
      if (f >= inicio) fechas.push(f);
    }
  }
  return fechas;
}

export function proyectarFlujo(entrada: {
  hoy: string;
  saldoInicial: number;
  documentos: DocumentoPendiente[];
  gastos: GastoFijo[];
  /** Por defecto, el escenario base: pagan al vencimiento y se excluye lo vencido hace más de 60 días. */
  escenario?: Escenario;
}): Proyeccion {
  const { hoy, saldoInicial } = entrada;
  const { atrasoCobrosDias, diasRiesgo } = entrada.escenario ?? { atrasoCobrosDias: 0, diasRiesgo: DIAS_RIESGO };
  const hasta = sumarDias(hoy, SEMANAS * 7 - 1);
  const semanaDe = (fecha: string) => Math.floor(diasEntre(hoy, fecha) / 7); // 0..12

  const semanas: Semana[] = Array.from({ length: SEMANAS }, (_, i) => ({
    numero: i + 1,
    inicio: sumarDias(hoy, i * 7),
    fin: sumarDias(hoy, i * 7 + 6),
    saldoInicial: 0,
    cobros: 0,
    pagos: 0,
    gastos: 0,
    saldoFinal: 0,
  }));

  const cobrosEnRiesgo = { monto: 0, documentos: 0 };
  let cobrosFueraDeHorizonte = 0;
  let pagosFueraDeHorizonte = 0;

  for (const d of entrada.documentos) {
    if (d.saldo <= 0) continue;
    if (d.direccion === "venta" && d.dias_vencido > diasRiesgo) {
      cobrosEnRiesgo.monto += d.saldo;
      cobrosEnRiesgo.documentos++;
      continue;
    }
    const esperado = d.direccion === "venta" ? sumarDias(d.vencimiento, atrasoCobrosDias) : d.vencimiento;
    const fecha = esperado < hoy ? hoy : esperado;
    if (fecha > hasta) {
      if (d.direccion === "venta") cobrosFueraDeHorizonte += d.saldo;
      else pagosFueraDeHorizonte += d.saldo;
      continue;
    }
    const s = semanas[semanaDe(fecha)];
    if (d.direccion === "venta") s.cobros += d.saldo;
    else s.pagos += d.saldo;
  }

  for (const g of entrada.gastos) {
    for (const f of fechasDelGasto(g, hoy, hasta)) semanas[semanaDe(f)].gastos += g.monto;
  }

  let saldo = saldoInicial;
  let minimo = { monto: saldoInicial, semana: 0 };
  let primeraSemanaNegativa: number | null = null;
  for (const s of semanas) {
    s.saldoInicial = saldo;
    saldo = saldo + s.cobros - s.pagos - s.gastos;
    s.saldoFinal = saldo;
    if (saldo < minimo.monto) minimo = { monto: saldo, semana: s.numero };
    if (saldo < 0 && primeraSemanaNegativa === null) primeraSemanaNegativa = s.numero;
  }

  const suma = (k: "cobros" | "pagos" | "gastos") => semanas.reduce((t, s) => t + s[k], 0);
  return {
    hoy,
    hasta,
    saldoInicial,
    semanas,
    totales: { cobros: suma("cobros"), pagos: suma("pagos"), gastos: suma("gastos") },
    saldoFinal: saldo,
    saldoMinimo: minimo,
    primeraSemanaNegativa,
    cobrosEnRiesgo,
    cobrosFueraDeHorizonte,
    pagosFueraDeHorizonte,
  };
}
