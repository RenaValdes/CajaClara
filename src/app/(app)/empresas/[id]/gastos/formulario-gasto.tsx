"use client";

import Link from "next/link";
import { useActionState } from "react";

import { guardarGasto, type EstadoGasto } from "@/acciones/gastos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export type GastoEditable = {
  id: string;
  descripcion: string;
  categoria: string;
  monto: number;
  frecuencia: string;
  dia_pago: number | null;
  fecha_inicio: string;
  fecha_fin: string | null;
};

export function FormularioGasto({
  empresaId,
  gasto,
  hoy,
}: {
  empresaId: string;
  gasto: GastoEditable | null;
  hoy: string;
}) {
  const [estado, accion, pendiente] = useActionState<EstadoGasto, FormData>(guardarGasto, {});
  return (
    <form action={accion} key={gasto?.id ?? "nuevo"} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="empresa_id" value={empresaId} />
      {gasto && <input type="hidden" name="id" value={gasto.id} />}
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor="descripcion">Descripción</Label>
        <Input id="descripcion" name="descripcion" defaultValue={gasto?.descripcion} placeholder="Sueldos, arriendo, leasing…" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="categoria">Categoría</Label>
        <Select id="categoria" name="categoria" defaultValue={gasto?.categoria ?? "otro"}>
          <option value="sueldos">Sueldos</option>
          <option value="arriendo">Arriendo</option>
          <option value="impuestos">Impuestos</option>
          <option value="servicios">Servicios</option>
          <option value="creditos">Créditos</option>
          <option value="otro">Otro</option>
        </Select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="monto">Monto (CLP)</Label>
        <Input id="monto" name="monto" inputMode="numeric" defaultValue={gasto?.monto} placeholder="1200000" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="frecuencia">Frecuencia</Label>
        <Select id="frecuencia" name="frecuencia" defaultValue={gasto?.frecuencia ?? "mensual"}>
          <option value="mensual">Mensual</option>
          <option value="quincenal">Quincenal</option>
          <option value="semanal">Semanal</option>
          <option value="anual">Anual</option>
          <option value="unica">Una sola vez</option>
        </Select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="dia_pago">Día de pago</Label>
        <Input id="dia_pago" name="dia_pago" type="number" min={1} max={31} defaultValue={gasto?.dia_pago ?? ""} placeholder="Ej: 30" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fecha_inicio">Desde</Label>
        <Input id="fecha_inicio" name="fecha_inicio" type="date" defaultValue={gasto?.fecha_inicio ?? hoy} required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fecha_fin">Hasta (opcional)</Label>
        <Input id="fecha_fin" name="fecha_fin" type="date" defaultValue={gasto?.fecha_fin ?? ""} />
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
        <Button type="submit" disabled={pendiente}>
          {gasto ? "Guardar cambios" : "Agregar gasto"}
        </Button>
        {gasto && (
          <Button asChild variant="ghost">
            <Link href={`/empresas/${empresaId}/gastos`}>Cancelar</Link>
          </Button>
        )}
        {estado.error && (
          <p role="alert" className="text-destructive text-sm">
            {estado.error}
          </p>
        )}
      </div>
    </form>
  );
}
