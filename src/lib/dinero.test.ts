import assert from "node:assert/strict";
import { test } from "node:test";

import { formatearCLP, formatearCLPCorto } from "./dinero.ts";

test("formatearCLP pone el signo antes del peso", () => {
  assert.equal(formatearCLP(1234567), "$1.234.567");
  assert.equal(formatearCLP(-397000), "-$397.000");
  assert.equal(formatearCLP(0), "$0");
});

test("formatearCLPCorto abrevia millones y miles", () => {
  assert.equal(formatearCLPCorto(12_345_678), "$12,3 M");
  assert.equal(formatearCLPCorto(-850_000), "-$850 mil");
});
