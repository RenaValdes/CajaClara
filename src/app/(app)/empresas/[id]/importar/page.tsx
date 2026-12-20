import { Download, FileSpreadsheet, FileUp, Landmark } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Vacio as VacioEstado } from "@/components/vacio";

import { Cargando, Encabezado } from "@/components/encabezado";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cuentas, empresaOError } from "@/lib/datos";
import { createClient } from "@/lib/supabase/server";

import { FormularioCartola, FormularioRcv } from "./formularios";

export const metadata: Metadata = { title: "Importar · CajaClara" };

const TIPO: Record<string, string> = {
  cartola: "Cartola",
  rcv_ventas: "RCV ventas",
  rcv_compras: "RCV compras",
};

const fechaHora = new Intl.DateTimeFormat("es-CL", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Santiago",
});

export default function ImportarPage({ params }: PageProps<"/empresas/[id]/importar">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await empresaOError(id);
  const supabase = await createClient();
  const [ctas, { data: historial }] = await Promise.all([
    cuentas(id),
    supabase
      .from("importaciones")
      .select("id, tipo, nombre_archivo, filas_leidas, filas_nuevas, created_at")
      .eq("empresa_id", id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return (
    <>
      <Encabezado
        titulo="Importar archivos"
        bajada="Sube la cartola del banco y el Registro de Compras y Ventas del SII. Puedes subir el mismo archivo o archivos que se traslapan: lo repetido no se duplica."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Landmark className="size-4" />
              Cartola del banco
            </CardTitle>
            <CardDescription>
              CSV o Excel con columnas Fecha, Descripción y Cargo/Abono (o Monto). Si trae Saldo, se usa como saldo de la
              cuenta.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <FormularioCartola
              empresaId={id}
              bancoInicial={ctas[0]?.banco ?? ""}
              numeroInicial={ctas[0]?.numero ?? ""}
            />
            <Ejemplos
              archivos={[
                ["cartola-ejemplo.csv", "Cartola de ejemplo (CSV)"],
                ["cartola-ejemplo.xlsx", "Cartola de ejemplo (Excel)"],
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileSpreadsheet className="size-4" />
              Registro de Compras y Ventas (SII)
            </CardTitle>
            <CardDescription>
              En sii.cl → Servicios online → Factura electrónica → Registro de compras y ventas, elige el período y
              descarga el detalle en CSV.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <FormularioRcv empresaId={id} />
            <Ejemplos
              archivos={[
                ["rcv-ventas-ejemplo.csv", "RCV de ventas de ejemplo"],
                ["rcv-compras-ejemplo.csv", "RCV de compras de ejemplo"],
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Últimas importaciones</CardTitle>
        </CardHeader>
        <CardContent>
          {!historial || historial.length === 0 ? (
            <VacioEstado icono={FileUp} titulo="Aún no has importado archivos">
              Sube la cartola del banco y el Registro de Compras y Ventas del SII. Puedes probar con los archivos de
              ejemplo.
            </VacioEstado>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Archivo</TableHead>
                  <TableHead className="text-right">Filas leídas</TableHead>
                  <TableHead className="text-right">Nuevas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historial.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>{fechaHora.format(new Date(h.created_at))}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{TIPO[h.tipo] ?? h.tipo}</Badge>
                    </TableCell>
                    <TableCell className="max-w-64 truncate">{h.nombre_archivo}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.filas_leidas}</TableCell>
                    <TableCell className="text-right tabular-nums">{h.filas_nuevas}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Ejemplos({ archivos }: { archivos: [string, string][] }) {
  return (
    <div className="bg-muted/40 rounded-md border border-dashed p-3 text-xs">
      <p className="text-muted-foreground mb-2">¿Quieres probar? Descarga un archivo de ejemplo (datos inventados):</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {archivos.map(([archivo, etiqueta]) => (
          <a key={archivo} href={`/ejemplos/${archivo}`} download className="flex items-center gap-1 font-medium underline">
            <Download className="size-3" />
            {etiqueta}
          </a>
        ))}
      </div>
    </div>
  );
}
