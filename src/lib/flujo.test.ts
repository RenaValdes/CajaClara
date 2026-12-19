import assert from "node:assert/strict";
import { test } from "node:test";

import { fechasDelGasto, proyectarFlujo, type GastoFijo } from "./flujo.ts";

const gasto = (g: Partial<GastoFijo>): GastoFijo => ({
  descripcion: "x", categoria: "otro", monto: 1000, frecuencia: "mensual", dia_pago: 5,
  fecha_inicio: "2026-01-01", fecha_fin: null, activo: true, ...g,
});

test("gasto mensual: un pago por mes en su día", () => {
  assert.deepEqual(fechasDelGasto(gasto({}), "2026-12-19", "2027-03-18"), ["2027-01-05", "2027-02-05", "2027-03-05"]);
});

test("gasto mensual día 31: en febrero cae el último día", () => {
  assert.deepEqual(
    fechasDelGasto(gasto({ dia_pago: 31 }), "2027-01-01", "2027-03-31"),
    ["2027-01-31", "2027-02-28", "2027-03-31"],
  );
});

test("gasto semanal, quincenal, anual, único, inactivo y con fecha de término", () => {
  assert.equal(fechasDelGasto(gasto({ frecuencia: "semanal", fecha_inicio: "2026-12-01" }), "2026-12-19", "2027-01-15").length, 4);
  assert.deepEqual(fechasDelGasto(gasto({ frecuencia: "quincenal", fecha_inicio: "2026-12-01" }), "2026-12-19", "2027-01-15"), ["2026-12-29", "2027-01-12"]);
  assert.deepEqual(fechasDelGasto(gasto({ frecuencia: "anual", fecha_inicio: "2025-02-10", dia_pago: 10 }), "2026-12-19", "2027-03-18"), ["2027-02-10"]);
  assert.deepEqual(fechasDelGasto(gasto({ frecuencia: "unica", fecha_inicio: "2027-01-20" }), "2026-12-19", "2027-03-18"), ["2027-01-20"]);
  assert.deepEqual(fechasDelGasto(gasto({ activo: false }), "2026-12-19", "2027-03-18"), []);
  assert.deepEqual(fechasDelGasto(gasto({ fecha_fin: "2027-01-31" }), "2026-12-19", "2027-03-18"), ["2027-01-05"]);
});

test("proyección: saldo + cobros − pagos − gastos, semana a semana", () => {
  const p = proyectarFlujo({
    hoy: "2026-12-19",
    saldoInicial: 1_000_000,
    documentos: [
      { direccion: "venta", saldo: 500_000, vencimiento: "2026-12-10", dias_vencido: 9 },   // vencida: semana 1
      { direccion: "venta", saldo: 300_000, vencimiento: "2027-01-05", dias_vencido: 0 },   // semana 3
      { direccion: "venta", saldo: 999_000, vencimiento: "2026-09-01", dias_vencido: 109 }, // en riesgo
      { direccion: "compra", saldo: 200_000, vencimiento: "2026-12-01", dias_vencido: 18 }, // semana 1
      { direccion: "compra", saldo: 50_000, vencimiento: "2027-06-01", dias_vencido: 0 },   // fuera
    ],
    gastos: [gasto({ monto: 400_000, dia_pago: 30 })],
  });
  assert.equal(p.semanas.length, 13);
  assert.equal(p.hasta, "2027-03-19");
  assert.equal(p.semanas[0].cobros, 500_000);
  assert.equal(p.semanas[0].pagos, 200_000);
  assert.equal(p.semanas[2].cobros, 300_000);
  assert.equal(p.totales.gastos, 1_200_000); // 30 dic, 30 ene, 28 feb
  assert.equal(p.cobrosEnRiesgo.monto, 999_000);
  assert.equal(p.pagosFueraDeHorizonte, 50_000);
  assert.equal(p.saldoFinal, 1_000_000 + 800_000 - 200_000 - 1_200_000);
  assert.equal(p.primeraSemanaNegativa, null);
  assert.equal(p.saldoMinimo.monto, 400_000);
  for (const s of p.semanas) assert.equal(s.saldoFinal, s.saldoInicial + s.cobros - s.pagos - s.gastos);
});

test("detecta la primera semana con saldo negativo", () => {
  const p = proyectarFlujo({
    hoy: "2026-12-19", saldoInicial: 100_000, documentos: [],
    gastos: [gasto({ monto: 150_000, dia_pago: 30 })],
  });
  assert.equal(p.primeraSemanaNegativa, 2);
});
