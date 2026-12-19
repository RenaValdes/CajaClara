import assert from "node:assert/strict";
import { test } from "node:test";

import { sugerirConciliaciones, type DocumentoParaConciliar, type MovimientoParaConciliar } from "./conciliacion.ts";

const doc = (d: Partial<DocumentoParaConciliar>): DocumentoParaConciliar => ({
  id: "d1", direccion: "venta", folio: 2001, rut: "77111222-6", razon_social: "Minimarket Don Lucho Ltda",
  fecha_emision: "2026-11-03", vencimiento: "2026-12-03", disponible: 357000, ...d,
});
const mov = (m: Partial<MovimientoParaConciliar>): MovimientoParaConciliar => ({
  id: "m1", fecha: "2026-11-28", descripcion: "TRANSF DE MINIMARKET DON LUCHO LTDA", nro_documento: "2001",
  monto: 357000, disponible: 357000, ...m,
});

test("sugiere el pago con mismo monto, folio y nombre", () => {
  const [s] = sugerirConciliaciones([doc({})], [mov({})]);
  assert.equal(s.documento_id, "d1");
  assert.equal(s.monto, 357000);
  assert.ok(s.motivos.includes("Folio 2001 en la cartola"));
  assert.ok(s.motivos.some((x) => x.includes("MINIMARKET")));
});

test("no cruza ventas con cargos ni montos distintos ni pagos anteriores a la factura", () => {
  assert.equal(sugerirConciliaciones([doc({})], [mov({ monto: -357000 })]).length, 0);
  assert.equal(sugerirConciliaciones([doc({})], [mov({ monto: 357001, disponible: 357001 })]).length, 0);
  assert.equal(sugerirConciliaciones([doc({})], [mov({ fecha: "2026-10-01" })]).length, 0);
  assert.equal(sugerirConciliaciones([doc({ direccion: "compra" })], [mov({ monto: -357000, descripcion: "PAGO" })]).length, 1);
});

test("cada movimiento se usa una vez: gana la factura con mejor puntaje", () => {
  const r = sugerirConciliaciones(
    [doc({ id: "otra", folio: 2005, razon_social: "Otra Empresa SpA", rut: "76222333-3" }), doc({})],
    [mov({})],
  );
  assert.equal(r.length, 1);
  assert.equal(r[0].documento_id, "d1");
});
