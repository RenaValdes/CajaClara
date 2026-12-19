"use client";

import { useActionState } from "react";

import { guardarSaldo, type EstadoSaldo } from "@/acciones/saldos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

export function FormularioSaldo({
  empresaId,
  cuentas,
  hoy,
}: {
  empresaId: string;
  cuentas: { id: string; etiqueta: string }[];
  hoy: string;
}) {
  const [estado, accion, pendiente] = useActionState<EstadoSaldo, FormData>(guardarSaldo, {});
  return (
    <form action={accion} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="empresa_id" value={empresaId} />
      {cuentas.length > 0 ? (
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="cuenta_id">Cuenta</Label>
          <Select id="cuenta_id" name="cuenta_id" defaultValue={cuentas[0].id}>
            {cuentas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.etiqueta}
              </option>
            ))}
          </Select>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="banco">Banco</Label>
            <Input id="banco" name="banco" placeholder="Banco Ejemplo" required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="numero">N° de cuenta</Label>
            <Input id="numero" name="numero" placeholder="000-12345-67" required />
          </div>
        </>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="saldo">Saldo (CLP)</Label>
        <Input id="saldo" name="saldo" inputMode="numeric" placeholder="9850000" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fecha">Al día</Label>
        <Input id="fecha" name="fecha" type="date" defaultValue={hoy} max={hoy} required />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" size="sm" disabled={pendiente}>
          Guardar saldo
        </Button>
        {estado.error && <p role="alert" className="text-destructive text-sm">{estado.error}</p>}
        {estado.mensaje && <p role="status" className="text-sm">{estado.mensaje}</p>}
      </div>
    </form>
  );
}
