// Pruebas del cuadre F29 contra el RCV: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  alertaF29,
  cuadrarMes,
  cuadrarPeriodos,
  leerPeriodo,
  plazoDeclaracion,
  resumirRcv,
  tolerancia,
  type DeclaracionF29,
  type DocumentoIva,
} from "./cuadre-f29.ts";

const doc = (direccion: "venta" | "compra", tipo_dte: number, fecha: string, neto: number, extra: Partial<DocumentoIva> = {}): DocumentoIva => ({
  direccion,
  tipo_dte,
  fecha_emision: fecha,
  monto_neto: neto,
  monto_exento: 0,
  monto_iva: Math.round(neto * 0.19),
  monto_iva_no_recuperable: 0,
  ...extra,
});

// Noviembre: ventas 1.000.000 + 500.000 − NC 100.000; compras 600.000 (con 19.000 de IVA no recuperable) − NC 50.000.
const noviembre: DocumentoIva[] = [
  doc("venta", 33, "2026-11-03", 1_000_000),
  doc("venta", 33, "2026-11-20", 500_000),
  doc("venta", 61, "2026-11-25", 100_000),
  doc("venta", 34, "2026-11-26", 0, { monto_exento: 80_000, monto_iva: 0 }),
  doc("compra", 33, "2026-11-05", 600_000, { monto_iva_no_recuperable: 19_000 }),
  doc("compra", 61, "2026-11-10", 50_000),
];

// Lo que suma el RCV: débito 190.000 + 95.000 − 19.000 = 266.000; crédito 114.000 − 19.000 − 9.500 = 85.500.
const f29Nov = (cambios: Partial<DeclaracionF29> = {}): DeclaracionF29 => ({
  periodo: "2026-11-01",
  c502: 285_000,
  c510: 19_000,
  c538: 266_000,
  c520: 95_000,
  c528: 9_500,
  c504: 10_000,
  c537: 95_500,
  c089: 170_500,
  c077: 0,
  c563: 1_480_000,
  c142: 80_000,
  ...cambios,
});

test("resume el RCV por mes: notas de crédito restan y el IVA no recuperable no da crédito", () => {
  const r = resumirRcv(noviembre).get("2026-11-01")!;
  assert.equal(r.ivaFacturasEmitidas, 285_000);
  assert.equal(r.ivaNcEmitidas, 19_000);
  assert.equal(r.debito, 266_000);
  assert.equal(r.ivaFacturasRecibidas, 95_000);
  assert.equal(r.ivaNcRecibidas, 9_500);
  assert.equal(r.credito, 85_500);
  assert.equal(r.ivaNoRecuperable, 19_000);
  assert.equal(r.ventasNetas, 1_480_000);
  assert.equal(r.ventasExentas, 80_000);
});

test("un F29 bien hecho cuadra en todas las líneas", () => {
  const c = cuadrarMes("2026-11-01", f29Nov(), resumirRcv(noviembre).get("2026-11-01")!);
  assert.equal(c.estado, "cuadra");
  assert.equal(c.descuadres, 0);
  assert.equal(c.diferenciaIva, 0);
  for (const l of c.lineas) assert.ok(["cuadra", "info"].includes(l.estado), `${l.clave}: ${l.estado}`);
});

test("diferencias dentro de la tolerancia cuadran; fuera de ella no", () => {
  assert.equal(tolerancia(100_000), 1000);
  assert.equal(tolerancia(10_000_000), 50_000);
  const rcv = resumirRcv(noviembre).get("2026-11-01")!;
  assert.equal(cuadrarMes("2026-11-01", f29Nov({ c502: 285_900, c538: 266_900, c089: 171_400 }), rcv).estado, "cuadra");
  const malo = cuadrarMes("2026-11-01", f29Nov({ c502: 335_000, c538: 316_000, c089: 220_500 }), rcv);
  assert.equal(malo.estado, "no_cuadra");
  assert.equal(malo.diferenciaIva, 50_000);
  const l502 = malo.lineas.find((l) => l.clave === "502")!;
  assert.equal(l502.diferencia, 50_000);
  assert.match(l502.causas[0], /declara más/);
});

test("detecta un formulario cuyas propias cuentas no dan", () => {
  const rcv = resumirRcv(noviembre).get("2026-11-01")!;
  const c = cuadrarMes("2026-11-01", f29Nov({ c089: 150_000 }), rcv);
  const a = c.lineas.find((l) => l.clave === "aritmetica")!;
  assert.equal(a.estado, "no_cuadra");
  assert.equal(a.diferencia, -20_500);
});

test("revisa que el remanente se arrastre desde el F29 anterior", () => {
  const rcv = resumirRcv(noviembre).get("2026-11-01")!;
  const oct = { ...f29Nov(), periodo: "2026-10-01", c089: 0, c077: 10_000 };
  assert.equal(cuadrarMes("2026-11-01", f29Nov(), rcv, oct).lineas.find((l) => l.clave === "remanente")!.estado, "cuadra");
  const mal = cuadrarMes("2026-11-01", f29Nov(), rcv, { ...oct, c077: 40_000 });
  assert.equal(mal.lineas.find((l) => l.clave === "remanente")!.estado, "no_cuadra");
});

test("las líneas informativas (563, 142) no hacen descuadrar el mes", () => {
  const rcv = resumirRcv(noviembre).get("2026-11-01")!;
  const c = cuadrarMes("2026-11-01", f29Nov({ c563: 9_999_999 }), rcv);
  assert.equal(c.estado, "cuadra");
  assert.equal(c.lineas.find((l) => l.clave === "563")!.estado, "info");
});

test("lista los meses con su estado: por declarar, sin F29, sin RCV, cuadra", () => {
  const docs = [...noviembre, doc("venta", 33, "2026-12-02", 100_000), doc("venta", 33, "2026-09-02", 100_000)];
  const decl = [f29Nov(), { ...f29Nov(), periodo: "2026-08-01" }];
  const meses = cuadrarPeriodos(docs, decl, "2026-12-15");
  assert.deepEqual(
    meses.map((m) => [m.periodo, m.estado]),
    [
      ["2026-12-01", "por_declarar"],
      ["2026-11-01", "cuadra"],
      ["2026-09-01", "sin_f29"],
      ["2026-08-01", "sin_rcv"],
    ],
  );
  // Noviembre se puede declarar hasta el 20 de diciembre.
  assert.equal(cuadrarPeriodos(noviembre, [], "2026-12-20")[0].estado, "por_declarar");
  assert.equal(cuadrarPeriodos(noviembre, [], "2026-12-21")[0].estado, "sin_f29");
});

test("plazo y lectura de períodos", () => {
  assert.equal(plazoDeclaracion("2026-12-01"), "2027-01-20");
  assert.equal(leerPeriodo("2026-11"), "2026-11-01");
  assert.equal(leerPeriodo("2026-11-01"), "2026-11-01");
  assert.equal(leerPeriodo("2026-13"), null);
  assert.equal(leerPeriodo("nov"), null);
});

test("la alerta de Inicio prioriza meses que no cuadran y solo avisa F29 faltantes recientes", () => {
  const malo = { ...f29Nov(), c502: 335_000, c538: 316_000, c089: 220_500 };
  const a = alertaF29(cuadrarPeriodos(noviembre, [malo], "2026-12-28"), "2026-12-28");
  assert.equal(a?.tipo, "no_cuadra");
  // Noviembre sin F29 pasado el 20 de diciembre: avisa.
  assert.equal(alertaF29(cuadrarPeriodos(noviembre, [], "2026-12-28"), "2026-12-28")?.tipo, "falta");
  // Meses después, ya no aparece en Inicio (sigue en Cuadre F29).
  assert.equal(alertaF29(cuadrarPeriodos(noviembre, [], "2027-03-01"), "2027-03-01"), null);
  assert.equal(alertaF29(cuadrarPeriodos(noviembre, [f29Nov()], "2026-12-28"), "2026-12-28"), null);
});
