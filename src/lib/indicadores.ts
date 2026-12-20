/**
 * Indicadores de gestión, calculados con los datos que ya guarda CajaClara:
 * facturas del RCV, pagos confirmados en Conciliación y movimientos de la cartola.
 *
 * Para comparar con el mes anterior se reconstruye la foto de hace 30 días:
 * una factura estaba pendiente si ya se había emitido y sus pagos confirmados
 * (con la fecha del movimiento del banco) no la cubrían a esa fecha.
 *
 * Sin dependencias de Next ni de Supabase, para poder probarlo solo. Montos en CLP enteros.
 */

import { sumarDias } from "./flujo.ts";

export const DIAS_COMPARACION = 30;
export const DIAS_VENTAS_DSO = 90;
export const SEMANAS_TENDENCIA = 12;

export type DocGestion = {
  id: string;
  direccion: "venta" | "compra";
  fecha_emision: string;
  vencimiento: string;
  total: number; // con signo: las notas de crédito restan
};

export type PagoGestion = { documento_id: string; fecha: string; monto: number };
export type MovGestion = { fecha: string; monto: number }; // + entra, − sale

export type Foto = {
  cxc: number;
  cxp: number;
  cxcVencida: number;
  cxpVencida: number;
};

/** Cuánto se debía y se adeudaba al cierre de `fecha`. */
export function fotoAl(docs: DocGestion[], pagos: PagoGestion[], fecha: string): Foto {
  const pagado = new Map<string, number>();
  for (const p of pagos) {
    if (p.fecha <= fecha) pagado.set(p.documento_id, (pagado.get(p.documento_id) ?? 0) + p.monto);
  }
  const foto: Foto = { cxc: 0, cxp: 0, cxcVencida: 0, cxpVencida: 0 };
  for (const d of docs) {
    if (d.fecha_emision > fecha) continue;
    const saldo = d.total - (pagado.get(d.id) ?? 0);
    if (saldo <= 0) continue;
    const vencida = d.vencimiento < fecha;
    if (d.direccion === "venta") {
      foto.cxc += saldo;
      if (vencida) foto.cxcVencida += saldo;
    } else {
      foto.cxp += saldo;
      if (vencida) foto.cxpVencida += saldo;
    }
  }
  return foto;
}

/** Ventas facturadas (netas de notas de crédito) entre dos fechas, ambas incluidas. */
export function ventasEntre(docs: DocGestion[], desde: string, hasta: string): number {
  return docs
    .filter((d) => d.direccion === "venta" && d.fecha_emision >= desde && d.fecha_emision <= hasta)
    .reduce((t, d) => t + d.total, 0);
}

/**
 * DSO (días promedio de cobro) = por cobrar ÷ ventas de los últimos 90 días × 90.
 * Null si no hubo ventas en ese período.
 */
export function dsoAl(docs: DocGestion[], pagos: PagoGestion[], fecha: string): number | null {
  const ventas = ventasEntre(docs, sumarDias(fecha, -(DIAS_VENTAS_DSO - 1)), fecha);
  if (ventas <= 0) return null;
  return Math.round((fotoAl(docs, pagos, fecha).cxc / ventas) * DIAS_VENTAS_DSO);
}

/** Saldo del banco al cierre de `fecha`: el de hoy menos lo que se movió después. */
export function saldoBancoAl(movs: MovGestion[], saldoHoy: number, hoy: string, fecha: string): number {
  return saldoHoy - movs.filter((m) => m.fecha > fecha && m.fecha <= hoy).reduce((t, m) => t + m.monto, 0);
}

/** Lo que entró y salió del banco en (desde, hasta]. */
export function cajaEntre(movs: MovGestion[], desde: string, hasta: string) {
  let cobros = 0;
  let pagos = 0;
  for (const m of movs) {
    if (m.fecha <= desde || m.fecha > hasta) continue;
    if (m.monto > 0) cobros += m.monto;
    else pagos -= m.monto;
  }
  return { cobros, pagos };
}

export type Comparacion = { actual: number | null; anterior: number | null };

export type Indicadores = {
  hoy: string;
  corteAnterior: string;
  periodo: { desde: string; hasta: string };
  dso: Comparacion;
  pctVencido: Comparacion; // 0..100, de lo que te deben
  liquidez: Comparacion; // (banco + por cobrar) ÷ por pagar
  cobros: Comparacion; // del banco, últimos 30 días vs los 30 anteriores
  pagos: Comparacion;
  porCobrar: Comparacion;
  porPagar: Comparacion;
  banco: Comparacion;
  tendencia: {
    fechas: string[];
    porCobrar: number[];
    porPagar: number[];
    banco: number[] | null;
    cobros: number[];
    pagos: number[];
  };
};

export function calcularIndicadores(e: {
  hoy: string;
  docs: DocGestion[];
  pagos: PagoGestion[];
  movs: MovGestion[];
  saldoHoy: number | null; // null si no hay saldo bancario informado
}): Indicadores {
  const { hoy, docs, pagos, movs, saldoHoy } = e;
  const antes = sumarDias(hoy, -DIAS_COMPARACION);
  const fHoy = fotoAl(docs, pagos, hoy);
  const fAntes = fotoAl(docs, pagos, antes);
  const bancoHoy = saldoHoy;
  const bancoAntes = saldoHoy === null ? null : saldoBancoAl(movs, saldoHoy, hoy, antes);

  const pct = (f: Foto) => (f.cxc > 0 ? Math.round((f.cxcVencida / f.cxc) * 1000) / 10 : null);
  const liquidez = (banco: number | null, f: Foto) =>
    banco === null || f.cxp <= 0 ? null : Math.round(((banco + f.cxc) / f.cxp) * 100) / 100;

  const cajaHoy = cajaEntre(movs, antes, hoy);
  const cajaAntes = cajaEntre(movs, sumarDias(antes, -DIAS_COMPARACION), antes);

  const fechas = Array.from({ length: SEMANAS_TENDENCIA }, (_, i) =>
    sumarDias(hoy, -7 * (SEMANAS_TENDENCIA - 1 - i)),
  );
  const fotos = fechas.map((f) => fotoAl(docs, pagos, f));
  const semanas = fechas.map((f) => cajaEntre(movs, sumarDias(f, -7), f));

  return {
    hoy,
    corteAnterior: antes,
    periodo: { desde: sumarDias(antes, 1), hasta: hoy },
    dso: { actual: dsoAl(docs, pagos, hoy), anterior: dsoAl(docs, pagos, antes) },
    pctVencido: { actual: pct(fHoy), anterior: pct(fAntes) },
    liquidez: { actual: liquidez(bancoHoy, fHoy), anterior: liquidez(bancoAntes, fAntes) },
    cobros: { actual: cajaHoy.cobros, anterior: cajaAntes.cobros },
    pagos: { actual: cajaHoy.pagos, anterior: cajaAntes.pagos },
    porCobrar: { actual: fHoy.cxc, anterior: fAntes.cxc },
    porPagar: { actual: fHoy.cxp, anterior: fAntes.cxp },
    banco: { actual: bancoHoy, anterior: bancoAntes },
    tendencia: {
      fechas,
      porCobrar: fotos.map((f) => f.cxc),
      porPagar: fotos.map((f) => f.cxp),
      banco: saldoHoy === null ? null : fechas.map((f) => saldoBancoAl(movs, saldoHoy, hoy, f)),
      cobros: semanas.map((s) => s.cobros),
      pagos: semanas.map((s) => s.pagos),
    },
  };
}
