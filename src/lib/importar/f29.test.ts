// Pruebas de la plantilla CSV del F29: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { ENCABEZADO_PLANTILLA, leerF29 } from "./f29.ts";

test("lee la plantilla de ejemplo", () => {
  const r = leerF29(readFileSync(new URL("../../../public/ejemplos/f29-ejemplo.csv", import.meta.url), "utf8"));
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.ok(r.filas.length >= 2);
  for (const f of r.filas) assert.match(f.periodo, /^\d{4}-\d{2}-01$/);
});

test("acepta puntos de miles, MM/AAAA, columnas en otro orden y opcionales vacíos", () => {
  const r = leerF29("Mes;C502;Código 538;510;520;528;504;537;89;77\n11/2026;1.380.540;1.380.540;0;892.050;0;0;892.050;488.490;0\n");
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(r.filas[0].periodo, "2026-11-01");
  assert.equal(r.filas[0].c502, 1_380_540);
  assert.equal(r.filas[0].c089, 488_490);
  assert.equal(r.filas[0].c563, null);
});

test("rechaza meses repetidos, montos negativos, 89 y 77 a la vez y columnas faltantes", () => {
  const fila = (p: string, extra = "0;0") => `${p};100;0;100;50;0;0;50;${extra};;`;
  assert.equal(leerF29(`${ENCABEZADO_PLANTILLA}\n${fila("2026-10", "50;0")}\n${fila("2026-10", "50;0")}\n`).ok, false);
  assert.equal(leerF29(`${ENCABEZADO_PLANTILLA}\n2026-10;-100;0;100;50;0;0;50;50;0;;\n`).ok, false);
  assert.equal(leerF29(`${ENCABEZADO_PLANTILLA}\n${fila("2026-10", "50;10")}\n`).ok, false);
  assert.equal(leerF29("periodo;502\n2026-10;100\n").ok, false);
  assert.equal(leerF29("Fecha;Monto\n").ok, false);
});
