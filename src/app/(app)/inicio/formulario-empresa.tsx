"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { crearEmpresa, type EstadoEmpresa } from "./actions";

export function FormularioEmpresa() {
  const [estado, accion, pendiente] = useActionState<EstadoEmpresa, FormData>(crearEmpresa, {});

  return (
    <form action={accion} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex flex-1 flex-col gap-2">
        <Label htmlFor="nombre">Nombre</Label>
        <Input id="nombre" name="nombre" placeholder="Mi Empresa SpA" required />
      </div>
      <div className="flex flex-col gap-2 sm:w-40">
        <Label htmlFor="rut">RUT</Label>
        <Input id="rut" name="rut" placeholder="76123456-K" required />
      </div>
      <Button type="submit" disabled={pendiente}>
        Crear empresa
      </Button>
      {estado.error && (
        <p role="alert" className="text-destructive text-sm sm:basis-full">
          {estado.error}
        </p>
      )}
    </form>
  );
}
