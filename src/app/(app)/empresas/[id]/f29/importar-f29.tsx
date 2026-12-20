"use client";

import { Download } from "lucide-react";
import { useActionState } from "react";

import { importarF29, type EstadoImportarF29 } from "@/acciones/f29";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { nombrePeriodo } from "@/lib/cuadre-f29";

export function ImportarF29({ empresaId }: { empresaId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoImportarF29, FormData>(importarF29, {});
  return (
    <div className="space-y-4">
      <form action={accion} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="empresa_id" value={empresaId} />
        <div className="flex min-w-64 flex-1 flex-col gap-2">
          <Label htmlFor="archivo-f29">Plantilla del F29 (CSV)</Label>
          <Input id="archivo-f29" name="archivo" type="file" accept=".csv,text/csv" required />
        </div>
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Importando…" : "Importar"}
        </Button>
      </form>
      <div className="text-muted-foreground flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <a href="/ejemplos/f29-plantilla.csv" download className="text-primary inline-flex items-center gap-1.5 font-medium hover:underline">
          <Download className="size-4" aria-hidden /> Plantilla vacía
        </a>
        <a href="/ejemplos/f29-ejemplo.csv" download className="text-primary inline-flex items-center gap-1.5 font-medium hover:underline">
          <Download className="size-4" aria-hidden /> Ejemplo con dos meses
        </a>
      </div>
      {estado.error && (
        <p role="alert" className="text-destructive text-sm">
          {estado.error}
        </p>
      )}
      {estado.meses && (
        <p
          role="status"
          className="rounded-md border bg-emerald-50 px-4 py-3 text-sm text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100"
        >
          Listo: se guardó el F29 de {estado.meses.length === 1 ? nombrePeriodo(estado.meses[0]) : `${estado.meses.length} meses`}. Si un mes
          ya tenía F29, se reemplazó.
        </p>
      )}
    </div>
  );
}
