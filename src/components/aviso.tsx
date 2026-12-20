import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const TONOS = {
  peligro: {
    clase: "border-red-200 bg-red-50 text-red-900 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-100",
    hover: "hover:bg-red-100/70 dark:hover:bg-red-950/80",
    icono: TriangleAlert,
    iconoClase: "text-red-600 dark:text-red-400",
  },
  aviso: {
    clase: "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-100",
    hover: "hover:bg-amber-100/70 dark:hover:bg-amber-950/70",
    icono: TriangleAlert,
    iconoClase: "text-amber-600 dark:text-amber-400",
  },
  info: {
    clase: "border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-900/70 dark:bg-sky-950/40 dark:text-sky-100",
    hover: "hover:bg-sky-100/70 dark:hover:bg-sky-950/70",
    icono: Info,
    iconoClase: "text-sky-600 dark:text-sky-400",
  },
  bien: {
    clase: "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-100",
    hover: "hover:bg-emerald-100/70 dark:hover:bg-emerald-950/70",
    icono: CircleCheck,
    iconoClase: "text-emerald-600 dark:text-emerald-400",
  },
} as const;

/** Franja de alerta con ícono. Si trae `href`, toda la franja es un enlace. */
export function Aviso({
  tono,
  href,
  accion,
  children,
}: {
  tono: keyof typeof TONOS;
  href?: string;
  accion?: string;
  children: ReactNode;
}) {
  const t = TONOS[tono];
  const Icono = t.icono;
  const contenido = (
    <>
      <Icono className={cn("mt-0.5 size-4 shrink-0", t.iconoClase)} />
      <span className="flex-1">{children}</span>
      {href && accion && <span className="shrink-0 font-medium underline-offset-4 group-hover:underline">{accion} →</span>}
    </>
  );
  const clase = cn("group flex items-start gap-3 rounded-lg border px-4 py-3 text-sm transition-colors", t.clase);
  return href ? (
    <Link href={href} className={cn(clase, t.hover)}>
      {contenido}
    </Link>
  ) : (
    <div role="status" className={clase}>
      {contenido}
    </div>
  );
}
