import { ArrowLeftRight, Check, CircleCheck, SearchCheck, Undo2, X } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Vacio as VacioEstado } from "@/components/vacio";

import { confirmar, deshacer, rechazar } from "@/acciones/conciliacion";
import { Cargando, Encabezado } from "@/components/encabezado";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { puntuar } from "@/lib/conciliacion";
import { empresaOError, nombreTipoDte } from "@/lib/datos";
import { formatearCLP } from "@/lib/dinero";
import { fechaMedia } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

import { BotonSugerir, FormularioManual } from "./formularios";

export const metadata: Metadata = { title: "Conciliación · CajaClara" };

export default function ConciliacionPage({ params }: PageProps<"/empresas/[id]/conciliacion">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

type Doc = {
  id: string;
  direccion: "venta" | "compra";
  tipo_dte: number;
  folio: number;
  rut_contraparte: string;
  razon_social: string;
  fecha_emision: string;
  vencimiento: string;
  saldo: number;
  sugerido: number;
};
type Mov = {
  id: string;
  fecha: string;
  descripcion: string;
  nro_documento: string | null;
  monto: number;
  disponible: number;
};

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await empresaOError(id);
  const supabase = await createClient();

  const { data: concs } = await supabase
    .from("conciliaciones")
    .select("id, documento_id, movimiento_id, monto_aplicado, estado, origen, confirmada_en")
    .eq("empresa_id", id)
    .in("estado", ["sugerida", "confirmada"])
    .order("confirmada_en", { ascending: false, nullsFirst: true })
    .limit(200);
  const sugeridas = (concs ?? []).filter((c) => c.estado === "sugerida");
  const confirmadas = (concs ?? []).filter((c) => c.estado === "confirmada").slice(0, 15);
  const idsDocs = [...new Set((concs ?? []).map((c) => c.documento_id))];
  const idsMovs = [...new Set((concs ?? []).map((c) => c.movimiento_id))];

  const columnasDoc = "id, direccion, tipo_dte, folio, rut_contraparte, razon_social, fecha_emision, vencimiento, saldo, sugerido";
  const columnasMov = "id, fecha, descripcion, nro_documento, monto, disponible";
  const [docsRel, movsRel, docsPend, movsLibres] = await Promise.all([
    idsDocs.length ? supabase.from("documentos_con_saldo").select(columnasDoc).in("id", idsDocs) : { data: [] },
    idsMovs.length ? supabase.from("movimientos_con_conciliacion").select(columnasMov).in("id", idsMovs) : { data: [] },
    supabase.from("documentos_con_saldo").select(columnasDoc).eq("empresa_id", id).gt("saldo", 0).order("vencimiento"),
    supabase
      .from("movimientos_con_conciliacion")
      .select(columnasMov)
      .eq("empresa_id", id)
      .gt("disponible", 0)
      .order("fecha", { ascending: false })
      .limit(300),
  ]);
  const docs = new Map(((docsRel.data ?? []) as Doc[]).map((d) => [d.id, d]));
  const movs = new Map(((movsRel.data ?? []) as Mov[]).map((m) => [m.id, m]));

  const pendientesDisponibles = ((docsPend.data ?? []) as Doc[]).filter((d) => Number(d.saldo) - Number(d.sugerido) > 0);
  const libres = (movsLibres.data ?? []) as Mov[];

  return (
    <>
      <Encabezado
        titulo="Conciliación"
        bajada="Cruza los movimientos de la cartola con tus facturas. La app sugiere los calces por monto, folio, RUT y nombre; tú confirmas cada uno."
      >
        <BotonSugerir empresaId={id} />
      </Encabezado>

      <div className="grid gap-4 sm:grid-cols-3">
        <Resumen titulo="Por confirmar" valor={sugeridas.length} detalle="pagos sugeridos" />
        <Resumen titulo="Facturas pendientes" valor={pendientesDisponibles.length} detalle="sin pago asignado" />
        <Resumen titulo="Movimientos sin cruzar" valor={libres.length} detalle="abonos y cargos de la cartola" />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1.5">
            <CardTitle>Pagos sugeridos</CardTitle>
            <CardDescription>
              Confirma los que correspondan. Al confirmar, el saldo de la factura baja y sale de Por cobrar o Por
              pagar.
            </CardDescription>
          </div>
          {sugeridas.length > 1 && (
            <form action={confirmar}>
              <input type="hidden" name="empresa_id" value={id} />
              {sugeridas.map((s) => (
                <input key={s.id} type="hidden" name="id" value={s.id} />
              ))}
              <Button type="submit" variant="outline" size="sm">
                <Check />
                Confirmar todos ({sugeridas.length})
              </Button>
            </form>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {sugeridas.length === 0 ? (
            <VacioEstado icono={SearchCheck} titulo="No hay sugerencias pendientes">
              Importa una cartola y presiona &quot;Buscar pagos en la cartola&quot; para cruzarla con tus facturas.
            </VacioEstado>
          ) : (
            sugeridas.map((s) => {
              const d = docs.get(s.documento_id);
              const m = movs.get(s.movimiento_id);
              if (!d || !m) return null;
              const motivos =
                puntuar(
                  { ...d, rut: d.rut_contraparte, folio: Number(d.folio), disponible: Number(s.monto_aplicado) },
                  { ...m, monto: Number(m.monto), disponible: Number(s.monto_aplicado) },
                )?.motivos ?? ["Sugerido"];
              return (
                <div
                  key={s.id}
                  className="grid items-center gap-4 rounded-lg border p-4 md:grid-cols-[1fr_auto_1fr_auto]"
                >
                  <div className="min-w-0">
                    <div className="text-muted-foreground text-xs">
                      Cartola · {fechaMedia(m.fecha)}
                    </div>
                    <div className="truncate font-medium">{m.descripcion || "(sin glosa)"}</div>
                    <div
                      className={cn(
                        "text-sm tabular-nums",
                        Number(m.monto) > 0 ? "text-positivo " : "text-destructive",
                      )}
                    >
                      {formatearCLP(Number(m.monto))}
                    </div>
                  </div>
                  <ArrowLeftRight className="text-muted-foreground hidden size-5 md:block" />
                  <div className="min-w-0">
                    <div className="text-muted-foreground text-xs">
                      {nombreTipoDte(d.tipo_dte)} N° {d.folio} · {d.direccion === "venta" ? "venta" : "compra"}
                    </div>
                    <div className="truncate font-medium">{d.razon_social}</div>
                    <div className="text-sm tabular-nums">
                      Aplica {formatearCLP(Number(s.monto_aplicado))}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {motivos.map((x) => (
                        <Badge key={x} variant="secondary">
                          {x}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <form action={confirmar}>
                      <input type="hidden" name="empresa_id" value={id} />
                      <input type="hidden" name="id" value={s.id} />
                      <Button type="submit" size="sm">
                        <Check />
                        Confirmar
                      </Button>
                    </form>
                    <form action={rechazar}>
                      <input type="hidden" name="empresa_id" value={id} />
                      <input type="hidden" name="id" value={s.id} />
                      <Button type="submit" size="sm" variant="outline">
                        <X />
                        No es
                      </Button>
                    </form>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cruzar a mano</CardTitle>
          <CardDescription>
            Para pagos que la app no reconoce: abonos parciales, un depósito que paga varias facturas, glosas sin
            datos. Si dejas el monto vacío, se aplica todo lo que se pueda.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FormularioManual
            empresaId={id}
            documentos={pendientesDisponibles.map((d) => ({
              id: d.id,
              etiqueta: `${d.direccion === "venta" ? "Venta" : "Compra"} N° ${d.folio} · ${d.razon_social} · saldo ${formatearCLP(Number(d.saldo) - Number(d.sugerido))}`,
            }))}
            movimientos={libres.map((m) => ({
              id: m.id,
              etiqueta: `${fechaMedia(m.fecha)} · ${m.descripcion.slice(0, 40)} · ${formatearCLP(Number(m.monto))}${
                Number(m.disponible) < Math.abs(Number(m.monto)) ? ` (quedan ${formatearCLP(Number(m.disponible))})` : ""
              }`,
            }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Últimos pagos confirmados</CardTitle>
        </CardHeader>
        <CardContent>
          {confirmadas.length === 0 ? (
            <VacioEstado icono={CircleCheck} titulo="Aún no hay pagos confirmados">
              Cuando confirmes una sugerencia o concilies a mano, el pago aparece aquí y la factura deja de estar
              pendiente.
            </VacioEstado>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha pago</TableHead>
                  <TableHead>Movimiento</TableHead>
                  <TableHead>Factura</TableHead>
                  <TableHead className="text-right">Aplicado</TableHead>
                  <TableHead>Origen</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {confirmadas.map((c) => {
                  const d = docs.get(c.documento_id);
                  const m = movs.get(c.movimiento_id);
                  return (
                    <TableRow key={c.id}>
                      <TableCell>{m ? fechaMedia(m.fecha) : "—"}</TableCell>
                      <TableCell className="max-w-64 truncate">{m?.descripcion}</TableCell>
                      <TableCell className="max-w-64 truncate">
                        {d ? `N° ${d.folio} · ${d.razon_social}` : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatearCLP(Number(c.monto_aplicado))}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{c.origen === "manual" ? "Manual" : "Sugerido"}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <form action={deshacer}>
                          <input type="hidden" name="empresa_id" value={id} />
                          <input type="hidden" name="id" value={c.id} />
                          <Button type="submit" size="sm" variant="ghost" title="Deshacer el cruce">
                            <Undo2 />
                            Deshacer
                          </Button>
                        </form>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Resumen({ titulo, valor, detalle }: { titulo: string; valor: number; detalle: string }) {
  return (
    <Card className="gap-1 py-4">
      <CardHeader className="px-5">
        <CardDescription>{titulo}</CardDescription>
        <CardTitle className="text-2xl tabular-nums">{valor}</CardTitle>
      </CardHeader>
      <CardContent className="text-muted-foreground px-5 text-xs">{detalle}</CardContent>
    </Card>
  );
}
