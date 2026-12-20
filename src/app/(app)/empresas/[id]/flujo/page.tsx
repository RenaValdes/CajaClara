import { ArrowDownLeft, ArrowUpRight, CalendarClock, Info, Landmark, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { Aviso } from "@/components/aviso";
import { Cifra } from "@/components/cifra";
import { Cargando, Encabezado } from "@/components/encabezado";
import { GraficoFlujo } from "@/components/grafico-flujo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { empresaOError, proyeccion } from "@/lib/datos";
import { formatearCLP } from "@/lib/dinero";
import { fechaCorta, fechaMedia } from "@/lib/fechas";
import { DIAS_RIESGO, SUPUESTO_PESIMISTA, SUPUESTOS } from "@/lib/flujo";
import { cn } from "@/lib/utils";

import { FormularioSaldo } from "./formulario-saldo";

export const metadata: Metadata = { title: "Flujo 90 días · CajaClara" };

export default function FlujoPage({ params }: PageProps<"/empresas/[id]/flujo">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await empresaOError(id);
  const p = await proyeccion(id);
  const r = p.resultado;
  const negativa = r.primeraSemanaNegativa;

  return (
    <>
      <Encabezado
        titulo="Flujo de caja a 90 días"
        bajada={`Estimación del ${fechaMedia(r.hoy)} al ${fechaMedia(r.hasta)}: saldo de hoy + cobros esperados − pagos a proveedores − gastos fijos. Los supuestos están al final de la página.`}
      />

      {negativa !== null ? (
        <Aviso tono="peligro">
          <strong>Alerta de descalce:</strong> con estos supuestos la caja queda en negativo en la semana {negativa} (
          {fechaMedia(r.semanas[negativa - 1].inicio)} al {fechaMedia(r.semanas[negativa - 1].fin)}). Punto más bajo:{" "}
          {formatearCLP(r.saldoMinimo.monto)} en la semana {r.saldoMinimo.semana}.
        </Aviso>
      ) : (
        <Aviso tono="bien">
          Con estos supuestos la caja se mantiene positiva los próximos 90 días. Punto más bajo:{" "}
          {formatearCLP(r.saldoMinimo.monto)}
          {r.saldoMinimo.semana > 0 ? ` en la semana ${r.saldoMinimo.semana}` : " (hoy)"}.
        </Aviso>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Cifra
          titulo="Saldo hoy"
          monto={r.saldoInicial}
          icono={<Landmark />}
          acento="azul"
          detalle={p.tieneSaldo ? "En tus cuentas" : "Sin saldo informado"}
          tono={p.tieneSaldo ? "normal" : "atencion"}
        />
        <Cifra titulo="+ Cobros esperados" monto={r.totales.cobros} icono={<ArrowDownLeft />} acento="verde" detalle="De tus clientes" />
        <Cifra titulo="− Proveedores" monto={r.totales.pagos} icono={<ArrowUpRight />} acento="naranjo" detalle="Facturas de compra" />
        <Cifra titulo="− Gastos fijos" monto={r.totales.gastos} icono={<CalendarClock />} acento="naranjo" detalle="Sueldos, arriendo, impuestos" />
        <Cifra
          titulo="= Saldo en 90 días"
          monto={r.saldoFinal}
          icono={<TrendingUp />}
          destacada
          tono={r.saldoFinal < 0 ? "negativo" : "normal"}
          detalle={`Al ${fechaMedia(r.hasta)} · pesimista: ${formatearCLP(p.pesimista.saldoFinal)}`}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Semana a semana</CardTitle>
          <CardDescription>Pasa el cursor (o usa las flechas del teclado) para ver los montos de cada semana.</CardDescription>
        </CardHeader>
        <CardContent>
          <GraficoFlujo semanas={r.semanas} pesimista={p.pesimista.semanas} saldoInicial={r.saldoInicial} hoy={r.hoy} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Detalle por semana</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Semana</TableHead>
                <TableHead className="text-right">Saldo inicial</TableHead>
                <TableHead className="text-right">Cobros</TableHead>
                <TableHead className="text-right">Proveedores</TableHead>
                <TableHead className="text-right">Gastos fijos</TableHead>
                <TableHead className="text-right">Saldo final</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.semanas.map((s) => (
                <TableRow key={s.numero} className={cn(s.saldoFinal < 0 && "bg-red-50/70 dark:bg-red-950/30")}>
                  <TableCell>
                    <span className="font-medium">{s.numero}</span>{" "}
                    <span className="text-muted-foreground text-xs">
                      {fechaCorta(s.inicio)} – {fechaCorta(s.fin)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatearCLP(s.saldoInicial)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.cobros ? formatearCLP(s.cobros) : "—"}
                  </TableCell>
                  <TableCell className={cn("text-right tabular-nums", s.pagos > 0 && "text-negativo")}>
                    {s.pagos ? formatearCLP(-s.pagos) : "—"}
                  </TableCell>
                  <TableCell className={cn("text-right tabular-nums", s.gastos > 0 && "text-negativo")}>
                    {s.gastos ? formatearCLP(-s.gastos) : "—"}
                  </TableCell>
                  <TableCell
                    className={cn("text-right font-semibold tabular-nums", s.saldoFinal < 0 && "text-negativo")}
                  >
                    {formatearCLP(s.saldoFinal)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="font-semibold">
                <TableCell>Total 90 días</TableCell>
                <TableCell className="text-right">{formatearCLP(r.saldoInicial)}</TableCell>
                <TableCell className="text-right">{formatearCLP(r.totales.cobros)}</TableCell>
                <TableCell className="text-right text-negativo">{formatearCLP(-r.totales.pagos)}</TableCell>
                <TableCell className="text-right text-negativo">{formatearCLP(-r.totales.gastos)}</TableCell>
                <TableCell className={cn("text-right", r.saldoFinal < 0 && "text-negativo")}>{formatearCLP(r.saldoFinal)}</TableCell>
              </TableRow>
              <TableRow className="text-muted-foreground">
                <TableCell>Escenario pesimista</TableCell>
                <TableCell className="text-right">{formatearCLP(p.pesimista.saldoInicial)}</TableCell>
                <TableCell className="text-right">{formatearCLP(p.pesimista.totales.cobros)}</TableCell>
                <TableCell className="text-right">{formatearCLP(-p.pesimista.totales.pagos)}</TableCell>
                <TableCell className="text-right">{formatearCLP(-p.pesimista.totales.gastos)}</TableCell>
                <TableCell className={cn("text-right font-semibold", p.pesimista.saldoFinal < 0 && "text-negativo")}>
                  {formatearCLP(p.pesimista.saldoFinal)}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="border-amber-200 bg-amber-50/50 lg:col-span-3 dark:border-amber-900 dark:bg-amber-950/20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info className="size-4" />
              Supuestos de esta proyección
            </CardTitle>
            <CardDescription>Es una estimación, no una promesa. Cambia si cambian estos supuestos.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <ul className="list-disc space-y-2 pl-5">
              {SUPUESTOS.map((s) => (
                <li key={s}>{s}</li>
              ))}
              <li>{SUPUESTO_PESIMISTA}</li>
            </ul>
            <div className="grid gap-2 rounded-md border bg-background p-3 text-xs sm:grid-cols-2">
              <Linea
                titulo={`Por cobrar con más de ${DIAS_RIESGO} días (no contado)`}
                valor={`${formatearCLP(r.cobrosEnRiesgo.monto)} · ${r.cobrosEnRiesgo.documentos} doc.`}
              />
              <Linea titulo="Cobros que vencen después de 90 días" valor={formatearCLP(r.cobrosFueraDeHorizonte)} />
              <Linea titulo="Pagos que vencen después de 90 días" valor={formatearCLP(r.pagosFueraDeHorizonte)} />
              <Linea
                titulo="Saldo de partida"
                valor={
                  p.tieneSaldo
                    ? p.cuentas
                        .filter((c) => c.saldo_hoy !== null)
                        .map((c) => `${c.banco} ${formatearCLP(Number(c.saldo_hoy))} (informado ${fechaCorta(c.saldo_actual_fecha!)})`)
                        .join(" · ")
                    : "Sin saldo informado: se parte desde $0"
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Actualizar saldo del banco</CardTitle>
            <CardDescription>
              Si la cartola no trae columna Saldo, ingrésalo aquí. Se suman los movimientos posteriores a esa fecha.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioSaldo
              empresaId={id}
              hoy={p.hoy}
              cuentas={p.cuentas.map((c) => ({
                id: c.id,
                etiqueta: `${c.banco} · ${c.numero}${c.saldo_hoy !== null ? ` · hoy ${formatearCLP(Number(c.saldo_hoy))}` : " · sin saldo"}`,
              }))}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Linea({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div>
      <div className="text-muted-foreground">{titulo}</div>
      <div className="font-medium">{valor}</div>
    </div>
  );
}
