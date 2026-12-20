import { ArrowLeft, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { eliminarF29 } from "@/acciones/f29";
import { Aviso } from "@/components/aviso";
import { AvisoF29SinBase } from "@/components/aviso-f29-sin-base";
import { Cargando, Encabezado } from "@/components/encabezado";
import { EstadoF29, TEXTO_ESTADO } from "@/components/estado-f29";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cuadrarMes, leerPeriodo, nombrePeriodo, TEXTO_TOLERANCIA, type LineaCuadre } from "@/lib/cuadre-f29";
import { cuadreF29, empresaOError } from "@/lib/datos";
import { formatearCLP } from "@/lib/dinero";
import { cn } from "@/lib/utils";

import { FormularioF29 } from "../formulario-f29";

export const metadata: Metadata = { title: "Detalle F29 · CajaClara" };

export default function DetalleF29Page({ params }: PageProps<"/empresas/[id]/f29/[periodo]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const monto = (n: number | null) => (n === null ? "—" : formatearCLP(n));

function EstadoLinea({ l }: { l: LineaCuadre }) {
  if (l.estado === "cuadra") return <Badge variant="exito">Cuadra</Badge>;
  if (l.estado === "no_cuadra") return <Badge variant="peligro">No cuadra</Badge>;
  if (l.estado === "info") return <Badge variant="outline">Referencia</Badge>;
  return <span className="text-muted-foreground text-xs">Sin dato</span>;
}

async function Contenido({ params }: { params: Promise<{ id: string; periodo: string }> }) {
  const { id, periodo: texto } = await params;
  const periodo = leerPeriodo(texto);
  if (!periodo) notFound();
  await empresaOError(id);
  const { hoy, meses, disponible } = await cuadreF29(id);
  if (!disponible) {
    return (
      <>
        <Encabezado titulo="Cuadre F29" />
        <AvisoF29SinBase />
      </>
    );
  }
  const mes = meses.find((m) => m.periodo === periodo) ?? cuadrarMes(periodo, null, null, null, hoy);
  const f = mes.declaracion;
  const descuadres = mes.lineas.filter((l) => l.estado === "no_cuadra");
  const titulo = nombrePeriodo(periodo);

  return (
    <>
      <Link
        href={`/empresas/${id}/f29`}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" aria-hidden /> Todos los meses
      </Link>
      <Encabezado antetitulo="Cuadre F29" titulo={`F29 de ${titulo}`} bajada={TEXTO_ESTADO[mes.estado]}>
        <EstadoF29 estado={mes.estado} />
      </Encabezado>

      {mes.estado === "no_cuadra" && mes.diferenciaIva !== null && (
        <Aviso tono="peligro">
          {Math.abs(mes.diferenciaIva) > 0 && descuadres.some((l) => l.clave === "iva") ? (
            <>
              El IVA a pagar declarado {mes.diferenciaIva > 0 ? "supera" : "es menor que"} el que resulta del RCV por{" "}
              <strong>{formatearCLP(Math.abs(mes.diferenciaIva))}</strong>.{" "}
            </>
          ) : null}
          {descuadres.length === 1 ? "Una línea no cuadra" : `${descuadres.length} líneas no cuadran`}: abajo están las causas más comunes.
        </Aviso>
      )}
      {mes.estado === "sin_rcv" && (
        <Aviso tono="info" href={`/empresas/${id}/importar`} accion="Importar RCV">
          No hay documentos del RCV de {titulo}. Importa el registro de ventas y de compras de ese mes para comparar.
        </Aviso>
      )}

      {f || mes.rcv ? (
        <Card>
          <CardHeader>
            <CardTitle>Línea por línea</CardTitle>
            <CardDescription>
              Diferencia = declarado − calculado. {TEXTO_TOLERANCIA}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">Código</TableHead>
                  <TableHead>Línea</TableHead>
                  <TableHead className="text-right">Declarado</TableHead>
                  <TableHead className="text-right">Calculado</TableHead>
                  <TableHead className="text-right">Diferencia</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mes.lineas.map((l) => (
                  <TableRow key={l.clave} className={cn(l.estado === "info" && "text-muted-foreground")}>
                    <TableCell className="cifras font-mono text-xs whitespace-nowrap">{l.codigo}</TableCell>
                    <TableCell className="min-w-56 whitespace-normal">
                      <span className="text-foreground font-medium">{l.nombre}</span>
                      <span className="text-muted-foreground block text-xs">{l.comoSeCalcula}</span>
                    </TableCell>
                    <TableCell className="cifras text-right">{monto(l.declarado)}</TableCell>
                    <TableCell className="cifras text-right">{monto(l.calculado)}</TableCell>
                    <TableCell className={cn("cifras text-right", l.estado === "no_cuadra" && "text-negativo font-semibold")}>
                      {monto(l.diferencia)}
                    </TableCell>
                    <TableCell>
                      <EstadoLinea l={l} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {descuadres.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Por qué puede no cuadrar</CardTitle>
            <CardDescription>Causas típicas de cada diferencia. Confírmalas con tu contador antes de rectificar.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            {descuadres.map((l) => (
              <div key={l.clave} className="rounded-lg border p-4">
                <p className="text-sm font-semibold">
                  {l.codigo} · {l.nombre}{" "}
                  <span className="text-negativo cifras font-normal">({formatearCLP(l.diferencia ?? 0)})</span>
                </p>
                <ul className="text-muted-foreground mt-2 list-disc space-y-1 pl-5 text-sm">
                  {l.causas.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {mes.rcv && (
        <Card>
          <CardHeader>
            <CardTitle>Lo que suma el RCV de {titulo}</CardTitle>
            <CardDescription>{mes.rcv.documentos} documentos cargados con fecha de emisión en este mes.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Débito fiscal", mes.rcv.debito],
                ["Crédito fiscal", mes.rcv.credito],
                ["IVA no recuperable", mes.rcv.ivaNoRecuperable],
                ["Ventas netas", mes.rcv.ventasNetas],
              ].map(([t, v]) => (
                <div key={t as string}>
                  <dt className="text-muted-foreground">{t}</dt>
                  <dd className="cifras text-lg font-semibold">{formatearCLP(v as number)}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{f ? "Editar el F29" : "Ingresar el F29"}</CardTitle>
          <CardDescription>
            {f
              ? "Si presentaste una rectificatoria, reemplaza los montos por los nuevos."
              : `Copia los montos del F29 de ${titulo}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <FormularioF29 empresaId={id} periodo={periodo.slice(0, 7)} declaracion={f} fijarPeriodo />
          {f && (
            <form action={eliminarF29} className="border-t pt-4">
              <input type="hidden" name="empresa_id" value={id} />
              <input type="hidden" name="periodo" value={periodo} />
              <Button type="submit" variant="ghost" size="sm" className="text-destructive">
                <Trash2 className="size-4" aria-hidden /> Borrar el F29 de este mes
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </>
  );
}
