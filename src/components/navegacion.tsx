"use client";

import {
  CalendarClock,
  GitCompare,
  HandCoins,
  LayoutDashboard,
  Receipt,
  TrendingUp,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const SECCIONES = [
  { ruta: "", etiqueta: "Inicio", icono: LayoutDashboard },
  { ruta: "/cobrar", etiqueta: "Por cobrar", icono: HandCoins },
  { ruta: "/pagar", etiqueta: "Por pagar", icono: Receipt },
  { ruta: "/conciliacion", etiqueta: "Conciliación", icono: GitCompare },
  { ruta: "/flujo", etiqueta: "Flujo 90 días", icono: TrendingUp },
  { ruta: "/gastos", etiqueta: "Gastos fijos", icono: CalendarClock },
  { ruta: "/importar", etiqueta: "Importar", icono: Upload },
];

/** Menú de secciones de una empresa. `horizontal` es la versión para celular. */
export function Navegacion({ horizontal = false }: { horizontal?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const base = `/empresas/${id}`;

  return (
    <nav
      aria-label="Secciones"
      className={cn(horizontal ? "flex gap-1 overflow-x-auto" : "flex flex-col gap-1")}
    >
      {SECCIONES.map(({ ruta, etiqueta, icono: Icono }) => {
        const href = base + ruta;
        const activa = ruta === "" ? pathname === base : pathname.startsWith(href);
        return (
          <Link
            key={ruta}
            href={href}
            aria-current={activa ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              activa
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icono className="size-4" />
            {etiqueta}
          </Link>
        );
      })}
    </nav>
  );
}
