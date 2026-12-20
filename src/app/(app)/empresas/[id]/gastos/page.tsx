import { CalendarClock, Pencil, Power, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Vacio as VacioEstado } from "@/components/vacio";

import { cambiarActivo, eliminarGasto } from "@/acciones/gastos";
import { Cargando, Encabezado } from "@/components/encabezado";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { empresaOError, gastosFijos } from "@/lib/datos";
import { formatearCLP } from "@/lib/dinero";
import { fechaMedia, hoyChile } from "@/lib/fechas";
import { cn } from "@/lib/utils";

import { FormularioGasto } from "./formulario-gasto";

export const metadata: Metadata = { title: "Gastos fijos · CajaClara" };

const CATEGORIA: Record<string, string> = {
  sueldos: "Sueldos",
  arriendo: "Arriendo",
  impuestos: "Impuestos",
  servicios: "Servicios",
  creditos: "Créditos",
  otro: "Otro",
};
const FRECUENCIA: Record<string, string> = {
  semanal: "Semanal",
  quincenal: "Quincenal",
  mensual: "Mensual",
  anual: "Anual",
  unica: "Una vez",
};
/** Cuántas veces al mes, en promedio, para comparar gastos de distinta frecuencia. */
const VECES_AL_MES: Record<string, number> = { semanal: 52 / 12, quincenal: 26 / 12, mensual: 1, anual: 1 / 12, unica: 0 };

export default function GastosPage({ params, searchParams }: PageProps<"/empresas/[id]/gastos">) {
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
  const { editar } = await searchParams;
  await empresaOError(id);
  const gastos = await gastosFijos(id);
  const enEdicion = gastos.find((g) => g.id === editar) ?? null;
  const mensual = Math.round(
    gastos.filter((g) => g.activo).reduce((t, g) => t + Number(g.monto) * VECES_AL_MES[g.frecuencia], 0),
  );

  return (
    <>
      <Encabezado
        titulo="Gastos fijos"
        bajada="Sueldos, arriendo, impuestos y otros pagos que se repiten. Se restan en el flujo de caja a 90 días según su frecuencia y día de pago."
      />

      <Card>
        <CardHeader>
          <CardTitle>{enEdicion ? `Editar: ${enEdicion.descripcion}` : "Agregar un gasto fijo"}</CardTitle>
          <CardDescription>
            Si dejas el día de pago vacío, se usa el día de la fecha &quot;Desde&quot;.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FormularioGasto
            empresaId={id}
            hoy={hoyChile()}
            gasto={enEdicion ? { ...enEdicion, monto: Number(enEdicion.monto) } : null}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tus gastos fijos</CardTitle>
          <CardDescription>
            Equivalen a unos <strong className="text-foreground">{formatearCLP(mensual)}</strong> al mes (solo los activos).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {gastos.length === 0 ? (
            <VacioEstado icono={CalendarClock} titulo="Aún no hay gastos fijos">
              Agrega sueldos, arriendo, imposiciones o impuestos para que el flujo a 90 días los descuente.
            </VacioEstado>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Descripción</TableHead>
                  <TableHead>Categoría</TableHead>
                  <TableHead>Frecuencia</TableHead>
                  <TableHead>Día</TableHead>
                  <TableHead>Vigencia</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {gastos.map((g) => (
                  <TableRow key={g.id} className={cn(!g.activo && "opacity-50")}>
                    <TableCell className="font-medium">
                      {g.descripcion}
                      {!g.activo && (
                        <Badge variant="outline" className="ml-2">
                          Inactivo
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{CATEGORIA[g.categoria] ?? g.categoria}</TableCell>
                    <TableCell>{FRECUENCIA[g.frecuencia]}</TableCell>
                    <TableCell>{g.dia_pago ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      desde {fechaMedia(g.fecha_inicio)}
                      {g.fecha_fin && <> hasta {fechaMedia(g.fecha_fin)}</>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatearCLP(Number(g.monto))}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button asChild size="sm" variant="ghost" title="Editar">
                          <Link href={`/empresas/${id}/gastos?editar=${g.id}`}>
                            <Pencil />
                          </Link>
                        </Button>
                        <form action={cambiarActivo}>
                          <input type="hidden" name="empresa_id" value={id} />
                          <input type="hidden" name="id" value={g.id} />
                          <input type="hidden" name="activo" value={String(!g.activo)} />
                          <Button type="submit" size="sm" variant="ghost" title={g.activo ? "Desactivar" : "Activar"}>
                            <Power />
                          </Button>
                        </form>
                        <form action={eliminarGasto}>
                          <input type="hidden" name="empresa_id" value={id} />
                          <input type="hidden" name="id" value={g.id} />
                          <Button type="submit" size="sm" variant="ghost" title="Eliminar" className="text-destructive">
                            <Trash2 />
                          </Button>
                        </form>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={5}>Equivalente mensual (activos)</TableCell>
                  <TableCell className="text-right tabular-nums">{formatearCLP(mensual)}</TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
