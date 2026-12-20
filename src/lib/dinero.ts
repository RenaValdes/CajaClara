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
  // El signo va antes del "$" (algunas versiones de ICU escriben "$-5.000").
  const negativo = monto < 0;
  const texto = formato.format(negativo ? -monto : monto);
  return negativo ? `-${texto}` : texto;
}

/** Versión corta para gráficos y tarjetas: 12345678 → "$12,3 M" ; 850000 → "$850 mil". */
export function formatearCLPCorto(monto: number): string {
  const signo = monto < 0 ? "-" : "";
  const a = Math.abs(monto);
  if (a >= 1_000_000) {
    return `${signo}$${(a / 1_000_000).toLocaleString("es-CL", { maximumFractionDigits: 1 })} M`;
  }
  if (a >= 1_000) return `${signo}$${Math.round(a / 1_000).toLocaleString("es-CL")} mil`;
  return `${signo}$${a.toLocaleString("es-CL")}`;
}
