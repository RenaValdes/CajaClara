import type { ReactNode } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatearCLP } from "@/lib/dinero";
import { cn } from "@/lib/utils";

/** Tarjeta con un monto grande: los KPI de cada pantalla. */
export function Cifra({
  titulo,
  monto,
  detalle,
  tono = "normal",
  icono,
  children,
}: {
  titulo: string;
  monto: number | null;
  detalle?: ReactNode;
  tono?: "normal" | "positivo" | "negativo" | "atencion";
  icono?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card className="gap-3 py-5">
      <CardHeader className="px-5">
        <CardDescription className="flex items-center gap-2">
          {icono}
          {titulo}
        </CardDescription>
        <CardTitle
          className={cn(
            "font-mono text-2xl tabular-nums tracking-tight",
            tono === "positivo" && "text-emerald-700 dark:text-emerald-400",
            tono === "negativo" && "text-destructive",
            tono === "atencion" && "text-amber-700 dark:text-amber-400",
          )}
        >
          {monto === null ? "—" : formatearCLP(monto)}
        </CardTitle>
      </CardHeader>
      {(detalle || children) && (
        <CardContent className="text-muted-foreground px-5 text-xs">
          {detalle}
          {children}
        </CardContent>
      )}
    </Card>
  );
}
