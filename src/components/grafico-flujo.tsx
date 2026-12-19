import { formatearCLPCorto } from "@/lib/dinero";
import { fechaCorta } from "@/lib/fechas";
import type { Semana } from "@/lib/flujo";

/**
 * Gráfico del flujo a 13 semanas, en SVG puro (sin librerías):
 * arriba, el saldo proyectado al cierre de cada semana; abajo, lo que entra
 * (cobros) y lo que sale (proveedores + gastos fijos) cada semana.
 */
export function GraficoFlujo({
  semanas,
  saldoInicial,
  compacto = false,
}: {
  semanas: Semana[];
  saldoInicial: number;
  compacto?: boolean;
}) {
  const W = 760;
  const izq = 64;
  const der = 12;
  const altoSaldo = compacto ? 150 : 200;
  const altoBarras = compacto ? 0 : 120;
  const sep = compacto ? 0 : 28;
  const H = altoSaldo + sep + altoBarras + 28;
  const ancho = (W - izq - der) / semanas.length;

  // --- Panel del saldo ---
  const saldos = [saldoInicial, ...semanas.map((s) => s.saldoFinal)];
  let min = Math.min(0, ...saldos);
  let max = Math.max(0, ...saldos);
  if (max === min) max = min + 1;
  const pad = (max - min) * 0.1;
  min -= min < 0 ? pad : 0;
  max += pad;
  const ySaldo = (v: number) => 8 + (1 - (v - min) / (max - min)) * (altoSaldo - 16);
  const xPunto = (i: number) => izq + i * ancho; // i = 0 es hoy; i = k es el cierre de la semana k
  const puntos = saldos.map((v, i) => `${xPunto(i)},${ySaldo(v)}`).join(" ");
  const area = `${xPunto(0)},${ySaldo(0)} ${puntos} ${xPunto(saldos.length - 1)},${ySaldo(0)}`;
  const ticks = [max, (max + min) / 2, min].map((v) => Math.round(v));
  const hayNegativo = saldos.some((v) => v < 0);

  // --- Panel de barras ---
  const yBase = altoSaldo + sep;
  const maxFlujo = Math.max(1, ...semanas.map((s) => Math.max(s.cobros, s.pagos + s.gastos)));
  const mitad = altoBarras / 2;
  const alto = (v: number) => (v / maxFlujo) * (mitad - 4);

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Saldo proyectado por semana">
        {/* Ejes del saldo */}
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={izq} x2={W - der} y1={ySaldo(t)} y2={ySaldo(t)} className="stroke-border" strokeDasharray="2 4" />
            <text x={izq - 8} y={ySaldo(t) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {formatearCLPCorto(t)}
            </text>
          </g>
        ))}
        {min < 0 && (
          <line
            x1={izq}
            x2={W - der}
            y1={ySaldo(0)}
            y2={ySaldo(0)}
            className="stroke-destructive"
            strokeWidth={1}
          />
        )}
        <polygon points={area} className={hayNegativo ? "fill-destructive/10" : "fill-emerald-500/10"} />
        <polyline points={puntos} fill="none" className="stroke-primary" strokeWidth={2.5} strokeLinejoin="round" />
        {saldos.map((v, i) => (
          <circle
            key={i}
            cx={xPunto(i)}
            cy={ySaldo(v)}
            r={3.5}
            className={v < 0 ? "fill-destructive" : "fill-primary"}
          >
            <title>
              {i === 0 ? "Hoy" : `Cierre semana ${i} (${fechaCorta(semanas[i - 1].fin)})`}: {formatearCLPCorto(v)}
            </title>
          </circle>
        ))}

        {/* Barras de entradas y salidas */}
        {!compacto && (
          <>
            <line x1={izq} x2={W - der} y1={yBase + mitad} y2={yBase + mitad} className="stroke-border" />
            <text x={izq - 8} y={yBase + 12} textAnchor="end" className="fill-emerald-700 text-[11px] dark:fill-emerald-400">
              Entra
            </text>
            <text x={izq - 8} y={yBase + altoBarras - 4} textAnchor="end" className="fill-destructive text-[11px]">
              Sale
            </text>
            {semanas.map((s, i) => {
              const x = izq + i * ancho + ancho * 0.2;
              const w = ancho * 0.6;
              const sale = s.pagos + s.gastos;
              return (
                <g key={s.numero}>
                  <rect x={x} y={yBase + mitad - alto(s.cobros)} width={w} height={alto(s.cobros)} rx={2} className="fill-emerald-500">
                    <title>Semana {s.numero}: cobros {formatearCLPCorto(s.cobros)}</title>
                  </rect>
                  <rect x={x} y={yBase + mitad} width={w} height={alto(sale)} rx={2} className="fill-rose-500">
                    <title>
                      Semana {s.numero}: proveedores {formatearCLPCorto(s.pagos)} + gastos fijos {formatearCLPCorto(s.gastos)}
                    </title>
                  </rect>
                </g>
              );
            })}
          </>
        )}

        {/* Fechas */}
        {semanas.map((s, i) =>
          i % (compacto ? 3 : 2) === 0 ? (
            <text
              key={s.numero}
              x={izq + i * ancho + ancho / 2}
              y={H - 8}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {fechaCorta(s.inicio)}
            </text>
          ) : null,
        )}
      </svg>
      {!compacto && (
        <figcaption className="text-muted-foreground mt-2 flex flex-wrap gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="bg-primary inline-block h-0.5 w-4" /> Saldo al cierre de cada semana
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-sm bg-emerald-500" /> Cobros a clientes
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-2.5 rounded-sm bg-rose-500" /> Pagos a proveedores y gastos fijos
          </span>
        </figcaption>
      )}
    </figure>
  );
}
