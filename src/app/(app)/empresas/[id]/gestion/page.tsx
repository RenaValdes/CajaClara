import { ArrowDownLeft, ArrowUpRight, CalendarRange, Clock, Droplets, PieChart, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";

import { Aviso } from "@/components/aviso";
import { AvisoF29 } from "@/components/aviso-f29";
import { Cifra } from "@/components/cifra";
import { Cargando, Encabezado } from "@/components/encabezado";
import { GraficoFlujo } from "@/components/grafico-flujo";
import { BarraAntiguedad, Variacion } from "@/components/indicadores-ui";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cuadreF29, documentosPendientes, empresaOError, indicadoresGestion, TRAMOS, totalesPorTramo } from "@/lib/datos";
import { alertaF29 } from "@/lib/cuadre-f29";
import { formatearCLP, formatearCLPCorto } from "@/lib/dinero";
import { fechaMedia } from "@/lib/fechas";
import { SUPUESTO_PESIMISTA } from "@/lib/flujo";
import { DIAS_COMPARACION, DIAS_VENTAS_DSO } from "@/lib/indicadores";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Gestión · CajaClara" };

export default function GestionPage({ params }: PageProps<"/empresas/[id]/gestion">) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}

const decimal = (v: number, d = 1) => v.toLocaleString("es-CL", { maximumFractionDigits: d, minimumFractionDigits: d });

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const empresa = await empresaOError(id);
  const [{ proyeccion: p, indicadores: k }, docs, cuadre] = await Promise.all([
    indicadoresGestion(id),
    documentosPendientes(id),
    cuadreF29(id),
  ]);
  const f29 = alertaF29(cuadre.meses, cuadre.hoy);
  const r = p.resultado;
  const pes = p.pesimista;
  const cobrar = totalesPorTramo(docs.filter((d) => d.direccion === "venta"));
  const pagar = totalesPorTramo(docs.filter((d) => d.direccion === "compra"));
  const t = k.tendencia;

  return (
    <>
      <Encabezado
        antetitulo="Indicadores de gestión"
        titulo={empresa.nombre}
        bajada={
          <>
            RUT {empresa.rut} · Período del <strong className="text-foreground font-medium">{fechaMedia(k.periodo.desde)}</strong> al{" "}
            <strong className="text-foreground font-medium">{fechaMedia(k.periodo.hasta)}</strong>, comparado con los {DIAS_COMPARACION} días
            anteriores.
          </>
        }
      >
        <span className="bg-card text-muted-foreground inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
          <CalendarRange className="size-4" /> Últimos {DIAS_COMPARACION} días
        </span>
      </Encabezado>

      {!p.tieneSaldo && (
        <Aviso tono="aviso" href={`/empresas/${id}/flujo`} accion="Ingresar saldo">
          Sin saldo bancario informado no se puede calcular la liquidez ni la tendencia del banco.
        </Aviso>
      )}
      {f29 && <AvisoF29 alerta={f29} base={`/empresas/${id}`} />}

      <section aria-label="Indicadores principales" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Cifra
          titulo="Días promedio de cobro (DSO)"
          monto={null}
          valor={k.dso.actual === null ? "—" : `${k.dso.actual} días`}
          icono={<Clock />}
          acento="azul"
        >
          <Variacion actual={k.dso.actual} anterior={k.dso.anterior} formato="dias" mejorSi="baja" />
        </Cifra>
        <Cifra
          titulo="Cartera vencida"
          monto={null}
          valor={k.pctVencido.actual === null ? "—" : `${decimal(k.pctVencido.actual)}%`}
          icono={<PieChart />}
          acento="naranjo"
          tono={(k.pctVencido.actual ?? 0) >= 30 ? "atencion" : "normal"}
        >
          <Variacion actual={k.pctVencido.actual} anterior={k.pctVencido.anterior} formato="pct" mejorSi="baja" />
          <div className="mt-1">de lo que te deben: {formatearCLP(cobrar.vencido)} de {formatearCLP(cobrar.total)}</div>
        </Cifra>
        <Cifra
          titulo="Liquidez inmediata"
          monto={null}
          valor={k.liquidez.actual === null ? "—" : `${decimal(k.liquidez.actual, 2)} veces`}
          icono={<Droplets />}
          acento="azul"
          tono={k.liquidez.actual !== null && k.liquidez.actual < 1 ? "negativo" : "normal"}
        >
          <Variacion actual={k.liquidez.actual} anterior={k.liquidez.anterior} formato="veces" mejorSi="sube" />
          <div className="mt-1">(banco + por cobrar) ÷ por pagar</div>
        </Cifra>
        <Cifra
          titulo="Cobros del período"
          monto={k.cobros.actual}
          icono={<ArrowDownLeft />}
          acento="verde"
          tendencia={{ valores: t.cobros, etiqueta: "Cobros por semana, últimas 12 semanas" }}
        >
          <Variacion actual={k.cobros.actual} anterior={k.cobros.anterior} formato="clp" mejorSi="sube" />
        </Cifra>
        <Cifra
          titulo="Pagos del período"
          monto={k.pagos.actual}
          icono={<ArrowUpRight />}
          acento="naranjo"
          tendencia={{ valores: t.pagos, etiqueta: "Pagos por semana, últimas 12 semanas" }}
        >
          <Variacion actual={k.pagos.actual} anterior={k.pagos.anterior} formato="clp" mejorSi="neutro" />
          <div className="mt-1">
            Neto del período:{" "}
            <span className={cn("font-medium", (k.cobros.actual ?? 0) - (k.pagos.actual ?? 0) < 0 ? "text-negativo" : "text-foreground")}>
              {formatearCLP((k.cobros.actual ?? 0) - (k.pagos.actual ?? 0))}
            </span>
          </div>
        </Cifra>
        <Cifra
          titulo="Caja proyectada a 90 días"
          monto={r.saldoFinal}
          icono={<TrendingUp />}
          destacada
          tono={r.saldoFinal < 0 ? "negativo" : "normal"}
        >
          <Variacion actual={r.saldoFinal} anterior={r.saldoInicial} formato="clp" mejorSi="sube" contra="vs saldo de hoy" destacada />
          <div className="mt-1">Pesimista: {formatearCLP(pes.saldoFinal)}</div>
        </Cifra>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Flujo de caja proyectado: escenario base y pesimista</CardTitle>
          <CardDescription>
            Barras: lo que entra y sale cada semana. Líneas: el saldo acumulado. Pasa el cursor o usa las flechas para ver los montos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <GraficoFlujo semanas={r.semanas} pesimista={pes.semanas} saldoInicial={r.saldoInicial} hoy={p.hoy} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Resumen titulo="Punto más bajo (base)" valor={r.saldoMinimo.monto} detalle={r.saldoMinimo.semana ? `Semana ${r.saldoMinimo.semana}` : "Hoy"} />
            <Resumen titulo="Punto más bajo (pesimista)" valor={pes.saldoMinimo.monto} detalle={pes.saldoMinimo.semana ? `Semana ${pes.saldoMinimo.semana}` : "Hoy"} />
            <Resumen
              titulo="Primera semana en negativo"
              texto={
                r.primeraSemanaNegativa
                  ? `Base: semana ${r.primeraSemanaNegativa}`
                  : pes.primeraSemanaNegativa
                    ? "Base: ninguna"
                    : "Ninguna"
              }
              detalle={pes.primeraSemanaNegativa ? `Pesimista: semana ${pes.primeraSemanaNegativa}` : "Pesimista: ninguna"}
            />
          </div>
          <p className="text-muted-foreground text-xs">{SUPUESTO_PESIMISTA}</p>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Antigüedad de lo que te deben</CardTitle>
            <CardDescription>{formatearCLP(cobrar.total)} en facturas de venta pendientes.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarraAntiguedad
              total={cobrar.total}
              tramos={TRAMOS.map((tr) => ({ etiqueta: tr.etiqueta, monto: cobrar.porTramo[tr.id].monto, montoTexto: formatearCLPCorto(cobrar.porTramo[tr.id].monto), cantidad: cobrar.porTramo[tr.id].cantidad }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Antigüedad de lo que debes</CardTitle>
            <CardDescription>{formatearCLP(pagar.total)} en facturas de compra pendientes.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarraAntiguedad
              total={pagar.total}
              tramos={TRAMOS.map((tr) => ({ etiqueta: tr.etiqueta, monto: pagar.porTramo[tr.id].monto, montoTexto: formatearCLPCorto(pagar.porTramo[tr.id].monto), cantidad: pagar.porTramo[tr.id].cantidad }))}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Caja del período</CardTitle>
            <CardDescription>Movimientos del banco, últimos {DIAS_COMPARACION} días vs los {DIAS_COMPARACION} anteriores.</CardDescription>
          </CardHeader>
          <CardContent>
            <TablaComparativa
              filas={[
                { concepto: "Saldo inicial", anterior: k.banco.anterior === null ? null : k.banco.anterior - (k.cobros.anterior ?? 0) + (k.pagos.anterior ?? 0), actual: k.banco.anterior, sub: true },
                { concepto: "+ Cobros", anterior: k.cobros.anterior, actual: k.cobros.actual },
                { concepto: "− Pagos", anterior: k.pagos.anterior === null ? null : -k.pagos.anterior, actual: k.pagos.actual === null ? null : -k.pagos.actual },
                { concepto: "= Variación de caja", anterior: (k.cobros.anterior ?? 0) - (k.pagos.anterior ?? 0), actual: (k.cobros.actual ?? 0) - (k.pagos.actual ?? 0), sub: true },
              ]}
              total={{ concepto: "Saldo final", anterior: k.banco.anterior, actual: k.banco.actual }}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Cartera</CardTitle>
            <CardDescription>Foto al {fechaMedia(k.hoy)} vs al {fechaMedia(k.corteAnterior)}.</CardDescription>
          </CardHeader>
          <CardContent>
            <TablaComparativa
              etiquetas={["Hace 30 días", "Hoy"]}
              filas={[
                { concepto: "Por cobrar", anterior: k.porCobrar.anterior, actual: k.porCobrar.actual },
                { concepto: "− Por pagar", anterior: k.porPagar.anterior === null ? null : -k.porPagar.anterior, actual: k.porPagar.actual === null ? null : -k.porPagar.actual },
                { concepto: "+ Banco", anterior: k.banco.anterior, actual: k.banco.actual },
              ]}
              total={{
                concepto: "Posición neta",
                anterior: k.banco.anterior === null ? null : k.banco.anterior + (k.porCobrar.anterior ?? 0) - (k.porPagar.anterior ?? 0),
                actual: k.banco.actual === null ? null : k.banco.actual + (k.porCobrar.actual ?? 0) - (k.porPagar.actual ?? 0),
              }}
            />
          </CardContent>
        </Card>
      </div>

      <Card className="bg-muted/30">
        <CardHeader>
          <CardTitle className="text-base">Cómo se calcula cada indicador</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="text-muted-foreground grid gap-x-8 gap-y-3 text-sm md:grid-cols-2">
            <Definicion termino="DSO">
              Lo que te deben hoy ÷ ventas facturadas de los últimos {DIAS_VENTAS_DSO} días × {DIAS_VENTAS_DSO}. Mientras más bajo, más rápido cobras.
            </Definicion>
            <Definicion termino="Cartera vencida">Parte de lo que te deben cuyo vencimiento ya pasó.</Definicion>
            <Definicion termino="Liquidez inmediata">
              (Saldo en banco + por cobrar) ÷ por pagar a proveedores. Bajo 1 vez, lo que tienes y te deben no alcanza para lo que debes. No incluye
              sueldos ni impuestos por pagar.
            </Definicion>
            <Definicion termino="Cobros y pagos">Abonos y cargos de la cartola en el período.</Definicion>
            <Definicion termino="Mes anterior">
              Se reconstruye la foto de hace {DIAS_COMPARACION} días con las fechas de emisión y los pagos confirmados en Conciliación.
            </Definicion>
            <Definicion termino="Caja a 90 días">Escenario base del Flujo 90 días; el pesimista atrasa los cobros. Ver supuestos en Flujo 90 días.</Definicion>
          </dl>
        </CardContent>
      </Card>
    </>
  );
}

function Definicion({ termino, children }: { termino: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-foreground font-medium">{termino}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Resumen({ titulo, valor, texto, detalle }: { titulo: string; valor?: number; texto?: string; detalle: string }) {
  return (
    <div className="bg-muted/40 rounded-lg border px-4 py-3">
      <div className="text-muted-foreground text-xs">{titulo}</div>
      <div className={cn("text-lg font-semibold tracking-tight", valor !== undefined && valor < 0 && "text-negativo")}>
        {valor !== undefined ? formatearCLP(valor) : texto}
      </div>
      <div className="text-muted-foreground text-xs">{detalle}</div>
    </div>
  );
}

type Fila = { concepto: string; anterior: number | null; actual: number | null; sub?: boolean };

/** Tabla ejecutiva: montos a la derecha, negativos en rojo, subtotales y total en negrita. */
function TablaComparativa({
  filas,
  total,
  etiquetas = ["Anterior", "Actual"],
}: {
  filas: Fila[];
  total: Fila;
  etiquetas?: [string, string];
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Concepto</TableHead>
          <TableHead className="text-right">{etiquetas[0]}</TableHead>
          <TableHead className="text-right">{etiquetas[1]}</TableHead>
          <TableHead className="text-right">Variación</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {filas.map((f) => (
          <FilaTabla key={f.concepto} fila={f} />
        ))}
      </TableBody>
      <TableFooter>
        <FilaTabla fila={{ ...total, sub: true }} />
      </TableFooter>
    </Table>
  );
}

function FilaTabla({ fila }: { fila: Fila }) {
  const delta = fila.actual !== null && fila.anterior !== null ? fila.actual - fila.anterior : null;
  const celda = (v: number | null) => (
    <TableCell className={cn("text-right", fila.sub && "font-semibold", v !== null && v < 0 && "text-negativo")}>
      {v === null ? "—" : formatearCLP(v)}
    </TableCell>
  );
  return (
    <TableRow className={cn(fila.sub && "bg-muted/30")}>
      <TableCell className={cn(fila.sub && "font-semibold")}>{fila.concepto}</TableCell>
      {celda(fila.anterior)}
      {celda(fila.actual)}
      <TableCell className="text-muted-foreground text-right text-xs">
        {delta === null ? "—" : `${delta > 0 ? "▲ " : delta < 0 ? "▼ " : ""}${formatearCLPCorto(Math.abs(delta))}`}
      </TableCell>
    </TableRow>
  );
}
