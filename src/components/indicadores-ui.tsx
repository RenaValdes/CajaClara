import { formatearCLPCorto } from "@/lib/dinero";
import { cn } from "@/lib/utils";

/**
 * Mini tendencia (12 semanas) para las tarjetas: línea fina en un tono
 * apagado y el último punto en el color de acento. Es un apoyo visual; la
 * cifra y su variación van siempre en texto al lado.
 */
export function Sparkline({
  valores,
  etiqueta,
  destacada = false,
  className,
}: {
  valores: number[];
  etiqueta: string;
  destacada?: boolean;
  className?: string;
}) {
  if (valores.length < 2) return null;
  const W = 76;
  const H = 32;
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const y = (v: number) => (max === min ? H / 2 : 3 + (1 - (v - min) / (max - min)) * (H - 6));
  const x = (i: number) => 2 + (i * (W - 6)) / (valores.length - 1);
  const d = valores.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ult = valores.length - 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className={cn("shrink-0 overflow-visible", className)} role="img" aria-label={etiqueta}>
      <path
        d={d}
        fill="none"
        stroke={destacada ? "rgba(255,255,255,0.45)" : "var(--grafico-eje)"}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle
        cx={x(ult)}
        cy={y(valores[ult])}
        r={3}
        fill={destacada ? "#7ee8d8" : "var(--grafico-saldo)"}
        stroke={destacada ? "#163d6b" : "var(--grafico-superficie)"}
        strokeWidth={1.5}
      />
    </svg>
  );
}

type Formato = "clp" | "dias" | "pct" | "veces";

function formatearDelta(delta: number, formato: Formato) {
  const a = Math.abs(delta);
  if (formato === "clp") return formatearCLPCorto(a);
  if (formato === "dias") return `${Math.round(a)} ${Math.round(a) === 1 ? "día" : "días"}`;
  if (formato === "pct") return `${a.toLocaleString("es-CL", { maximumFractionDigits: 1 })} pp`;
  return a.toLocaleString("es-CL", { maximumFractionDigits: 2 });
}

/**
 * Variación contra un período anterior: flecha ▲▼, cuánto y contra qué.
 * El color dice si el cambio es bueno o malo (`mejorSi`), y la flecha y el
 * texto lo dicen también, para no depender solo del color.
 */
export function Variacion({
  actual,
  anterior,
  formato,
  mejorSi,
  contra = "vs hace 30 días",
  destacada = false,
}: {
  actual: number | null;
  anterior: number | null;
  formato: Formato;
  mejorSi: "sube" | "baja" | "neutro";
  contra?: string;
  destacada?: boolean;
}) {
  if (actual === null || anterior === null) {
    return <span className={destacada ? "text-white/60" : "text-muted-foreground"}>Sin dato para comparar</span>;
  }
  const delta = actual - anterior;
  const sube = delta > 0;
  const igual = Math.abs(delta) < (formato === "veces" ? 0.005 : formato === "pct" ? 0.05 : 0.5);
  const bueno = mejorSi === "neutro" || igual ? null : (mejorSi === "sube") === sube;
  const color = destacada
    ? bueno === null
      ? "text-white/80"
      : bueno
        ? "text-emerald-300"
        : "text-red-300"
    : bueno === null
      ? "text-muted-foreground"
      : bueno
        ? "text-positivo"
        : "text-negativo";
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <span className={cn("font-semibold whitespace-nowrap", color)}>
        <span aria-hidden="true">{igual ? "＝" : sube ? "▲" : "▼"}</span>{" "}
        <span className="sr-only">{igual ? "Sin cambio" : sube ? "Sube" : "Baja"}</span>
        {igual ? "Sin cambio" : formatearDelta(delta, formato)}
      </span>
      <span className={destacada ? "text-white/60" : "text-muted-foreground"}>{contra}</span>
    </span>
  );
}

const COLORES_TRAMO = [
  { fondo: "var(--estado-bien)", texto: "#ffffff" },
  { fondo: "var(--estado-aviso)", texto: "#0b0b0b" },
  { fondo: "var(--estado-serio)", texto: "#0b0b0b" },
  { fondo: "var(--estado-critico)", texto: "#ffffff" },
];

/**
 * Barra apilada por tramo de antigüedad (al día, 1–30, 31–60, +60): el ancho
 * es la parte del total y el % va dentro si cabe. La leyenda nombra los tramos
 * con su monto; al pasar el cursor se ve el detalle.
 */
export function BarraAntiguedad({
  tramos,
  total,
  sinLeyenda = false,
}: {
  tramos: { etiqueta: string; monto: number; montoTexto: string; cantidad: number }[];
  total: number;
  /** Cuando la pantalla ya lista los tramos al lado, con su color. */
  sinLeyenda?: boolean;
}) {
  if (total <= 0) return null;
  return (
    <div className="space-y-3">
      <div className="flex h-7 w-full gap-0.5" role="list" aria-label="Distribución por antigüedad">
        {tramos.map((t, i) => {
          const pct = (t.monto / total) * 100;
          if (t.monto <= 0) return null;
          return (
            <div
              key={t.etiqueta}
              role="listitem"
              tabIndex={0}
              title={`${t.etiqueta}: ${t.montoTexto} (${Math.round(pct)}%, ${t.cantidad} doc.)`}
              aria-label={`${t.etiqueta}: ${t.montoTexto}, ${Math.round(pct)}% del total`}
              className="focus-visible:ring-ring flex min-w-0 items-center overflow-hidden rounded px-2 text-xs font-semibold outline-none hover:brightness-110 focus-visible:ring-2"
              style={{ width: `${pct}%`, background: COLORES_TRAMO[i].fondo, color: COLORES_TRAMO[i].texto }}
            >
              {pct >= 9 ? `${Math.round(pct)}%` : ""}
            </div>
          );
        })}
      </div>
      {!sinLeyenda && (<ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
        {tramos.map((t, i) => (
          <li key={t.etiqueta} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: COLORES_TRAMO[i].fondo }} aria-hidden="true" />
            <span className="text-muted-foreground">{t.etiqueta}</span>
            <span className="cifras font-medium">{t.montoTexto}</span>
          </li>
        ))}
      </ul>)}
    </div>
  );
}
