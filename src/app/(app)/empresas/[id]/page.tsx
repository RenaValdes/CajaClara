import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatearCLP } from "@/lib/dinero";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Resumen · CajaClara" };

const PERIODOS = {
  todo: { etiqueta: "Todo", dias: null },
  "30": { etiqueta: "Últimos 30 días", dias: 30 },
  "90": { etiqueta: "Últimos 90 días", dias: 90 },
} as const;
type Periodo = keyof typeof PERIODOS;

const fechaCorta = new Intl.DateTimeFormat("es-CL", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const mostrarFecha = (iso: string) => fechaCorta.format(new Date(`${iso}T00:00:00Z`));

/** Fecha de hoy en Chile, en formato AAAA-MM-DD, menos n días. */
function haceDias(n: number): string {
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
  const d = new Date(`${hoy}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

export default function ResumenPage({ params, searchParams }: PageProps<"/empresas/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Cargando…</p>}>
        <Resumen params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Resumen({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const periodo: Periodo = typeof sp.periodo === "string" && sp.periodo in PERIODOS
    ? (sp.periodo as Periodo)
    : "todo";
  const dias = PERIODOS[periodo].dias;
  const desde = dias === null ? null : haceDias(dias);

  const supabase = await createClient();
  const { data: empresa } = await supabase
    .from("empresas")
    .select("id, nombre")
    .eq("id", id)
    .maybeSingle();
  if (!empresa) notFound();

  let ultimos = supabase
    .from("movimientos_bancarios")
    .select("id, fecha, descripcion, monto")
    .eq("empresa_id", id)
    .order("fecha", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(10);
  if (desde) ultimos = ultimos.gte("fecha", desde);

  const [{ data: filas, error }, { data: movimientos }] = await Promise.all([
    supabase.rpc("resumen_movimientos", { p_empresa_id: id, p_desde: desde }),
    ultimos,
  ]);
  if (error) throw new Error("No pudimos calcular el resumen.");
  const r = filas?.[0] ?? { ingresos: 0, gastos: 0, neto: 0, movimientos: 0 };

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/inicio" className="text-muted-foreground text-sm hover:underline">
            ← Tus empresas
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight">{empresa.nombre}</h1>
        </div>
        <Button asChild>
          <Link href={`/empresas/${id}/importar`}>Importar cartola</Link>
        </Button>
      </header>

      <nav className="flex gap-2" aria-label="Período">
        {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
          <Button key={p} asChild size="sm" variant={p === periodo ? "default" : "outline"}>
            <Link href={p === "todo" ? `/empresas/${id}` : `/empresas/${id}?periodo=${p}`}>
              {PERIODOS[p].etiqueta}
            </Link>
          </Button>
        ))}
      </nav>

      {Number(r.movimientos) === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Todavía no hay movimientos en este período</CardTitle>
            <CardDescription>
              Importa una cartola del banco para ver cuánto entró y cuánto salió.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Cifra titulo="Ingresos" monto={Number(r.ingresos)} detalle="Abonos en la cuenta" />
            <Cifra titulo="Gastos" monto={Number(r.gastos)} detalle="Cargos en la cuenta" />
            <Cifra
              titulo="Neto"
              monto={Number(r.neto)}
              detalle={Number(r.neto) >= 0 ? "Entró más de lo que salió" : "Salió más de lo que entró"}
              destacado
            />
          </div>
          <p className="text-muted-foreground text-sm">
            {Number(r.movimientos)} movimientos de la cartola, del{" "}
            {mostrarFecha(r.primera_fecha)} al {mostrarFecha(r.ultima_fecha)}. Es lo que pasó por
            la cuenta: no incluye facturas por cobrar ni por pagar.
          </p>

          <Card>
            <CardHeader>
              <CardTitle>Últimos movimientos</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {(movimientos ?? []).map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-4 py-2">
                    <span className="text-muted-foreground w-24 shrink-0">{mostrarFecha(m.fecha)}</span>
                    <span className="flex-1 truncate">{m.descripcion}</span>
                    <span
                      className={cn(
                        "font-mono tabular-nums",
                        m.monto < 0 ? "text-destructive" : "text-emerald-700 dark:text-emerald-400",
                      )}
                    >
                      {formatearCLP(m.monto)}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </>
  );
}

function Cifra({
  titulo,
  monto,
  detalle,
  destacado = false,
}: {
  titulo: string;
  monto: number;
  detalle: string;
  destacado?: boolean;
}) {
  return (
    <Card className={cn("gap-2", destacado && "border-primary")}>
      <CardHeader>
        <CardDescription>{titulo}</CardDescription>
        <CardTitle
          className={cn(
            "font-mono text-2xl tabular-nums",
            destacado && monto < 0 && "text-destructive",
          )}
        >
          {formatearCLP(monto)}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-muted-foreground text-xs">{detalle}</CardContent>
    </Card>
  );
}
