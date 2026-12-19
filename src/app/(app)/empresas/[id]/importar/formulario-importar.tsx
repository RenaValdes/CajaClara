"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { importarCartola, type EstadoImportacion } from "./actions";

type Props = {
  empresaId: string;
  bancoInicial: string;
  numeroInicial: string;
};

export function FormularioImportar({ empresaId, bancoInicial, numeroInicial }: Props) {
  const [estado, accion, pendiente] = useActionState<EstadoImportacion, FormData>(
    importarCartola,
    {},
  );
  const r = estado.resultado;

  return (
    <form action={accion} className="flex flex-col gap-4">
      <input type="hidden" name="empresa_id" value={empresaId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="banco">Banco</Label>
          <Input id="banco" name="banco" defaultValue={bancoInicial} placeholder="Banco Ejemplo" required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="numero">N° de cuenta</Label>
          <Input id="numero" name="numero" defaultValue={numeroInicial} placeholder="000-12345-67" required />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="archivo">Cartola en CSV</Label>
        <Input id="archivo" name="archivo" type="file" accept=".csv,text/csv" required />
        <p className="text-muted-foreground text-xs">
          Columnas: Fecha, Descripción y Cargo/Abono (o una sola columna Monto). ¿No tienes una?{" "}
          <Link href="/ejemplos/cartola-ejemplo.csv" className="underline" download>
            Descarga la cartola de ejemplo
          </Link>
          .
        </p>
      </div>

      {estado.error && (
        <p role="alert" className="text-destructive text-sm">
          {estado.error}
        </p>
      )}
      {r && (
        <p role="status" className="rounded-md border px-4 py-3 text-sm">
          {r.repetido
            ? "Este archivo ya se había importado. No se agregó nada."
            : r.nuevas === r.leidas
              ? `Listo: ${r.nuevas} movimientos importados.`
              : `Listo: ${r.nuevas} movimientos nuevos de ${r.leidas}. Los otros ${r.leidas - r.nuevas} ya estaban cargados.`}{" "}
          <Link href={`/empresas/${empresaId}`} className="underline">
            Ver resumen
          </Link>
        </p>
      )}

      <Button type="submit" disabled={pendiente} className="self-start">
        {pendiente ? "Importando…" : "Importar"}
      </Button>
    </form>
  );
}
