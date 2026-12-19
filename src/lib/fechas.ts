/** Fechas como texto AAAA-MM-DD, con "hoy" según la hora de Chile. */

export function hoyChile(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
}

export function sumarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const corta = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", timeZone: "UTC" });
const media = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "2026-12-19" → "19 dic." */
export const fechaCorta = (iso: string) => corta.format(new Date(`${iso}T00:00:00Z`));
/** "2026-12-19" → "19 dic. 2026" */
export const fechaMedia = (iso: string) => media.format(new Date(`${iso}T00:00:00Z`));
