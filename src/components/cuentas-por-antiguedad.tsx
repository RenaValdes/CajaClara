import { FileCheck2, HandCoins, Receipt } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Vacio as EstadoVacio } from "@/components/vacio";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  nombreTipoDte,
  TRAMOS,
  totalesPorTramo,
  type DocumentoPendiente,
  type Tramo,
} from "@/lib/datos";
import { formatearCLP } from "@/lib/dinero";
import { fechaMedia } from "@/lib/fechas";
import { cn } from "@/lib/utils";

import { actualizarPlazo } from "@/acciones/contrapartes";

const TONO: Record<Tramo, "exito" | "aviso" | "alerta" | "peligro"> = {
  al_dia: "exito",
  "1_30": "aviso",
  "31_60": "alerta",
  mas_60: "peligro",
};

type Props = {
  empresaId: string;
  direccion: "venta" | "compra";
  documentos: DocumentoPendiente[];
  plazos: Map<string, number>;
  tramo: Tramo | null;
};

/** Pantalla de cuentas por cobrar o por pagar, por antigüedad. */
export function CuentasPorAntiguedad({ empresaId, direccion, documentos, plazos, tramo }: Props) {
  const esVenta = direccion === "venta";
  const quien = esVenta ? "Cliente" : "Proveedor";
  const ruta = `/empresas/${empresaId}/${esVenta ? "cobrar" : "pagar"}`;
  const totales = totalesPorTramo(documentos);
  const visibles = tramo ? documentos.filter((d) => d.tramo === tramo) : documentos;

  // Agrupado por contraparte.
  const porContraparte = new Map<
    string,
    { id: string | null; nombre: string; rut: string; tramos: Record<Tramo, number>; total: number }
  >();
  for (const d of documentos) {
    const k = d.rut_contraparte;
    const fila =
      porContraparte.get(k) ??
      {
        id: d.contraparte_id,
        nombre: d.razon_social,
        rut: d.rut_contraparte,
        tramos: { al_dia: 0, "1_30": 0, "31_60": 0, mas_60: 0 },
        total: 0,
      };
    fila.tramos[d.tramo] += Number(d.saldo);
    fila.total += Number(d.saldo);
    porContraparte.set(k, fila);
  }
  const contrapartes = [...porContraparte.values()].sort((a, b) => b.total - a.total);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TRAMOS.map((t, i) => {
          const v = totales.porTramo[t.id];
          const activo = tramo === t.id;
          const pct = totales.total > 0 ? (v.monto / totales.total) * 100 : 0;
          return (
            <Link
              key={t.id}
              href={activo ? ruta : `${ruta}?tramo=${t.id}`}
              className={cn(
                "bg-card group rounded-xl border p-5 shadow-xs transition-all hover:-translate-y-px hover:shadow-md",
                activo && "border-primary ring-primary/20 ring-2",
              )}
            >
              <div className="flex items-center justify-between">
                <Badge variant={TONO[t.id]}>{t.etiqueta}</Badge>
                <span className="text-muted-foreground text-xs">
                  {v.cantidad} {v.cantidad === 1 ? "documento" : "documentos"}
                </span>
              </div>
              <div className="mt-4 text-[1.6rem] leading-none font-semibold tracking-tight">{formatearCLP(v.monto)}</div>
              <div className="bg-muted mt-4 h-1.5 overflow-hidden rounded-full">
                <div className={cn("h-full rounded-full", COLOR_TRAMO[i])} style={{ width: `${pct}%` }} />
              </div>
              <div className="text-muted-foreground mt-2 text-xs">{Math.round(pct)}% del total</div>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Por {quien.toLowerCase()}</CardTitle>
          <CardDescription>
            Saldo pendiente por tramo de atraso. El plazo se usa para calcular el vencimiento cuando la
            factura no lo trae (el RCV del SII no lo trae).
          </CardDescription>
        </CardHeader>
        <CardContent>
          {contrapartes.length === 0 ? (
            <Vacio esVenta={esVenta} empresaId={empresaId} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{quien}</TableHead>
                  {TRAMOS.map((t) => (
                    <TableHead key={t.id} className="text-right">
                      {t.etiqueta}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Plazo (días)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contrapartes.map((c) => (
                  <TableRow key={c.rut}>
                    <TableCell>
                      <div className="font-medium">{c.nombre}</div>
                      <div className="text-muted-foreground cifras text-xs">{c.rut}</div>
                    </TableCell>
                    {TRAMOS.map((t) => (
                      <TableCell
                        key={t.id}
                        className={cn(
                          "text-right tabular-nums",
                          c.tramos[t.id] === 0 && "text-muted-foreground/50",
                          t.id === "mas_60" && c.tramos[t.id] > 0 && "text-destructive font-semibold",
                        )}
                      >
                        {c.tramos[t.id] === 0 ? "—" : formatearCLP(c.tramos[t.id])}
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatearCLP(c.total)}
                    </TableCell>
                    <TableCell className="text-right">
                      {c.id && (
                        <form action={actualizarPlazo} className="flex items-center justify-end gap-1">
                          <input type="hidden" name="empresa_id" value={empresaId} />
                          <input type="hidden" name="contraparte_id" value={c.id} />
                          <Input
                            name="plazo"
                            type="number"
                            min={0}
                            max={365}
                            defaultValue={plazos.get(c.id) ?? 30}
                            className="h-8 w-16 text-right"
                            aria-label={`Plazo de pago de ${c.nombre}`}
                          />
                          <Button type="submit" size="sm" variant="ghost" className="h-8 px-2">
                            Guardar
                          </Button>
                        </form>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableCell>Total</TableCell>
                  {TRAMOS.map((t) => (
                    <TableCell key={t.id} className="text-right tabular-nums">
                      {formatearCLP(totales.porTramo[t.id].monto)}
                    </TableCell>
                  ))}
                  <TableCell className="text-right tabular-nums">{formatearCLP(totales.total)}</TableCell>
                  <TableCell />
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Documentos pendientes
            {tramo && (
              <>
                {" "}
                · {TRAMOS.find((t) => t.id === tramo)?.etiqueta}{" "}
                <Link href={ruta} className="text-muted-foreground text-sm font-normal underline">
                  ver todos
                </Link>
              </>
            )}
          </CardTitle>
          <CardDescription>
            Ordenados por atraso. Los pagos se descuentan al confirmarlos en Conciliación.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {visibles.length === 0 ? (
            <EstadoVacio icono={FileCheck2} titulo="No hay documentos en este tramo">
              Elige otro tramo arriba o vuelve a ver todos.
            </EstadoVacio>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Documento</TableHead>
                  <TableHead>{quien}</TableHead>
                  <TableHead>Emisión</TableHead>
                  <TableHead>Vencimiento</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Pagado</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...visibles]
                  .sort((a, b) => b.dias_vencido - a.dias_vencido || a.vencimiento.localeCompare(b.vencimiento))
                  .map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>
                        <div className="font-medium">N° {d.folio}</div>
                        <div className="text-muted-foreground text-xs">{nombreTipoDte(d.tipo_dte)}</div>
                      </TableCell>
                      <TableCell className="max-w-56 truncate">{d.razon_social}</TableCell>
                      <TableCell>{fechaMedia(d.fecha_emision)}</TableCell>
                      <TableCell>
                        {fechaMedia(d.vencimiento)}
                        {d.vencimiento_estimado && (
                          <span className="text-muted-foreground ml-1 text-xs" title="Emisión + plazo de pago">
                            (estimado)
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatearCLP(Number(d.total_con_signo))}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-right tabular-nums">
                        {Number(d.pagado) > 0 ? formatearCLP(Number(d.pagado)) : "—"}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatearCLP(Number(d.saldo))}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <Badge variant={TONO[d.tramo]}>
                            {d.tramo === "al_dia"
                              ? "Al día"
                              : `${d.dias_vencido} ${d.dias_vencido === 1 ? "día" : "días"} de atraso`}
                          </Badge>
                          {Number(d.sugerido) > 0 && <Badge variant="outline">Pago sugerido</Badge>}
                        </div>
                      </TableCell>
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

const COLOR_TRAMO = ["bg-estado-bien", "bg-estado-aviso", "bg-estado-serio", "bg-estado-critico"];

function Vacio({ esVenta, empresaId }: { esVenta: boolean; empresaId: string }) {
  return (
    <EstadoVacio
      icono={esVenta ? HandCoins : Receipt}
      titulo={esVenta ? "No hay facturas de venta pendientes" : "No hay facturas de compra pendientes"}
      accion={
        <Button asChild size="sm">
          <Link href={`/empresas/${empresaId}/importar`}>Importar RCV</Link>
        </Button>
      }
      className="bg-card"
    >
      Importa el Registro de {esVenta ? "Ventas" : "Compras"} del SII para ver aquí lo que{" "}
      {esVenta ? "te deben" : "debes"}, ordenado por antigüedad.
    </EstadoVacio>
  );
}
