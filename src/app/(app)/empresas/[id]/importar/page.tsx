import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

import { FormularioImportar } from "./formulario-importar";

export const metadata: Metadata = { title: "Importar cartola · CajaClara" };

export default function ImportarPage({ params }: PageProps<"/empresas/[id]/importar">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Cargando…</p>}>
        <Contenido params={params} />
      </Suspense>
    </main>
  );
}

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: empresa }, { data: cuentas }] = await Promise.all([
    supabase.from("empresas").select("id, nombre").eq("id", id).maybeSingle(),
    supabase.from("cuentas_bancarias").select("banco, numero").eq("empresa_id", id).limit(1),
  ]);
  if (!empresa) notFound();

  return (
    <>
      <Link href={`/empresas/${id}`} className="text-muted-foreground text-sm hover:underline">
        ← {empresa.nombre}
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>Importar cartola</CardTitle>
          <CardDescription>
            Sube el CSV que descargas de tu banco. Si subes una cartola que se traslapa con
            otra anterior, los movimientos repetidos no se duplican.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FormularioImportar
            empresaId={id}
            bancoInicial={cuentas?.[0]?.banco ?? ""}
            numeroInicial={cuentas?.[0]?.numero ?? ""}
          />
        </CardContent>
      </Card>
    </>
  );
}
