import { Info, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { Cifra } from "@/components/cifra";
import { Cargando, Encabezado } from "@/components/encabezado";
import { GraficoFlujo } from "@/components/grafico-flujo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { empresaOError, proyeccion } from "@/lib/datos";
import { formatearCLP } from "@/lib/dinero";
import { fechaCorta, fechaMedia } from "@/lib/fechas";
import { DIAS_RIESGO, SUPUESTOS } from "@/lib/flujo";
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
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong>Alerta de descalce:</strong> con estos supuestos la caja queda en negativo en la semana {negativa} (
            {fechaMedia(r.semanas[negativa - 1].inicio)} al {fechaMedia(r.semanas[negativa - 1].fin)}). Punto más bajo:{" "}
            {formatearCLP(r.saldoMinimo.monto)} en la semana {r.saldoMinimo.semana}.
          </span>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            Con estos supuestos la caja se mantiene positiva los próximos 90 días. Punto más bajo:{" "}
            {formatearCLP(r.saldoMinimo.monto)}
            {r.saldoMinimo.semana > 0 ? ` en la semana ${r.saldoMinimo.semana}` : " (hoy)"}.
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Cifra titulo="Saldo hoy" monto={r.saldoInicial} detalle={p.tieneSaldo ? "En tus cuentas" : "Sin saldo informado"} tono={p.tieneSaldo ? "normal" : "atencion"} />
        <Cifra titulo="+ Cobros esperados" monto={r.totales.cobros} tono="positivo" />
        <Cifra titulo="− Proveedores" monto={r.totales.pagos} tono="negativo" />
        <Cifra titulo="− Gastos fijos" monto={r.totales.gastos} tono="negativo" />
        <Cifra titulo="= Saldo en 90 días" monto={r.saldoFinal} tono={r.saldoFinal < 0 ? "negativo" : "positivo"} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Semana a semana</CardTitle>
          <CardDescription>Pasa el cursor sobre los puntos y las barras para ver los montos.</CardDescription>
        </CardHeader>
        <CardContent>
          <GraficoFlujo semanas={r.semanas} saldoInicial={r.saldoInicial} />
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
                <TableRow key={s.numero} className={cn(s.saldoFinal < 0 && "bg-red-50/60 dark:bg-red-950/30")}>
                  <TableCell>
                    <span className="font-medium">{s.numero}</span>{" "}
                    <span className="text-muted-foreground text-xs">
                      {fechaCorta(s.inicio)} – {fechaCorta(s.fin)}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{formatearCLP(s.saldoInicial)}</TableCell>
                  <TableCell className="text-right font-mono text-emerald-700 tabular-nums dark:text-emerald-400">
                    {s.cobros ? formatearCLP(s.cobros) : "—"}
                  </TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{s.pagos ? formatearCLP(-s.pagos) : "—"}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{s.gastos ? formatearCLP(-s.gastos) : "—"}</TableCell>
                  <TableCell
                    className={cn("text-right font-mono font-semibold tabular-nums", s.saldoFinal < 0 && "text-destructive")}
                  >
                    {formatearCLP(s.saldoFinal)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total 90 días</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatearCLP(r.saldoInicial)}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatearCLP(r.totales.cobros)}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatearCLP(-r.totales.pagos)}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatearCLP(-r.totales.gastos)}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatearCLP(r.saldoFinal)}</TableCell>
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
      <div className="font-mono font-medium">{valor}</div>
    </div>
  );
}
