"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export type PuntoFlujo = {
  etiqueta: string; // "Hoy" o "Semana 3"
  rango: string; // fechas de la semana, ya formateadas
  eje: string; // texto para el eje X
  saldo: number;
  saldoTexto: string;
  saldoCorto: string;
  pesimista: number | null;
  pesimistaTexto: string;
  pesimistaCorto: string;
  entra: number;
  sale: number;
  entraTexto: string;
  saleTexto: string;
};

/**
 * Dibujo del flujo (SVG puro), con un solo eje en CLP. Colores de la paleta
 * validada para daltonismo (--grafico-* en globals.css): saldo en azul,
 * escenario pesimista en violeta y punteado, cobros en verde azulado y
 * salidas en naranjo. Líneas de 2 px, barras de máximo 24 px con la punta
 * redondeada y una cruz que sigue al cursor o al teclado. Los montos exactos
 * de cada semana también están en la tabla de Flujo 90 días.
 */
export function GraficoFlujoInteractivo({
  puntos,
  ticks,
  compacto,
  conPesimista,
}: {
  puntos: PuntoFlujo[];
  ticks: { valor: number; texto: string }[];
  compacto: boolean;
  conPesimista: boolean;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(760);
  const [activo, setActivo] = useState<number | null>(null);

  useEffect(() => {
    const el = contenedor.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setAncho(Math.max(300, Math.round(e.contentRect.width))));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // --- Geometría ---
  const estrecho = ancho < 520;
  const izq = 58;
  const der = estrecho ? 16 : 76;
  const arriba = 12;
  const altoPlot = compacto ? 220 : 320;
  const altoEje = 26;
  const alto = arriba + altoPlot + altoEje;
  const n = puntos.length;
  const anchoPlot = ancho - izq - der;
  const paso = anchoPlot / (n - 0.5); // medio paso de aire al final para la última barra
  const x = (i: number) => izq + paso * 0.25 + i * paso;

  const min = ticks[0].valor;
  const max = ticks[ticks.length - 1].valor;
  const y = (v: number) => arriba + (1 - (v - min) / (max - min || 1)) * altoPlot;
  const y0 = y(0);

  const trazo = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const lineaBase = trazo(puntos.map((p) => p.saldo));
  const lineaPes = conPesimista ? trazo(puntos.map((p) => p.pesimista ?? p.saldo)) : "";

  const hayNegativo = puntos.some((p) => p.saldo < 0 || (conPesimista && (p.pesimista ?? 0) < 0));
  const anchoBarra = Math.max(4, Math.min(24, paso * 0.42));
  const ultimo = puntos[n - 1];
  const yFinBase = y(ultimo.saldo);
  const yFinPes = conPesimista ? y(ultimo.pesimista ?? ultimo.saldo) : 0;
  const etiquetaPes = conPesimista && Math.abs(yFinBase - yFinPes) >= 16;
  const cadaCuanto = estrecho ? 4 : compacto ? 3 : 2;

  function indiceDesde(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * ancho;
    return Math.max(0, Math.min(n - 1, Math.round((px - x(0)) / paso)));
  }

  function teclado(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const d = e.key === "ArrowRight" ? 1 : -1;
      setActivo((a) => Math.max(0, Math.min(n - 1, (a ?? (d > 0 ? -1 : n)) + d)));
    } else if (e.key === "Escape") {
      setActivo(null);
    }
  }

  const p = activo !== null ? puntos[activo] : null;
  const xActivo = activo !== null ? x(activo) : 0;
  const voltear = xActivo > ancho - 240;

  return (
    <figure className="w-full">
      <div ref={contenedor} className="relative w-full">
        <svg
          width={ancho}
          height={alto}
          viewBox={`0 0 ${ancho} ${alto}`}
          className="focus-visible:ring-ring block max-w-full touch-pan-y rounded-md outline-none select-none focus-visible:ring-2"
          role="img"
          aria-label={`Saldo proyectado: hoy ${puntos[0].saldoTexto}, en 90 días ${ultimo.saldoTexto}${
            conPesimista ? ` (pesimista ${ultimo.pesimistaTexto})` : ""
          }. Usa las flechas para recorrer las semanas.`}
          tabIndex={0}
          onPointerMove={(e) => setActivo(indiceDesde(e))}
          onPointerDown={(e) => setActivo(indiceDesde(e))}
          onPointerLeave={() => setActivo(null)}
          onKeyDown={teclado}
          onBlur={() => setActivo(null)}
        >
          {/* Zona de saldo bajo cero (solo si alguna línea de saldo cruza el $0) */}
          {hayNegativo && (
            <>
              <rect x={izq} y={y0} width={anchoPlot} height={y(min) - y0} fill="var(--grafico-negativo)" opacity={0.08} />
              <text x={izq + 8} y={y(min) - 8} fill="var(--grafico-negativo)" fontSize={11} fontWeight={500}>
                Saldo bajo cero
              </text>
            </>
          )}

          {/* Grilla y eje */}
          {ticks.map((t) => (
            <g key={t.valor}>
              {t.valor !== 0 && (
                <line
                  x1={izq}
                  x2={ancho - der}
                  y1={y(t.valor)}
                  y2={y(t.valor)}
                  stroke="var(--grafico-grilla)"
                  strokeWidth={1}
                  shapeRendering="crispEdges"
                />
              )}
              <text x={izq - 10} y={y(t.valor)} dy="0.32em" textAnchor="end" fill="var(--grafico-texto)" fontSize={11} className="cifras">
                {t.texto}
              </text>
            </g>
          ))}

          {/* Barras de la semana: cobros hacia arriba, salidas hacia abajo */}
          {puntos.map((pt, i) => {
            if (i === 0) return null;
            const bx = x(i) - anchoBarra / 2;
            return (
              <g key={i} opacity={activo === null || activo === i ? 0.9 : 0.4}>
                {pt.entra > 0 && <path d={barra(bx, y0 - 1, anchoBarra, y0 - y(pt.entra), "arriba")} fill="var(--grafico-entra)" />}
                {pt.sale > 0 && <path d={barra(bx, y0 + 1, anchoBarra, y(-pt.sale) - y0, "abajo")} fill="var(--grafico-sale)" />}
              </g>
            );
          })}

          {/* Umbral $0 */}
          <line x1={izq} x2={ancho - der} y1={y0} y2={y0} stroke="var(--grafico-eje)" strokeWidth={1} shapeRendering="crispEdges" />

          {/* Saldo acumulado: pesimista debajo, base encima */}
          {conPesimista && (
            <path
              d={lineaPes}
              fill="none"
              stroke="var(--grafico-pesimista)"
              strokeWidth={2}
              strokeDasharray="6 4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          <path d={lineaBase} fill="none" stroke="var(--grafico-saldo)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {puntos.map((pt, i) =>
            pt.saldo < 0 ? (
              <circle key={i} cx={x(i)} cy={y(pt.saldo)} r={4} fill="var(--grafico-negativo)" stroke="var(--grafico-superficie)" strokeWidth={2} />
            ) : null,
          )}
          {conPesimista && (
            <circle cx={x(n - 1)} cy={yFinPes} r={4} fill="var(--grafico-pesimista)" stroke="var(--grafico-superficie)" strokeWidth={2} />
          )}
          <circle cx={x(n - 1)} cy={yFinBase} r={4.5} fill="var(--grafico-saldo)" stroke="var(--grafico-superficie)" strokeWidth={2} />
          {!estrecho && (
            <>
              <text x={x(n - 1) + 10} y={yFinBase} dy="0.32em" fill="currentColor" fontSize={12} fontWeight={600}>
                {ultimo.saldoCorto}
              </text>
              {etiquetaPes && (
                <text x={x(n - 1) + 10} y={yFinPes} dy="0.32em" fill="var(--grafico-texto)" fontSize={11}>
                  {ultimo.pesimistaCorto}
                </text>
              )}
            </>
          )}

          {/* Eje X */}
          {puntos.map((pt, i) =>
            (i % cadaCuanto === 0 && n - 1 - i >= cadaCuanto) || i === n - 1 ? (
              <text
                key={i}
                x={x(i)}
                y={alto - 8}
                textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
                fill="var(--grafico-texto)"
                fontSize={11}
              >
                {pt.eje}
              </text>
            ) : null,
          )}

          {/* Cruz que sigue al cursor */}
          {activo !== null && (
            <g pointerEvents="none">
              <line
                x1={xActivo}
                x2={xActivo}
                y1={arriba}
                y2={arriba + altoPlot}
                stroke="var(--grafico-texto)"
                strokeOpacity={0.5}
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              {conPesimista && puntos[activo].pesimista !== null && (
                <circle cx={xActivo} cy={y(puntos[activo].pesimista!)} r={4.5} fill="var(--grafico-pesimista)" stroke="var(--grafico-superficie)" strokeWidth={2} />
              )}
              <circle
                cx={xActivo}
                cy={y(puntos[activo].saldo)}
                r={5}
                fill={puntos[activo].saldo < 0 ? "var(--grafico-negativo)" : "var(--grafico-saldo)"}
                stroke="var(--grafico-superficie)"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>

        {p && (
          <div
            className="bg-popover text-popover-foreground pointer-events-none absolute top-2 z-10 w-56 rounded-lg border px-3 py-2.5 text-xs shadow-lg"
            style={voltear ? { right: ancho - xActivo + 12 } : { left: xActivo + 12 }}
            role="status"
          >
            <div className="text-muted-foreground mb-1.5">
              <span className="text-foreground font-medium">{p.etiqueta}</span> · {p.rango}
            </div>
            <FilaTooltip color="var(--grafico-saldo)" valor={p.saldoTexto} nombre={activo === 0 ? "Saldo hoy" : "Saldo base"} linea negativo={p.saldo < 0} />
            {conPesimista && activo !== 0 && (
              <FilaTooltip color="var(--grafico-pesimista)" valor={p.pesimistaTexto} nombre="Pesimista" linea punteada negativo={(p.pesimista ?? 0) < 0} />
            )}
            {activo !== 0 && (
              <>
                <FilaTooltip color="var(--grafico-entra)" valor={p.entraTexto} nombre="Cobros" />
                <FilaTooltip color="var(--grafico-sale)" valor={p.saleTexto} nombre="Pagos y gastos" />
              </>
            )}
          </div>
        )}
      </div>

      <figcaption className="text-muted-foreground mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs">
        <Leyenda tipo="linea" color="var(--grafico-saldo)">Saldo acumulado{conPesimista ? " (base)" : ""}</Leyenda>
        {conPesimista && (
          <Leyenda tipo="punteada" color="var(--grafico-pesimista)">
            Escenario pesimista
          </Leyenda>
        )}
        <Leyenda tipo="barra" color="var(--grafico-entra)">Cobros de la semana</Leyenda>
        <Leyenda tipo="barra" color="var(--grafico-sale)">Pagos y gastos fijos</Leyenda>
      </figcaption>
    </figure>
  );
}

function Leyenda({ tipo, color, children }: { tipo: "linea" | "punteada" | "barra"; color: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      {tipo === "barra" ? (
        <span className="inline-block size-2.5 rounded-[3px]" style={{ background: color }} />
      ) : (
        <svg width="18" height="4" aria-hidden="true">
          <line x1="1" x2="17" y1="2" y2="2" stroke={color} strokeWidth="2" strokeLinecap="round" strokeDasharray={tipo === "punteada" ? "4 3" : undefined} />
        </svg>
      )}
      {children}
    </span>
  );
}

function FilaTooltip({
  color,
  valor,
  nombre,
  linea = false,
  punteada = false,
  negativo = false,
}: {
  color: string;
  valor: string;
  nombre: string;
  linea?: boolean;
  punteada?: boolean;
  negativo?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      {linea ? (
        <svg width="12" height="4" aria-hidden="true">
          <line x1="1" x2="11" y1="2" y2="2" stroke={color} strokeWidth="2" strokeDasharray={punteada ? "3 2" : undefined} />
        </svg>
      ) : (
        <span className="h-2 w-3 rounded-[2px]" style={{ background: color }} aria-hidden="true" />
      )}
      <span className={negativo ? "cifras text-negativo font-semibold" : "cifras font-semibold"}>{valor}</span>
      <span className="text-muted-foreground ml-auto">{nombre}</span>
    </div>
  );
}

/** Barra con la punta redondeada (4 px) y la base recta, hacia arriba o hacia abajo. */
function barra(x: number, base: number, w: number, h: number, hacia: "arriba" | "abajo") {
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  if (hacia === "arriba") {
    const top = base - h;
    return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
  }
  const bot = base + h;
  return `M${x},${base} V${bot - r} Q${x},${bot} ${x + r},${bot} H${x + w - r} Q${x + w},${bot} ${x + w},${bot - r} V${base} Z`;
}
