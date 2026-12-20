import type { ReactNode } from "react";

import { Sparkline } from "@/components/indicadores-ui";
import { formatearCLP } from "@/lib/dinero";
import { cn } from "@/lib/utils";

const ACENTOS = {
  azul: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  verde: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  naranjo: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  gris: "bg-secondary text-muted-foreground",
} as const;

/**
 * Tarjeta con un monto grande: los indicadores de cada pantalla.
 * `destacada` la pinta en azul marino: úsala en una sola tarjeta por pantalla.
 */
export function Cifra({
  titulo,
  monto,
  detalle,
  tono = "normal",
  icono,
  acento = "gris",
  destacada = false,
  tendencia,
  valor,
  children,
}: {
  titulo: string;
  monto: number | null;
  detalle?: ReactNode;
  tono?: "normal" | "positivo" | "negativo" | "atencion";
  icono?: ReactNode;
  acento?: keyof typeof ACENTOS;
  destacada?: boolean;
  /** Mini tendencia de 12 semanas, a la derecha del monto. */
  tendencia?: { valores: number[]; etiqueta: string } | null;
  /** Para indicadores que no son montos (días, %, veces): reemplaza al monto. */
  valor?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative flex flex-col gap-3 overflow-hidden rounded-xl border p-5 shadow-xs",
        destacada
          ? "border-transparent bg-gradient-to-br from-[#163d6b] to-[#0f2740] text-white dark:from-[#1b4a80] dark:to-[#11263f]"
          : "bg-card text-card-foreground",
      )}
    >
      <div className="flex items-center gap-2.5">
        {icono && (
          <span
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4",
              destacada ? "bg-white/12 text-[#7ee8d8]" : ACENTOS[acento],
            )}
          >
            {icono}
          </span>
        )}
        <span className={cn("text-sm font-medium", destacada ? "text-white/80" : "text-muted-foreground")}>
          {titulo}
        </span>
        {tendencia && (
          <Sparkline valores={tendencia.valores} etiqueta={tendencia.etiqueta} destacada={destacada} className="ml-auto" />
        )}
      </div>
      <div
          className={cn(
            "text-[1.75rem] leading-none font-semibold tracking-tight",
            tono === "negativo" && (destacada ? "text-red-300" : "text-negativo"),
            tono === "atencion" && !destacada && "text-atencion",
          )}
        >
          {valor ?? (monto === null ? "—" : formatearCLP(monto))}
      </div>
      {(detalle || children) && (
        <div className={cn("text-xs", destacada ? "text-white/70" : "text-muted-foreground")}>
          {detalle}
          {children}
        </div>
      )}
    </div>
  );
}

/** Barra fina que muestra qué parte de un total está vencida. */
export function BarraVencido({ vencido, total, etiqueta }: { vencido: number; total: number; etiqueta: string }) {
  const pct = total > 0 ? Math.min(100, (vencido / total) * 100) : 0;
  return (
    <div className="mt-1 space-y-1.5">
      <div
        className="bg-muted flex h-1.5 overflow-hidden rounded-full"
        role="img"
        aria-label={`${Math.round(pct)}% ${etiqueta}`}
      >
        <div className="bg-estado-critico h-full rounded-full" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
