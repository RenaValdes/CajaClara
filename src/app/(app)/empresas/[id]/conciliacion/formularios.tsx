"use client";

import { Sparkles } from "lucide-react";
import { useActionState } from "react";

import { buscarSugerencias, conciliarManual, type EstadoConciliacion } from "@/acciones/conciliacion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

function Mensaje({ estado }: { estado: EstadoConciliacion }) {
  if (estado.error) return <p role="alert" className="text-destructive text-sm">{estado.error}</p>;
  if (estado.mensaje) return <p role="status" className="text-sm">{estado.mensaje}</p>;
  return null;
}

export function BotonSugerir({ empresaId }: { empresaId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoConciliacion, FormData>(buscarSugerencias, {});
  return (
    <form action={accion} className="flex flex-col items-end gap-1">
      <input type="hidden" name="empresa_id" value={empresaId} />
      <Button type="submit" disabled={pendiente}>
        <Sparkles />
        {pendiente ? "Buscando…" : "Buscar pagos en la cartola"}
      </Button>
      <Mensaje estado={estado} />
    </form>
  );
}

type Opcion = { id: string; etiqueta: string };

export function FormularioManual({
  empresaId,
  documentos,
  movimientos,
}: {
  empresaId: string;
  documentos: Opcion[];
  movimientos: Opcion[];
}) {
  const [estado, accion, pendiente] = useActionState<EstadoConciliacion, FormData>(conciliarManual, {});
  return (
    <form action={accion} className="grid gap-4 lg:grid-cols-[1fr_1fr_10rem_auto] lg:items-end">
      <input type="hidden" name="empresa_id" value={empresaId} />
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="documento_id">Factura pendiente</Label>
        <Select id="documento_id" name="documento_id" required defaultValue="">
          <option value="" disabled>
            Elige una factura…
          </option>
          {documentos.map((d) => (
            <option key={d.id} value={d.id}>
              {d.etiqueta}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <Label htmlFor="movimiento_id">Movimiento de la cartola</Label>
        <Select id="movimiento_id" name="movimiento_id" required defaultValue="">
          <option value="" disabled>
            Elige un movimiento…
          </option>
          {movimientos.map((m) => (
            <option key={m.id} value={m.id}>
              {m.etiqueta}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="monto">Monto (opcional)</Label>
        <Input id="monto" name="monto" inputMode="numeric" placeholder="Todo lo posible" />
      </div>
      <Button type="submit" disabled={pendiente}>
        Cruzar
      </Button>
      <div className="lg:col-span-4">
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}
