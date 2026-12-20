// Pruebas del lector del RCV del SII: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { leerRcv } from "./rcv.ts";

const ejemplo = (nombre: string) =>
  readFileSync(new URL(`../../../public/ejemplos/${nombre}`, import.meta.url), "utf8");

test("lee el RCV de ventas de ejemplo y detecta que es de ventas", () => {
  const r = leerRcv(ejemplo("rcv-ventas-ejemplo.csv"));
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(r.direccionDetectada, "venta");
  assert.ok(r.filas.length >= 10);
  for (const f of r.filas) {
    assert.equal(f.monto_total, f.monto_neto + f.monto_iva + f.monto_exento, `folio ${f.folio}`);
    assert.match(f.rut, /^\d{7,8}-[\dK]$/);
  }
});

test("lee el RCV de compras de ejemplo y detecta que es de compras", () => {
  const r = leerRcv(ejemplo("rcv-compras-ejemplo.csv"));
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(r.direccionDetectada, "compra");
  assert.ok(r.filas.length >= 5);
});

test("ignora filas de resumen sin folio y rechaza RUT inválidos", () => {
  const enc = "Nro;Tipo Doc;Tipo Venta;Rut cliente;Razon Social;Folio;Fecha Docto;Monto Exento;Monto Neto;Monto IVA;Monto total";
  const ok = leerRcv(`${enc}\n1;33;Del Giro;77.111.222-6;Cliente;10;01/12/2026;0;100000;19000;119000\n;39;Resumen boletas;;;;;0;50000;9500;59500\n`);
  assert.ok(ok.ok);
  assert.equal(ok.filas.length, 1);
  const malo = leerRcv(`${enc}\n1;33;Del Giro;77.111.222-0;Cliente;10;01/12/2026;0;100000;19000;119000\n`);
  assert.equal(malo.ok, false);
});

test("rechaza un archivo que no es RCV", () => {
  assert.equal(leerRcv("Fecha;Glosa;Monto\n01/12/2026;x;1\n").ok, false);
});

test("separa el IVA no recuperable de las compras y lo suma al IVA total", () => {
  const enc =
    "Nro;Tipo Doc;Tipo Compra;RUT Proveedor;Razon Social;Folio;Fecha Docto;Monto Exento;Monto Neto;Monto IVA Recuperable;Monto Iva No Recuperable;Monto Total";
  const r = leerRcv(`${enc}\n1;33;Del Giro;77.111.222-6;Proveedor;10;01/12/2026;0;100000;9500;9500;119000\n`);
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(r.filas[0].monto_iva, 19000);
  assert.equal(r.filas[0].monto_iva_no_recuperable, 9500);
});
