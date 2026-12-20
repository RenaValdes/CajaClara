"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export type PuntoFlujo = {
  etiqueta: string; // "Hoy" o "Semana 3"
  rango: string; // fechas de la semana, ya formateadas
  eje: string; // fecha corta para el eje X
  saldo: number;
  saldoTexto: string;
  saldoCorto: string;
  entra: number;
  sale: number;
  entraTexto: string;
  saleTexto: string;
};

/**
 * Dibujo del flujo (SVG puro). Colores de la paleta validada para daltonismo
 * en globals.css (--grafico-*): saldo en azul, cobros en verde azulado y
 * salidas en naranjo. Línea de 2 px, barras de máximo 24 px con la punta
 * redondeada, grilla fina y una cruz que sigue al cursor o al teclado.
 * Los montos exactos de cada semana también están en la tabla de Flujo 90 días.
 */
export function GraficoFlujoInteractivo({
  puntos,
  ticksSaldo,
  topeFlujo,
  topeFlujoTexto,
  compacto,
}: {
  puntos: PuntoFlujo[];
  ticksSaldo: { valor: number; texto: string }[];
  topeFlujo: number;
  topeFlujoTexto: string;
  compacto: boolean;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(760);
  const [activo, setActivo] = useState<number | null>(null);

  useEffect(() => {
    const el = contenedor.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setAncho(Math.max(320, Math.round(e.contentRect.width))));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // --- Geometría ---
  const izq = 60;
  const der = 80;
  const arriba = 14;
  const altoSaldo = compacto ? 190 : 250;
  const sep = compacto ? 0 : 36;
  const altoBarras = compacto ? 0 : 150;
  const altoEje = 26;
  const alto = arriba + altoSaldo + sep + altoBarras + altoEje;
  const anchoPlot = ancho - izq - der;
  const n = puntos.length;
  const paso = anchoPlot / (n - 1);
  const x = (i: number) => izq + i * paso;

  const min = ticksSaldo[0].valor;
  const max = ticksSaldo[ticksSaldo.length - 1].valor;
  const y = (v: number) => arriba + (1 - (v - min) / (max - min || 1)) * altoSaldo;
  const y0 = y(0);

  const linea = puntos.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.saldo).toFixed(1)}`).join(" ");
  const area = `${linea} L${x(n - 1).toFixed(1)},${y0.toFixed(1)} L${x(0).toFixed(1)},${y0.toFixed(1)} Z`;

  // Panel de barras: cobros hacia arriba, salidas hacia abajo, desde una línea base común.
  const baseBarras = arriba + altoSaldo + sep + altoBarras / 2;
  const mitad = altoBarras / 2 - 6;
  const altoBarra = (v: number) => (v / topeFlujo) * mitad;
  const anchoBarra = Math.min(24, paso * 0.5);

  const ultimo = puntos[n - 1];
  const cadaCuanto = ancho < 560 ? 4 : compacto ? 3 : 2;

  function indiceDesde(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    return Math.max(0, Math.min(n - 1, Math.round((px - izq) / paso)));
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
  const tooltipIzq = activo !== null ? x(activo) : 0;
  const voltear = tooltipIzq > ancho - 220;

  return (
    <figure className="w-full">
      <div ref={contenedor} className="relative w-full">
        <svg
          width={ancho}
          height={alto}
          viewBox={`0 0 ${ancho} ${alto}`}
          className="block max-w-full touch-pan-y outline-none select-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          role="img"
          aria-label={`Saldo proyectado: hoy ${puntos[0].saldoTexto}, en 90 días ${ultimo.saldoTexto}. Usa las flechas para recorrer las semanas.`}
          tabIndex={0}
          onPointerMove={(e) => setActivo(indiceDesde(e))}
          onPointerDown={(e) => setActivo(indiceDesde(e))}
          onPointerLeave={() => setActivo(null)}
          onKeyDown={teclado}
          onBlur={() => setActivo(null)}
        >
          {/* Grilla y eje del saldo */}
          {ticksSaldo.map((t) => (
            <g key={t.valor}>
              <line
                x1={izq}
                x2={ancho - der}
                y1={y(t.valor)}
                y2={y(t.valor)}
                stroke={t.valor === 0 ? "var(--grafico-eje)" : "var(--grafico-grilla)"}
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              <text
                x={izq - 10}
                y={y(t.valor)}
                dy="0.32em"
                textAnchor="end"
                fill="var(--grafico-texto)"
                fontSize={11}
                className="cifras"
              >
                {t.texto}
              </text>
            </g>
          ))}

          {/* Zona bajo cero */}
          {min < 0 && (
            <>
              <rect x={izq} y={y0} width={anchoPlot} height={y(min) - y0} fill="var(--grafico-negativo)" opacity={0.07} />
              <text x={izq + 8} y={y(min) - 8} fill="var(--grafico-texto)" fontSize={11}>
                Caja negativa
              </text>
            </>
          )}

          {/* Saldo */}
          <path d={area} fill="var(--grafico-saldo)" opacity={0.1} />
          <path d={linea} fill="none" stroke="var(--grafico-saldo)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {puntos.map((pt, i) =>
            pt.saldo < 0 ? (
              <circle key={i} cx={x(i)} cy={y(pt.saldo)} r={4} fill="var(--grafico-negativo)" stroke="var(--grafico-superficie)" strokeWidth={2} />
            ) : null,
          )}
          <circle cx={x(n - 1)} cy={y(ultimo.saldo)} r={4.5} fill="var(--grafico-saldo)" stroke="var(--grafico-superficie)" strokeWidth={2} />
          <text x={x(n - 1) + 10} y={y(ultimo.saldo)} dy="0.32em" fill="currentColor" fontSize={12} fontWeight={600}>
            {ultimo.saldoCorto}
          </text>

          {/* Entradas y salidas por semana */}
          {!compacto && (
            <g>
              <text x={izq - 10} y={baseBarras - mitad + 4} textAnchor="end" fill="var(--grafico-texto)" fontSize={11}>
                Entra
              </text>
              <text x={izq - 10} y={baseBarras + mitad} textAnchor="end" fill="var(--grafico-texto)" fontSize={11}>
                Sale
              </text>
              <text x={ancho - der + 8} y={baseBarras - mitad + 4} fill="var(--grafico-texto)" fontSize={10} className="cifras">
                {topeFlujoTexto}
              </text>
              {puntos.map((pt, i) => {
                if (i === 0) return null;
                const cx = x(i) - anchoBarra / 2;
                return (
                  <g key={i} opacity={activo === null || activo === i ? 1 : 0.45}>
                    {pt.entra > 0 && (
                      <path d={barra(cx, baseBarras - 1, anchoBarra, altoBarra(pt.entra), "arriba")} fill="var(--grafico-entra)" />
                    )}
                    {pt.sale > 0 && (
                      <path d={barra(cx, baseBarras + 1, anchoBarra, altoBarra(pt.sale), "abajo")} fill="var(--grafico-sale)" />
                    )}
                  </g>
                );
              })}
              <line
                x1={izq}
                x2={ancho - der}
                y1={baseBarras}
                y2={baseBarras}
                stroke="var(--grafico-eje)"
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
            </g>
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
                {i === 0 ? "Hoy" : pt.eje}
              </text>
            ) : null,
          )}

          {/* Cruz que sigue al cursor */}
          {activo !== null && (
            <g pointerEvents="none">
              <line
                x1={x(activo)}
                x2={x(activo)}
                y1={arriba}
                y2={alto - altoEje}
                stroke="var(--grafico-texto)"
                strokeOpacity={0.5}
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              <circle
                cx={x(activo)}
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
            className="bg-popover text-popover-foreground pointer-events-none absolute top-2 z-10 w-52 rounded-lg border px-3 py-2.5 text-xs shadow-lg"
            style={voltear ? { right: ancho - tooltipIzq + 12 } : { left: tooltipIzq + 12 }}
            role="status"
          >
            <div className="text-muted-foreground mb-1.5">
              <span className="text-foreground font-medium">{p.etiqueta}</span> · {p.rango}
            </div>
            <FilaTooltip color="var(--grafico-saldo)" valor={p.saldoTexto} nombre={activo === 0 ? "Saldo hoy" : "Saldo al cierre"} linea />
            {activo !== 0 && (
              <>
                <FilaTooltip color="var(--grafico-entra)" valor={p.entraTexto} nombre="Cobros" />
                <FilaTooltip color="var(--grafico-sale)" valor={p.saleTexto} nombre="Pagos y gastos" />
              </>
            )}
          </div>
        )}
      </div>

      {!compacto && (
        <figcaption className="text-muted-foreground mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs">
          <span className="flex items-center gap-2">
            <span className="inline-block h-0.5 w-4 rounded-full" style={{ background: "var(--grafico-saldo)" }} />
            Saldo al cierre de cada semana
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block size-2.5 rounded-[3px]" style={{ background: "var(--grafico-entra)" }} />
            Cobros a clientes
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block size-2.5 rounded-[3px]" style={{ background: "var(--grafico-sale)" }} />
            Pagos a proveedores y gastos fijos
          </span>
        </figcaption>
      )}
    </figure>
  );
}

function FilaTooltip({ color, valor, nombre, linea = false }: { color: string; valor: string; nombre: string; linea?: boolean }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span
        className={linea ? "h-0.5 w-3 rounded-full" : "h-2 w-3 rounded-[2px]"}
        style={{ background: color }}
        aria-hidden="true"
      />
      <span className="cifras font-semibold">{valor}</span>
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
