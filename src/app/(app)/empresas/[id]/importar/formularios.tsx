"use client";

import Link from "next/link";
import { useActionState } from "react";

import { importarCartola, importarRcv, type EstadoImportacion } from "@/acciones/importar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function Resultado({ estado, empresaId, tipo }: { estado: EstadoImportacion; empresaId: string; tipo: "cartola" | "rcv" }) {
  if (estado.error) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {estado.error}
      </p>
    );
  }
  const r = estado.resultado;
  if (!r) return null;
  const unidad = tipo === "cartola" ? "movimientos" : "documentos";
  return (
    <div role="status" className="space-y-1 rounded-md border bg-emerald-50 px-4 py-3 text-sm text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100">
      <p>
        {r.repetido
          ? r.actualizados
            ? `Este archivo ya se había importado: no se agregaron documentos, pero se completó el IVA no recuperable de ${r.actualizados}.`
            : "Este archivo ya se había importado. No se agregó nada."
          : r.nuevas === r.leidas
            ? `Listo: ${r.nuevas} ${unidad} importados.`
            : `Listo: ${r.nuevas} ${unidad} nuevos de ${r.leidas}. Los otros ${r.leidas - r.nuevas} ya estaban cargados.`}
        {!r.repetido && !!r.actualizados && ` Se completó el IVA no recuperable de ${r.actualizados} documentos ya cargados.`}
        {!!r.contrapartesNuevas && ` Se agregaron ${r.contrapartesNuevas} contrapartes nuevas con plazo de 30 días.`}
      </p>
      {estado.aviso && <p className="text-amber-800 dark:text-amber-300">{estado.aviso}</p>}
      <p>
        {tipo === "cartola" ? (
          <Link href={`/empresas/${empresaId}/conciliacion`} className="underline">
            Ir a Conciliación para cruzar los pagos →
          </Link>
        ) : (
          <Link href={`/empresas/${empresaId}`} className="underline">
            Ver el resumen →
          </Link>
        )}
      </p>
    </div>
  );
}

export function FormularioCartola({
  empresaId,
  bancoInicial,
  numeroInicial,
}: {
  empresaId: string;
  bancoInicial: string;
  numeroInicial: string;
}) {
  const [estado, accion, pendiente] = useActionState<EstadoImportacion, FormData>(importarCartola, {});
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
        <Label htmlFor="archivo-cartola">Archivo (CSV o Excel .xlsx)</Label>
        <Input id="archivo-cartola" name="archivo" type="file" accept=".csv,.xlsx,text/csv" required />
      </div>
      <Resultado estado={estado} empresaId={empresaId} tipo="cartola" />
      <Button type="submit" disabled={pendiente} className="self-start">
        {pendiente ? "Importando…" : "Importar cartola"}
      </Button>
    </form>
  );
}

export function FormularioRcv({ empresaId }: { empresaId: string }) {
  const [estado, accion, pendiente] = useActionState<EstadoImportacion, FormData>(importarRcv, {});
  return (
    <form action={accion} className="flex flex-col gap-4">
      <input type="hidden" name="empresa_id" value={empresaId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">¿Qué registro es?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="has-[:checked]:border-primary has-[:checked]:bg-accent flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm">
            <input type="radio" name="direccion" value="venta" defaultChecked className="mt-1" />
            <span>
              <span className="font-medium">Ventas</span>
              <span className="text-muted-foreground block text-xs">Facturas que emitiste: te deben</span>
            </span>
          </label>
          <label className="has-[:checked]:border-primary has-[:checked]:bg-accent flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm">
            <input type="radio" name="direccion" value="compra" className="mt-1" />
            <span>
              <span className="font-medium">Compras</span>
              <span className="text-muted-foreground block text-xs">Facturas que recibiste: debes</span>
            </span>
          </label>
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="archivo-rcv">Archivo CSV del SII</Label>
        <Input id="archivo-rcv" name="archivo" type="file" accept=".csv,.xlsx,text/csv" required />
      </div>
      <Resultado estado={estado} empresaId={empresaId} tipo="rcv" />
      <Button type="submit" disabled={pendiente} className="self-start">
        {pendiente ? "Importando…" : "Importar RCV"}
      </Button>
    </form>
  );
}
