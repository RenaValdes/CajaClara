import { formatearCLP, formatearCLPCorto } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import type { Semana } from "@/lib/flujo";

import { GraficoFlujoInteractivo, type PuntoFlujo } from "./grafico-flujo-interactivo";

/**
 * Gráfico financiero del flujo a 13 semanas: barras de cobros (arriba) y de
 * pagos + gastos fijos (abajo) por semana, y encima la línea del saldo
 * acumulado; opcionalmente, la línea del escenario pesimista. Un solo eje en
 * CLP, con el umbral $0 marcado y la zona bajo cero en rojo.
 *
 * Corre en el servidor y deja los textos ya formateados en es-CL, para que el
 * navegador dibuje exactamente lo mismo que el servidor.
 */
export function GraficoFlujo({
  semanas,
  saldoInicial,
  hoy,
  pesimista,
  compacto = false,
}: {
  semanas: Semana[];
  saldoInicial: number;
  hoy: string;
  pesimista?: Semana[];
  compacto?: boolean;
}) {
  const puntos: PuntoFlujo[] = [
    {
      etiqueta: "Hoy",
      rango: fechaCorta(hoy),
      eje: "Hoy",
      saldo: saldoInicial,
      saldoTexto: formatearCLP(saldoInicial),
      saldoCorto: formatearCLPCorto(saldoInicial),
      pesimista: pesimista ? saldoInicial : null,
      pesimistaTexto: pesimista ? formatearCLP(saldoInicial) : "",
      pesimistaCorto: pesimista ? formatearCLPCorto(saldoInicial) : "",
      entra: 0,
      sale: 0,
      entraTexto: "",
      saleTexto: "",
    },
    ...semanas.map((s, i) => {
      const p = pesimista?.[i];
      return {
        etiqueta: `Semana ${s.numero}`,
        rango: `${fechaCorta(s.inicio)} – ${fechaCorta(s.fin)}`,
        eje: fechaCorta(s.fin),
        saldo: s.saldoFinal,
        saldoTexto: formatearCLP(s.saldoFinal),
        saldoCorto: formatearCLPCorto(s.saldoFinal),
        pesimista: p ? p.saldoFinal : null,
        pesimistaTexto: p ? formatearCLP(p.saldoFinal) : "",
        pesimistaCorto: p ? formatearCLPCorto(p.saldoFinal) : "",
        entra: s.cobros,
        sale: s.pagos + s.gastos,
        entraTexto: formatearCLP(s.cobros),
        saleTexto: formatearCLP(s.pagos + s.gastos),
      };
    }),
  ];

  const valores = puntos.flatMap((p) => [p.saldo, p.pesimista ?? p.saldo, p.entra, -p.sale]);
  const ticks = ticksRedondos(Math.min(0, ...valores), Math.max(0, ...valores), compacto ? 4 : 5).map((v) => ({
    valor: v,
    texto: formatearCLPCorto(v),
  }));

  return <GraficoFlujoInteractivo puntos={puntos} ticks={ticks} compacto={compacto} conPesimista={!!pesimista} />;
}

/** Marcas del eje en números redondos (1, 2, 2,5 o 5 × 10ⁿ) que cubren [min, max]. */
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
