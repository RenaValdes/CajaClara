// Pruebas del lector de cartolas: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { leerCartola, leerCartolaFilas } from "./cartola.ts";
import { leerFecha, leerMonto, normalizarRut } from "./comunes.ts";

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
  // Sin la línea SALDO INICIAL, que no trae monto.
  assert.equal(r.filas.length, 18);
  assert.deepEqual(r.filas[0], {
    fecha: "2026-11-05",
    descripcion: "ARRIENDO BODEGA",
    nro_documento: null,
    monto: -1200000,
  });
  const ingresos = r.filas.filter((f) => f.monto > 0).reduce((s, f) => s + f.monto, 0);
  const gastos = r.filas.filter((f) => f.monto < 0).reduce((s, f) => s - f.monto, 0);
  assert.equal(ingresos, 7480620);
  assert.equal(gastos, 12121720);
});

test("la cartola en Excel da lo mismo que en CSV", async () => {
  const { readSheet } = await import("read-excel-file/node");
  const bytes = readFileSync(new URL("../../../public/ejemplos/cartola-ejemplo.xlsx", import.meta.url));
  const tabla = (await readSheet(bytes)).map((fila) =>
    fila.map((c) =>
      c instanceof Date
        ? `${String(c.getUTCDate()).padStart(2, "0")}/${String(c.getUTCMonth() + 1).padStart(2, "0")}/${c.getUTCFullYear()}`
        : c === null ? "" : String(c),
    ),
  );
  const desdeExcel = leerCartolaFilas(tabla);
  const desdeCsv = leerCartola(
    readFileSync(new URL("../../../public/ejemplos/cartola-ejemplo.csv", import.meta.url), "utf8"),
  );
  assert.ok(desdeExcel.ok && desdeCsv.ok, desdeExcel.ok ? "" : desdeExcel.error);
  assert.deepEqual(desdeExcel.filas, desdeCsv.filas);
  assert.deepEqual(desdeExcel.saldoFinal, desdeCsv.saldoFinal);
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

test("normalizarRut limpia puntos y valida el dígito verificador", () => {
  assert.equal(normalizarRut("76.543.210-3"), "76543210-3");
  assert.equal(normalizarRut("76543210-3"), "76543210-3");
  assert.equal(normalizarRut("765432103"), "76543210-3");
  assert.equal(normalizarRut("76.543.210-4"), null);
  assert.equal(normalizarRut("abc"), null);
});

test("toma el saldo de la última línea como saldo final", () => {
  const csv = readFileSync(new URL("../../../public/ejemplos/cartola-ejemplo.csv", import.meta.url), "utf8");
  const r = leerCartola(csv);
  assert.ok(r.ok);
  assert.deepEqual(r.saldoFinal, { fecha: "2026-12-16", saldo: 7858900 });
});

test("cartola ordenada de nuevo a antiguo: el saldo final es el de arriba", () => {
  const r = leerCartola("Fecha;Glosa;Monto;Saldo\n02/12/2026;B;-100;900\n02/12/2026;A;1.000;1.000\n01/12/2026;C;0;0\n");
  assert.ok(r.ok);
  assert.deepEqual(r.saldoFinal, { fecha: "2026-12-02", saldo: 900 });
});

test("salta las filas de título antes de la tabla y la fila de totales", () => {
  const r = leerCartolaFilas([
    ["Cartola de cuenta corriente"],
    ["Cliente:", "Empresa Demo"],
    [],
    ["Fecha", "Descripción", "Cargos", "Abonos", "Saldo"],
    ["01/12/2026", "Pago", "1000", "", "9000"],
    ["", "Totales", "1000", "0", ""],
  ]);
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(r.filas.length, 1);
  assert.equal(r.filas[0].monto, -1000);
});
