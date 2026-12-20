import { formatearCLP, formatearCLPCorto } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import type { Semana } from "@/lib/flujo";

import { GraficoFlujoInteractivo, type PuntoFlujo } from "./grafico-flujo-interactivo";

/**
 * Gráfico del flujo a 13 semanas. Este componente corre en el servidor y deja
 * todos los textos ya formateados (fechas y montos en es-CL), para que el
 * navegador dibuje exactamente lo mismo que el servidor.
 */
export function GraficoFlujo({
  semanas,
  saldoInicial,
  hoy,
  compacto = false,
}: {
  semanas: Semana[];
  saldoInicial: number;
  hoy: string;
  compacto?: boolean;
}) {
  const puntos: PuntoFlujo[] = [
    {
      etiqueta: "Hoy",
      rango: fechaCorta(hoy),
      eje: fechaCorta(hoy),
      saldo: saldoInicial,
      saldoTexto: formatearCLP(saldoInicial),
      saldoCorto: formatearCLPCorto(saldoInicial),
      entra: 0,
      sale: 0,
      entraTexto: "",
      saleTexto: "",
    },
    ...semanas.map((s) => ({
      etiqueta: `Semana ${s.numero}`,
      rango: `${fechaCorta(s.inicio)} – ${fechaCorta(s.fin)}`,
      eje: fechaCorta(s.fin),
      saldo: s.saldoFinal,
      saldoTexto: formatearCLP(s.saldoFinal),
      saldoCorto: formatearCLPCorto(s.saldoFinal),
      entra: s.cobros,
      sale: s.pagos + s.gastos,
      entraTexto: formatearCLP(s.cobros),
      saleTexto: formatearCLP(s.pagos + s.gastos),
    })),
  ];

  const valores = puntos.map((p) => p.saldo);
  const ticksSaldo = ticksRedondos(Math.min(0, ...valores), Math.max(0, ...valores)).map((v) => ({
    valor: v,
    texto: formatearCLPCorto(v),
  }));
  const maxFlujo = Math.max(0, ...puntos.map((p) => Math.max(p.entra, p.sale)));
  const topeFlujo = maxFlujo > 0 ? (ticksRedondos(0, maxFlujo, 4).at(-1) ?? maxFlujo) : 1;

  return (
    <GraficoFlujoInteractivo
      puntos={puntos}
      ticksSaldo={ticksSaldo}
      topeFlujo={topeFlujo}
      topeFlujoTexto={formatearCLPCorto(topeFlujo)}
      compacto={compacto}
    />
  );
}

/** Marcas del eje en números redondos (1, 2 o 5 × 10ⁿ) que cubren [min, max]. */
export function ticksRedondos(min: number, max: number, cantidad = 4): number[] {
  if (max === min) max = min + 1;
  const bruto = (max - min) / cantidad;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= bruto) ?? 10 * potencia;
  const desde = Math.floor(min / paso) * paso;
  const hasta = Math.ceil(max / paso) * paso;
  const ticks: number[] = [];
  for (let v = desde; v <= hasta + paso / 2; v += paso) ticks.push(Math.round(v));
  return ticks;
}
