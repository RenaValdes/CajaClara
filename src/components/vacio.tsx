import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Estado vacío: ícono, qué falta y qué hacer para llenarlo. */
export function Vacio({
  icono: Icono,
  titulo,
  children,
  accion,
  className,
}: {
  icono: LucideIcon;
  titulo: string;
  children?: ReactNode;
  accion?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center",
        className,
      )}
    >
      <span className="bg-secondary text-primary flex size-11 items-center justify-center rounded-full">
        <Icono className="size-5" />
      </span>
      <div className="space-y-1">
        <p className="font-medium">{titulo}</p>
        {children && <p className="text-muted-foreground mx-auto max-w-sm text-sm">{children}</p>}
      </div>
      {accion}
    </div>
  );
}
