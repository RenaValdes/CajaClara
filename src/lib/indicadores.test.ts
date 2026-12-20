import assert from "node:assert/strict";
import { test } from "node:test";

import { proyectarFlujo, ESCENARIO_PESIMISTA } from "./flujo.ts";
import { cajaEntre, calcularIndicadores, dsoAl, fotoAl, saldoBancoAl, type DocGestion } from "./indicadores.ts";

const docs: DocGestion[] = [
  { id: "v1", direccion: "venta", fecha_emision: "2026-10-01", vencimiento: "2026-10-31", total: 1_000_000 },
  { id: "v2", direccion: "venta", fecha_emision: "2026-11-25", vencimiento: "2026-12-25", total: 2_000_000 },
  { id: "nc", direccion: "venta", fecha_emision: "2026-12-01", vencimiento: "2026-12-31", total: -100_000 },
  { id: "c1", direccion: "compra", fecha_emision: "2026-11-01", vencimiento: "2026-12-01", total: 500_000 },
];
const pagos = [
  { documento_id: "v1", fecha: "2026-12-10", monto: 400_000 },
  { documento_id: "c1", fecha: "2026-11-15", monto: 500_000 },
];
const movs = [
  { fecha: "2026-11-15", monto: -500_000 },
  { fecha: "2026-12-10", monto: 400_000 },
  { fecha: "2026-12-12", monto: -50_000 },
];

test("foto a una fecha: solo facturas emitidas y pagos ya hechos", () => {
  assert.deepEqual(fotoAl(docs, pagos, "2026-11-19"), { cxc: 1_000_000, cxp: 0, cxcVencida: 1_000_000, cxpVencida: 0 });
  assert.deepEqual(fotoAl(docs, pagos, "2026-12-19"), { cxc: 2_600_000, cxp: 0, cxcVencida: 600_000, cxpVencida: 0 });
});

test("DSO = por cobrar ÷ ventas de 90 días × 90 (notas de crédito restan ventas)", () => {
  // ventas 20 sep–19 dic: 1.000.000 + 2.000.000 − 100.000 = 2.900.000; por cobrar 2.600.000
  assert.equal(dsoAl(docs, pagos, "2026-12-19"), Math.round((2_600_000 / 2_900_000) * 90));
  assert.equal(dsoAl(docs, pagos, "2026-01-01"), null);
});

test("saldo del banco hacia atrás y caja de un período", () => {
  assert.equal(saldoBancoAl(movs, 1_000_000, "2026-12-19", "2026-11-19"), 650_000);
  assert.deepEqual(cajaEntre(movs, "2026-11-19", "2026-12-19"), { cobros: 400_000, pagos: 50_000 });
});

test("indicadores: actual vs hace 30 días, y sin saldo no hay liquidez", () => {
  const i = calcularIndicadores({ hoy: "2026-12-19", docs, pagos, movs, saldoHoy: 1_000_000 });
  assert.equal(i.pctVencido.actual, 23.1);
  assert.equal(i.pctVencido.anterior, 100);
  assert.equal(i.liquidez.actual, null); // no se debe nada: no hay divisor
  assert.deepEqual(i.cobros, { actual: 400_000, anterior: 0 });
  assert.equal(i.tendencia.fechas.length, 12);
  assert.equal(i.tendencia.fechas.at(-1), "2026-12-19");
  const sinSaldo = calcularIndicadores({ hoy: "2026-12-19", docs, pagos, movs, saldoHoy: null });
  assert.equal(sinSaldo.banco.actual, null);
  assert.equal(sinSaldo.tendencia.banco, null);
});

test("escenario pesimista: cobros 30 días después y menos tolerancia al atraso", () => {
  const documentos = [
    { direccion: "venta" as const, saldo: 100, vencimiento: "2026-12-25", dias_vencido: 0 },
    { direccion: "venta" as const, saldo: 50, vencimiento: "2026-11-10", dias_vencido: 39 },
  ];
  const base = proyectarFlujo({ hoy: "2026-12-19", saldoInicial: 0, documentos, gastos: [] });
  const pes = proyectarFlujo({ hoy: "2026-12-19", saldoInicial: 0, documentos, gastos: [], escenario: ESCENARIO_PESIMISTA });
  assert.equal(base.semanas[0].cobros, 150);
  assert.equal(pes.semanas[0].cobros, 0);
  assert.equal(pes.semanas[5].cobros, 100); // 24 ene 2027 = semana 6
  assert.equal(pes.cobrosEnRiesgo.monto, 50);
});
