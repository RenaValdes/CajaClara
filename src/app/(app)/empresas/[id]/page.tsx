import { ChevronRight, GitCompare, HandCoins, Landmark, Receipt, TrendingUp, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Cifra } from "@/components/cifra";
import { Cargando, Encabezado } from "@/components/encabezado";
import { GraficoFlujo } from "@/components/grafico-flujo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  documentosPendientes,
  empresaOError,
  proyeccion,
  TRAMOS,
  totalesPorTramo,
} from "@/lib/datos";
import { formatearCLP, formatearCLPCorto } from "@/lib/dinero";
import { fechaMedia, hoyChile, sumarDias } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inicio · CajaClara" };

export default function InicioEmpresaPage({ params }: PageProps<"/empresas/[id]">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Panel params={params} />
    </Suspense>
  );
}

async function Panel({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const empresa = await empresaOError(id);
  const supabase = await createClient();

  const [docs, p, sugeridas, mes] = await Promise.all([
    documentosPendientes(id),
    proyeccion(id),
    supabase
      .from("conciliaciones")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", id)
      .eq("estado", "sugerida"),
    supabase.rpc("resumen_movimientos", { p_empresa_id: id, p_desde: sumarDias(hoyChile(), -29) }),
  ]);

  const cobrar = totalesPorTramo(docs.filter((d) => d.direccion === "venta"));
  const pagar = totalesPorTramo(docs.filter((d) => d.direccion === "compra"));
  const r = p.resultado;
  const nSugeridas = sugeridas.count ?? 0;
  const ultimos30 = mes.data?.[0] ?? { ingresos: 0, gastos: 0, neto: 0, movimientos: 0 };
  const base = `/empresas/${id}`;

  return (
    <>
      <Encabezado
        titulo={empresa.nombre}
        bajada={`Así está tu caja hoy, ${fechaMedia(p.hoy)}.`}
      />

      {(r.primeraSemanaNegativa !== null || !p.tieneSaldo || nSugeridas > 0) && (
        <div className="flex flex-col gap-2">
          {r.primeraSemanaNegativa !== null && (
            <Aviso tono="peligro" href={`${base}/flujo`}>
              Según la proyección, la caja queda en negativo en la semana {r.primeraSemanaNegativa} (desde el{" "}
              {fechaMedia(r.semanas[r.primeraSemanaNegativa - 1].inicio)}). Revisa el flujo a 90 días.
            </Aviso>
          )}
          {!p.tieneSaldo && (
            <Aviso tono="aviso" href={`${base}/flujo`}>
              Aún no hay un saldo bancario informado: el flujo parte desde $0. Ingrésalo en Flujo 90 días o
              importa una cartola con columna Saldo.
            </Aviso>
          )}
          {nSugeridas > 0 && (
            <Aviso tono="info" href={`${base}/conciliacion`}>
              Hay {nSugeridas} {nSugeridas === 1 ? "pago sugerido" : "pagos sugeridos"} esperando tu
              confirmación en Conciliación.
            </Aviso>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra titulo="Te deben" monto={cobrar.total} icono={<HandCoins className="size-4" />}>
          <Link href={`${base}/cobrar`} className="hover:underline">
            {formatearCLP(cobrar.vencido)} vencido
          </Link>
        </Cifra>
        <Cifra titulo="Debes" monto={pagar.total} icono={<Receipt className="size-4" />}>
          <Link href={`${base}/pagar`} className="hover:underline">
            {formatearCLP(pagar.vencido)} vencido
          </Link>
        </Cifra>
        <Cifra
          titulo="Saldo en banco hoy"
          monto={p.tieneSaldo ? r.saldoInicial : null}
          icono={<Landmark className="size-4" />}
          detalle={
            p.tieneSaldo
              ? `${p.cuentas.length} ${p.cuentas.length === 1 ? "cuenta" : "cuentas"}`
              : "Sin saldo informado"
          }
        />
        <Cifra
          titulo="Caja en 90 días (estimada)"
          monto={r.saldoFinal}
          tono={r.saldoFinal < 0 ? "negativo" : "positivo"}
          icono={<TrendingUp className="size-4" />}
          detalle={`Punto más bajo: ${formatearCLPCorto(r.saldoMinimo.monto)}${
            r.saldoMinimo.semana > 0 ? ` (semana ${r.saldoMinimo.semana})` : " (hoy)"
          }`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Flujo de caja proyectado</CardTitle>
            <CardDescription>Saldo estimado al cierre de cada semana, próximos 90 días.</CardDescription>
          </CardHeader>
          <CardContent>
            <GraficoFlujo semanas={r.semanas} saldoInicial={r.saldoInicial} compacto />
            <Button asChild variant="link" className="px-0">
              <Link href={`${base}/flujo`}>
                Ver detalle y supuestos <ChevronRight />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Antigüedad de lo que te deben</CardTitle>
            <CardDescription>Saldo pendiente de facturas de venta, por días de atraso.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {TRAMOS.map((t, i) => {
              const v = cobrar.porTramo[t.id];
              const pct = cobrar.total > 0 ? (v.monto / cobrar.total) * 100 : 0;
              return (
                <Link key={t.id} href={`${base}/cobrar?tramo=${t.id}`} className="group block">
                  <div className="flex justify-between text-sm">
                    <span className="group-hover:underline">{t.etiqueta}</span>
                    <span className="font-mono tabular-nums">{formatearCLP(v.monto)}</span>
                  </div>
                  <div className="bg-muted mt-1 h-2 overflow-hidden rounded-full">
                    <div
                      className={cn("h-full rounded-full", COLOR_TRAMO[i])}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos del banco, últimos 30 días</CardTitle>
          <CardDescription>Lo que efectivamente entró y salió de tus cuentas.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <Dato titulo="Ingresos" valor={Number(ultimos30.ingresos)} className="text-emerald-700 dark:text-emerald-400" />
          <Dato titulo="Gastos" valor={Number(ultimos30.gastos)} className="text-destructive" />
          <Dato
            titulo="Neto"
            valor={Number(ultimos30.neto)}
            className={Number(ultimos30.neto) < 0 ? "text-destructive" : ""}
          />
        </CardContent>
      </Card>

      <Card className="bg-muted/30">
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm">
            <GitCompare className="text-muted-foreground size-5" />
            Para que esto esté al día, importa la cartola y el RCV del mes y confirma los pagos sugeridos.
          </div>
          <Button asChild>
            <Link href={`${base}/importar`}>Importar archivos</Link>
          </Button>
        </CardContent>
      </Card>
    </>
  );
}

const COLOR_TRAMO = ["bg-emerald-500", "bg-amber-400", "bg-orange-500", "bg-red-600"];

function Dato({ titulo, valor, className }: { titulo: string; valor: number; className?: string }) {
  return (
    <div>
      <div className="text-muted-foreground text-sm">{titulo}</div>
      <div className={cn("font-mono text-xl font-semibold tabular-nums", className)}>{formatearCLP(valor)}</div>
    </div>
  );
}

function Aviso({
  tono,
  href,
  children,
}: {
  tono: "peligro" | "aviso" | "info";
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm transition-colors",
        tono === "peligro" && "border-red-200 bg-red-50 text-red-900 hover:bg-red-100 dark:border-red-900 dark:bg-red-950 dark:text-red-200",
        tono === "aviso" && "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200",
        tono === "info" && "border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200",
      )}
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </Link>
  );
}
