import type { Metadata } from "next";
import { Suspense } from "react";

import { CuentasPorAntiguedad } from "@/components/cuentas-por-antiguedad";
import { Cargando, Encabezado } from "@/components/encabezado";
import { documentosPendientes, empresaOError, TRAMOS, type Tramo } from "@/lib/datos";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Por cobrar · CajaClara" };

export default function Page({ params, searchParams }: PageProps<"/empresas/[id]/cobrar">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const { tramo } = await searchParams;
  await empresaOError(id);
  const supabase = await createClient();
  const [docs, { data: contrapartes }] = await Promise.all([
    documentosPendientes(id),
    supabase.from("contrapartes").select("id, plazo_pago_dias").eq("empresa_id", id),
  ]);
  const plazos = new Map((contrapartes ?? []).map((c) => [c.id as string, c.plazo_pago_dias as number]));
  const tramoValido = TRAMOS.some((t) => t.id === tramo) ? (tramo as Tramo) : null;

  return (
    <>
      <Encabezado titulo="Por cobrar" bajada="Facturas de venta con saldo pendiente: lo que tus clientes te deben." />
      <CuentasPorAntiguedad
        empresaId={id}
        direccion="venta"
        documentos={docs.filter((d) => d.direccion === "venta")}
        plazos={plazos}
        tramo={tramoValido}
      />
    </>
  );
}
