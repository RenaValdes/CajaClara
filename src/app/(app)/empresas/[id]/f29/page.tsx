import { ChevronRight, FileCheck2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Aviso } from "@/components/aviso";
import { AvisoF29SinBase } from "@/components/aviso-f29-sin-base";
import { Cargando, Encabezado } from "@/components/encabezado";
import { EstadoF29 } from "@/components/estado-f29";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Vacio } from "@/components/vacio";
import { nombrePeriodo, periodoDe, TEXTO_TOLERANCIA, type CuadreMes } from "@/lib/cuadre-f29";
import { cuadreF29, empresaOError } from "@/lib/datos";
import { formatearCLP } from "@/lib/dinero";
import { sumarDias } from "@/lib/fechas";
import { cn } from "@/lib/utils";

import { FormularioF29 } from "./formulario-f29";
import { ImportarF29 } from "./importar-f29";

export const metadata: Metadata = { title: "Cuadre F29 · CajaClara" };

export default function F29Page({ params }: PageProps<"/empresas/[id]/f29">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const ivaDe = (m: CuadreMes) => m.lineas.find((l) => l.clave === "iva")!;
const mesCorto = (periodo: string) => {
  const t = nombrePeriodo(periodo);
  return t.charAt(0).toUpperCase() + t.slice(1);
};

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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

  const noCuadran = meses.filter((m) => m.estado === "no_cuadra");
  const faltan = meses.filter((m) => m.estado === "sin_f29");
  const peor = [...noCuadran].sort((a, b) => Math.abs(b.diferenciaIva ?? 0) - Math.abs(a.diferenciaIva ?? 0))[0];
  const mesAnterior = periodoDe(sumarDias(periodoDe(hoy), -1));
  // El formulario parte en el mes más reciente que aún no tiene F29 (sin contar el mes en curso).
  const sugerido =
    meses.find((m) => !m.declaracion && m.periodo < periodoDe(hoy))?.periodo ?? mesAnterior;

  return (
    <>
      <Encabezado
        titulo="Cuadre F29"
        bajada="Compara lo que declaraste en el F29 de cada mes con las facturas del Registro de Compras y Ventas que cargaste. Sirve para detectar a tiempo un IVA mal declarado, antes de que lo note el SII."
      />

      {noCuadran.length > 0 && peor && (
        <Aviso tono="peligro" href={`/empresas/${id}/f29/${peor.periodo.slice(0, 7)}`} accion="Ver detalle">
          {noCuadran.length === 1 ? "Un mes no cuadra" : `${noCuadran.length} meses no cuadran`}. La mayor diferencia de IVA está en{" "}
          <strong>{nombrePeriodo(peor.periodo)}</strong>: se declararon {formatearCLP(Math.abs(peor.diferenciaIva ?? 0))}{" "}
          {(peor.diferenciaIva ?? 0) < 0 ? "menos" : "más"} de IVA a pagar que lo que muestra el RCV.
        </Aviso>
      )}
      {faltan.length > 0 && (
        <Aviso tono="aviso">
          {faltan.length === 1
            ? `Falta ingresar el F29 de ${nombrePeriodo(faltan[0].periodo)}.`
            : `Faltan ${faltan.length} F29 por ingresar (meses con RCV cuyo plazo ya pasó).`}{" "}
          Sin él no se puede revisar el cuadre.
        </Aviso>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Mes a mes</CardTitle>
          <CardDescription>IVA a pagar declarado (código 89, o −77 si quedó remanente) frente al que resulta del RCV.</CardDescription>
        </CardHeader>
        <CardContent>
          {meses.length === 0 ? (
            <Vacio icono={FileCheck2} titulo="Aún no hay meses para revisar">
              Importa el RCV de ventas y de compras, y luego ingresa el F29 de cada mes.
            </Vacio>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mes</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">IVA declarado</TableHead>
                  <TableHead className="text-right">Según RCV</TableHead>
                  <TableHead className="text-right">Diferencia</TableHead>
                  <TableHead>
                    <span className="sr-only">Acción</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {meses.map((m) => {
                  const l = ivaDe(m);
                  const fuera = m.estado === "no_cuadra";
                  return (
                    <TableRow key={m.periodo}>
                      <TableCell className="font-medium">{mesCorto(m.periodo)}</TableCell>
                      <TableCell>
                        <EstadoF29 estado={m.estado} />
                        {fuera && m.descuadres > 1 && (
                          <span className="text-muted-foreground ml-2 text-xs">{m.descuadres} líneas</span>
                        )}
                      </TableCell>
                      <TableCell className="cifras text-right">{l.declarado === null ? "—" : formatearCLP(l.declarado)}</TableCell>
                      <TableCell className="cifras text-right">{m.rcv ? formatearCLP(l.calculado ?? 0) : "—"}</TableCell>
                      <TableCell className={cn("cifras text-right", fuera && "text-negativo font-semibold")}>
                        {m.diferenciaIva === null ? "—" : formatearCLP(m.diferenciaIva)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          href={`/empresas/${id}/f29/${m.periodo.slice(0, 7)}`}
                          className="text-primary inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap hover:underline"
                        >
                          {m.declaracion || m.periodo === periodoDe(hoy) ? "Ver detalle" : "Ingresar F29"}
                          <ChevronRight className="size-4" aria-hidden />
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ingresar un F29</CardTitle>
          <CardDescription>
            Si el mes ya tiene F29, lo reemplaza. Los códigos son los del formulario del SII.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FormularioF29 empresaId={id} periodo={sugerido.slice(0, 7)} declaracion={null} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Importar varios meses</CardTitle>
          <CardDescription>
            Llena la plantilla con una fila por mes (período AAAA-MM y los montos de cada código) y súbela. Es una planilla de CajaClara, no
            un archivo del SII.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ImportarF29 empresaId={id} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cómo se compara</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground space-y-2 text-sm">
          <p>
            Cada documento del RCV se cuenta en el mes de su <strong className="text-foreground font-medium">fecha de emisión</strong>.
            Las notas de crédito restan. El IVA no recuperable de las compras no da crédito.
          </p>
          <p>{TEXTO_TOLERANCIA}</p>
          <p>
            Las ventas con boleta, las importaciones y las facturas de activo fijo no vienen en el detalle del RCV que se carga aquí: si las
            tienes, el F29 va a mostrar más que el RCV y eso puede ser correcto.
          </p>
          <p>CajaClara no se conecta al SII: es una revisión con los datos que tú cargas, no reemplaza la revisión de tu contador.</p>
        </CardContent>
      </Card>
    </>
  );
}
