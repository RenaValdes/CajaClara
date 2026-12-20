"use client";

import { useActionState } from "react";

import { guardarF29, type EstadoF29 } from "@/acciones/f29";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CAMPOS_F29, type DeclaracionF29 } from "@/lib/cuadre-f29";
import { cn } from "@/lib/utils";

const GRUPOS = ["Débitos", "Créditos", "Resultado", "Informativo"] as const;
const AYUDA: Record<string, string> = {
  Débitos: "IVA de tus ventas.",
  Créditos: "IVA de tus compras que puedes descontar.",
  Resultado: "Llena uno de los dos: IVA a pagar o remanente.",
  Informativo: "Opcionales. Se muestran como referencia, no cambian el estado del mes.",
};

const miles = (n: number | null | undefined) => (n === null || n === undefined ? "" : n.toLocaleString("es-CL"));

/** Ingreso manual del F29 de un mes. Si `declaracion` viene, se edita. */
export function FormularioF29({
  empresaId,
  periodo,
  declaracion,
  fijarPeriodo = false,
}: {
  empresaId: string;
  periodo: string; // AAAA-MM
  declaracion: DeclaracionF29 | null;
  fijarPeriodo?: boolean;
}) {
  const [estado, accion, pendiente] = useActionState<EstadoF29, FormData>(guardarF29, {});
  return (
    <form action={accion} className="space-y-6" key={`${periodo}-${declaracion ? "e" : "n"}`}>
      <input type="hidden" name="empresa_id" value={empresaId} />
      <div className="flex max-w-xs flex-col gap-2">
        <Label htmlFor="periodo">Mes declarado</Label>
        {fijarPeriodo ? (
          <>
            <input type="hidden" name="periodo" value={periodo} />
            <Input id="periodo" type="month" value={periodo} disabled />
          </>
        ) : (
          <Input
            id="periodo"
            name="periodo"
            type="month"
            defaultValue={periodo}
            required
            aria-invalid={estado.campo === "periodo" || undefined}
          />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {GRUPOS.map((g) => (
          <fieldset key={g} className="space-y-3">
            <legend className="text-sm font-semibold">{g}</legend>
            <p className="text-muted-foreground -mt-1 text-xs">{AYUDA[g]}</p>
            {CAMPOS_F29.filter((c) => c.grupo === g).map((c) => (
              <div key={c.campo} className="grid grid-cols-[3.5rem_1fr_9.5rem] items-center gap-3">
                <span className="text-muted-foreground cifras text-right font-mono text-xs">{c.codigo}</span>
                <Label htmlFor={c.campo} className="font-normal">
                  {c.nombre}
                </Label>
                <Input
                  id={c.campo}
                  name={c.campo}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={"opcional" in c ? "Opcional" : "0"}
                  defaultValue={miles(declaracion?.[c.campo])}
                  aria-invalid={estado.campo === c.campo || undefined}
                  className={cn("cifras text-right", estado.campo === c.campo && "border-destructive")}
                />
              </div>
            ))}
          </fieldset>
        ))}
      </div>

      {estado.error && (
        <p role="alert" className="text-destructive text-sm">
          {estado.error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : declaracion ? "Guardar cambios" : "Guardar F29"}
        </Button>
        <p className="text-muted-foreground text-xs">
          Copia los montos desde el F29 que presentaste (o pídeselos a tu contador). Los vacíos cuentan como cero.
        </p>
      </div>
    </form>
  );
}
