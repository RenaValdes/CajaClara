// Pruebas del lector de cartolas: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { leerCartola, leerFecha, leerMonto } from "./cartola.ts";

test("leerMonto entiende formatos chilenos", () => {
  assert.equal(leerMonto("1.234.567"), 1234567);
  assert.equal(leerMonto("$ 1.234.567"), 1234567);
  assert.equal(leerMonto("-5.000"), -5000);
  assert.equal(leerMonto("(5.000)"), -5000);
  assert.equal(leerMonto("5000"), 5000);
  assert.equal(leerMonto("12.500,00"), 12500);
  assert.equal(leerMonto(""), 0);
  assert.equal(leerMonto("12,5"), null);
  assert.equal(leerMonto("abc"), null);
  assert.equal(leerMonto("1.23"), null);
});

test("leerFecha acepta DD/MM/AAAA y AAAA-MM-DD y rechaza fechas imposibles", () => {
  assert.equal(leerFecha("05/11/2026"), "2026-11-05");
  assert.equal(leerFecha("5-11-2026"), "2026-11-05");
  assert.equal(leerFecha("2026-11-05"), "2026-11-05");
  assert.equal(leerFecha("31/02/2026"), null);
  assert.equal(leerFecha("11/2026"), null);
});

test("lee la cartola de ejemplo (cargo y abono, separador ;)", () => {
  const csv = readFileSync(new URL("../../../public/ejemplos/cartola-ejemplo.csv", import.meta.url), "utf8");
  const r = leerCartola(csv);
  assert.ok(r.ok, r.ok ? "" : r.error);
  // 25 líneas, menos el SALDO INICIAL que no trae monto.
  assert.equal(r.filas.length, 24);
  assert.deepEqual(r.filas[0], {
    fecha: "2026-11-02",
    descripcion: "TRANSF DE MINIMARKET DON LUCHO LTDA",
    nro_documento: "1023",
    monto: 1428000,
  });
  assert.equal(r.filas[1].monto, -2380000);
  const ingresos = r.filas.filter((f) => f.monto > 0).reduce((s, f) => s + f.monto, 0);
  const gastos = r.filas.filter((f) => f.monto < 0).reduce((s, f) => s - f.monto, 0);
  assert.equal(ingresos, 19644800);
  assert.equal(gastos, 16539000);
});

test("acepta una sola columna Monto con signo y separador coma", () => {
  const r = leerCartola('fecha,glosa,monto\n2026-12-01,"Pago, con coma",-10.000\n2026-12-02,Abono,5.000\n');
  assert.ok(r.ok);
  assert.deepEqual(
    r.filas.map((f) => [f.descripcion, f.monto]),
    [["Pago, con coma", -10000], ["Abono", 5000]],
  );
});

test("explica el error con número de línea", () => {
  const r = leerCartola("Fecha;Descripción;Monto\n01/12/2026;Ok;1.000\n99/99/2026;Mala;2.000\n");
  assert.equal(r.ok, false);
  assert.match(r.ok ? "" : r.error, /Línea 3/);
});

test("rechaza archivos sin las columnas necesarias", () => {
  const r = leerCartola("A;B\n1;2\n");
  assert.equal(r.ok, false);
});
