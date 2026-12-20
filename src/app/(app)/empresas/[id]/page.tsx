import { ArrowDownLeft, ArrowUpRight, ChevronRight, Gauge, HandCoins, Landmark, Receipt, Scale, TrendingUp, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Aviso } from "@/components/aviso";
import { AvisoF29 } from "@/components/aviso-f29";
import { BarraVencido, Cifra } from "@/components/cifra";
import { BarraAntiguedad, Variacion } from "@/components/indicadores-ui";
import { Cargando, Encabezado } from "@/components/encabezado";
import { GraficoFlujo } from "@/components/grafico-flujo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  documentosPendientes,
  empresaOError,
  cuadreF29,
  indicadoresGestion,
  TRAMOS,
  totalesPorTramo,
} from "@/lib/datos";
import { alertaF29 } from "@/lib/cuadre-f29";
import { formatearCLP, formatearCLPCorto } from "@/lib/dinero";
import { fechaMedia, hoyChile, sumarDias } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { Vacio } from "@/components/vacio";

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

  const [docs, { proyeccion: p, indicadores: k }, sugeridas, mes, cuadre] = await Promise.all([
    documentosPendientes(id),
    indicadoresGestion(id),
    supabase
      .from("conciliaciones")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", id)
      .eq("estado", "sugerida"),
    supabase.rpc("resumen_movimientos", { p_empresa_id: id, p_desde: sumarDias(hoyChile(), -29) }),
    cuadreF29(id),
  ]);
  const f29 = alertaF29(cuadre.meses, cuadre.hoy);

  const cobrar = totalesPorTramo(docs.filter((d) => d.direccion === "venta"));
  const pagar = totalesPorTramo(docs.filter((d) => d.direccion === "compra"));
  const r = p.resultado;
  const nSugeridas = sugeridas.count ?? 0;
  const ultimos30 = mes.data?.[0] ?? { ingresos: 0, gastos: 0, neto: 0, movimientos: 0 };
  const base = `/empresas/${id}`;

  return (
    <>
      <Encabezado
        antetitulo="Resumen"
        titulo={empresa.nombre}
        bajada={`Así está tu caja hoy, ${fechaMedia(p.hoy)}.`}
      >
        <Button asChild variant="outline">
          <Link href={`${base}/gestion`}>
            <Gauge /> Indicadores de gestión
          </Link>
        </Button>
        <Button asChild>
          <Link href={`${base}/importar`}>
            <Upload /> Importar archivos
          </Link>
        </Button>
      </Encabezado>

      {(r.primeraSemanaNegativa !== null || !p.tieneSaldo || nSugeridas > 0 || f29) && (
        <div className="flex flex-col gap-2">
          {r.primeraSemanaNegativa !== null && (
            <Aviso tono="peligro" href={`${base}/flujo`} accion="Ver flujo">
              Según la proyección, la caja queda en negativo en la semana {r.primeraSemanaNegativa} (desde el{" "}
              {fechaMedia(r.semanas[r.primeraSemanaNegativa - 1].inicio)}).
            </Aviso>
          )}
          {!p.tieneSaldo && (
            <Aviso tono="aviso" href={`${base}/flujo`} accion="Ingresar saldo">
              Aún no hay un saldo bancario informado: el flujo parte desde $0. Ingrésalo o importa una cartola con
              columna Saldo.
            </Aviso>
          )}
          {f29 && <AvisoF29 alerta={f29} base={base} />}
          {nSugeridas > 0 && (
            <Aviso tono="info" href={`${base}/conciliacion`} accion="Revisar">
              Hay {nSugeridas} {nSugeridas === 1 ? "pago sugerido" : "pagos sugeridos"} esperando tu confirmación.
            </Aviso>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Cifra
          titulo="Te deben"
          monto={cobrar.total}
          icono={<HandCoins />}
          acento="verde"
          tendencia={{ valores: k.tendencia.porCobrar, etiqueta: "Por cobrar, últimas 12 semanas" }}
        >
          <BarraVencido vencido={cobrar.vencido} total={cobrar.total} etiqueta="vencido" />
          <Link href={`${base}/cobrar`} className="mt-2 inline-block hover:underline">
            <span className="text-foreground font-medium">{formatearCLP(cobrar.vencido)}</span> vencido
          </Link>
        </Cifra>
        <Cifra
          titulo="Debes"
          monto={pagar.total}
          icono={<Receipt />}
          acento="naranjo"
          tendencia={{ valores: k.tendencia.porPagar, etiqueta: "Por pagar, últimas 12 semanas" }}
        >
          <BarraVencido vencido={pagar.vencido} total={pagar.total} etiqueta="vencido" />
          <Link href={`${base}/pagar`} className="mt-2 inline-block hover:underline">
            <span className="text-foreground font-medium">{formatearCLP(pagar.vencido)}</span> vencido
          </Link>
        </Cifra>
        <Cifra
          titulo="Saldo en banco hoy"
          monto={p.tieneSaldo ? r.saldoInicial : null}
          icono={<Landmark />}
          acento="azul"
          tendencia={k.tendencia.banco ? { valores: k.tendencia.banco, etiqueta: "Saldo en banco, últimas 12 semanas" } : null}
        >
          {p.tieneSaldo ? (
            <Variacion actual={k.banco.actual} anterior={k.banco.anterior} formato="clp" mejorSi="sube" />
          ) : (
            "Sin saldo informado"
          )}
        </Cifra>
        <Cifra
          titulo="Caja en 90 días (estimada)"
          monto={r.saldoFinal}
          destacada
          tono={r.saldoFinal < 0 ? "negativo" : "normal"}
          icono={<TrendingUp />}
        >
          <Variacion actual={r.saldoFinal} anterior={r.saldoInicial} formato="clp" mejorSi="sube" contra="vs saldo de hoy" destacada />
          <div className="mt-1">
            Punto más bajo: {formatearCLPCorto(r.saldoMinimo.monto)}
            {r.saldoMinimo.semana > 0 ? ` en la semana ${r.saldoMinimo.semana}` : " (hoy)"}
          </div>
        </Cifra>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1.5">
              <CardTitle>Flujo de caja proyectado</CardTitle>
              <CardDescription>Barras: lo que entra y sale cada semana. Línea: saldo acumulado, próximos 90 días.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="text-primary -mr-2">
              <Link href={`${base}/flujo`}>
                Detalle y supuestos <ChevronRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <GraficoFlujo semanas={r.semanas} saldoInicial={r.saldoInicial} hoy={p.hoy} compacto />
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Antigüedad de lo que te deben</CardTitle>
            <CardDescription>Facturas de venta pendientes, por días de atraso.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {cobrar.total > 0 && (
              <BarraAntiguedad
                sinLeyenda
                total={cobrar.total}
                tramos={TRAMOS.map((tr) => ({
                  etiqueta: tr.etiqueta,
                  monto: cobrar.porTramo[tr.id].monto,
                  montoTexto: formatearCLPCorto(cobrar.porTramo[tr.id].monto),
                  cantidad: cobrar.porTramo[tr.id].cantidad,
                }))}
              />
            )}
            {cobrar.total === 0 ? (
              <Vacio icono={HandCoins} titulo="No hay facturas por cobrar">
                Importa el Registro de Ventas del SII para verlas aquí.
              </Vacio>
            ) : (
              TRAMOS.map((t, i) => {
                const v = cobrar.porTramo[t.id];
                return (
                  <Link key={t.id} href={`${base}/cobrar?tramo=${t.id}`} className="group hover:bg-muted/50 -mx-2 block rounded-md px-2 py-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 group-hover:underline">
                        <span className={cn("size-2 rounded-full", COLOR_TRAMO[i])} aria-hidden="true" />
                        {t.etiqueta}
                        <span className="text-muted-foreground text-xs">
                          {v.cantidad} {v.cantidad === 1 ? "doc." : "docs."}
                        </span>
                      </span>
                      <span className="cifras font-medium">{formatearCLP(v.monto)}</span>
                    </div>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Movimientos del banco, últimos 30 días</CardTitle>
          <CardDescription>Lo que efectivamente entró y salió de tus cuentas.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <Dato titulo="Ingresos" valor={Number(ultimos30.ingresos)} icono={<ArrowDownLeft />} acento="verde" />
          <Dato titulo="Gastos" valor={Number(ultimos30.gastos)} icono={<ArrowUpRight />} acento="naranjo" />
          <Dato
            titulo="Neto"
            valor={Number(ultimos30.neto)}
            icono={<Scale />}
            acento="azul"
            className={Number(ultimos30.neto) < 0 ? "text-negativo" : ""}
          />
        </CardContent>
      </Card>
    </>
  );
}

const COLOR_TRAMO = ["bg-estado-bien", "bg-estado-aviso", "bg-estado-serio", "bg-estado-critico"];

const ACENTO_DATO = {
  verde: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  naranjo: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  azul: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
};

function Dato({
  titulo,
  valor,
  icono,
  acento,
  className,
}: {
  titulo: string;
  valor: number;
  icono: React.ReactNode;
  acento: keyof typeof ACENTO_DATO;
  className?: string;
}) {
  return (
    <div className="bg-muted/40 flex items-center gap-3 rounded-lg border p-4">
      <span className={cn("flex size-9 items-center justify-center rounded-lg [&_svg]:size-4", ACENTO_DATO[acento])}>
        {icono}
      </span>
      <div>
        <div className="text-muted-foreground text-sm">{titulo}</div>
        <div className={cn("text-xl font-semibold tracking-tight", className)}>{formatearCLP(valor)}</div>
      </div>
    </div>
  );
}
