/**
 * Dinero en CajaClara: siempre pesos chilenos (CLP) como enteros.
 * El CLP no tiene decimales, así que nunca se usa float para montos.
 */

const formato = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

/** 1234567 → "$1.234.567" ; -5000 → "-$5.000" */
export function formatearCLP(monto: number | bigint): string {
  if (typeof monto === "number" && !Number.isSafeInteger(monto)) {
    throw new Error(`Monto CLP inválido (debe ser entero): ${monto}`);
  }
  return formato.format(monto);
}
