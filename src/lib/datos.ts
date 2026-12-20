import "server-only";

import { notFound } from "next/navigation";
import { cache } from "react";

import { cuadrarPeriodos, type DeclaracionF29, type DocumentoIva } from "@/lib/cuadre-f29";
import { hoyChile, sumarDias } from "@/lib/fechas";
import { ESCENARIO_PESIMISTA, proyectarFlujo, type Frecuencia, type GastoFijo } from "@/lib/flujo";
import { calcularIndicadores } from "@/lib/indicadores";
import { createClient } from "@/lib/supabase/server";

/**
 * Lecturas de datos para las pantallas. Todas pasan por el cliente de Supabase
 * con la sesión del usuario, así que el RLS filtra por empresa.
 * `cache` evita repetir la misma consulta dentro de un mismo request.
 */

export type Tramo = "al_dia" | "1_30" | "31_60" | "mas_60";
export const TRAMOS: { id: Tramo; etiqueta: string }[] = [
  { id: "al_dia", etiqueta: "Al día" },
  { id: "1_30", etiqueta: "1–30 días" },
  { id: "31_60", etiqueta: "31–60 días" },
  { id: "mas_60", etiqueta: "Más de 60 días" },
];

export type DocumentoPendiente = {
  id: string;
  contraparte_id: string | null;
  direccion: "venta" | "compra";
  tipo_dte: number;
  folio: number;
  rut_contraparte: string;
  razon_social: string;
  fecha_emision: string;
  vencimiento: string;
  vencimiento_estimado: boolean;
  total_con_signo: number;
  pagado: number;
  saldo: number;
  sugerido: number;
  dias_vencido: number;
  tramo: Tramo;
};

export type Cuenta = {
  id: string;
  banco: string;
  numero: string;
  alias: string | null;
  saldo_actual: number | null;
  saldo_actual_fecha: string | null;
  saldo_hoy: number | null;
  ultimo_movimiento: string | null;
};

export type GastoFijoFila = GastoFijo & { id: string };

export const obtenerEmpresa = cache(async (id: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("empresas").select("id, nombre, rut").eq("id", id).maybeSingle();
  return data as { id: string; nombre: string; rut: string } | null;
});

/** Empresa o 404 (también si el id no es tuyo: el RLS la oculta). */
export async function empresaOError(id: string) {
  const empresa = await obtenerEmpresa(id);
  if (!empresa) notFound();
  return empresa;
}

export const documentosPendientes = cache(async (empresaId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documentos_con_saldo")
    .select("*")
    .eq("empresa_id", empresaId)
    .gt("saldo", 0)
    .order("vencimiento", { ascending: true });
  if (error) throw new Error("No pudimos leer las facturas.");
  return (data ?? []) as DocumentoPendiente[];
});

export const cuentas = cache(async (empresaId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("saldos_cuentas")
    .select("*")
    .eq("empresa_id", empresaId)
    .order("banco");
  if (error) throw new Error("No pudimos leer las cuentas.");
  return (data ?? []) as Cuenta[];
});

export const gastosFijos = cache(async (empresaId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("gastos_recurrentes")
    .select("id, descripcion, categoria, monto, frecuencia, dia_pago, fecha_inicio, fecha_fin, activo")
    .eq("empresa_id", empresaId)
    .order("activo", { ascending: false })
    .order("monto", { ascending: false });
  if (error) throw new Error("No pudimos leer los gastos fijos.");
  return (data ?? []).map((g) => ({ ...g, frecuencia: g.frecuencia as Frecuencia })) as GastoFijoFila[];
});

/** Lee todas las filas, de a 1.000 (el máximo que entrega Supabase por consulta). */
async function todas<T>(
  pagina: (desde: number, hasta: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await pagina(desde, desde + 999);
    if (error) throw new Error("No pudimos leer los datos.");
    filas.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return filas;
  }
}

export const proyeccion = cache(async (empresaId: string) => {
  const [docs, ctas, gastos] = await Promise.all([
    documentosPendientes(empresaId),
    cuentas(empresaId),
    gastosFijos(empresaId),
  ]);
  const conSaldo = ctas.filter((c) => c.saldo_hoy !== null);
  const saldoHoy = conSaldo.reduce((t, c) => t + Number(c.saldo_hoy), 0);
  const hoy = hoyChile();
  const entrada = {
    hoy,
    saldoInicial: saldoHoy,
    documentos: docs.map((d) => ({
      direccion: d.direccion,
      saldo: Number(d.saldo),
      vencimiento: d.vencimiento,
      dias_vencido: d.dias_vencido,
    })),
    gastos: gastos.map((g) => ({ ...g, monto: Number(g.monto) })),
  };

  return {
    hoy,
    cuentas: ctas,
    cuentasSinSaldo: ctas.filter((c) => c.saldo_hoy === null),
    tieneSaldo: conSaldo.length > 0,
    resultado: proyectarFlujo(entrada),
    pesimista: proyectarFlujo({ ...entrada, escenario: ESCENARIO_PESIMISTA }),
  };
});

/**
 * Indicadores de gestión: todas las facturas (pagadas o no), los pagos
 * confirmados con la fecha del movimiento del banco, y la cartola.
 */
export const indicadoresGestion = cache(async (empresaId: string) => {
  const supabase = await createClient();
  const p = await proyeccion(empresaId);
  // Lo más antiguo que miran los indicadores: 90 días de ventas antes del corte de hace 30 días.
  const desde = sumarDias(p.hoy, -130);
  const [docs, concs, movs] = await Promise.all([
    todas<{ id: string; direccion: "venta" | "compra"; fecha_emision: string; vencimiento: string; total_con_signo: number }>(
      (a, b) =>
        supabase
          .from("documentos_con_saldo")
          .select("id, direccion, fecha_emision, vencimiento, total_con_signo")
          .eq("empresa_id", empresaId)
          .order("id")
          .range(a, b),
    ),
    todas<{ documento_id: string; movimiento_id: string; monto_aplicado: number }>((a, b) =>
      supabase
        .from("conciliaciones")
        .select("documento_id, movimiento_id, monto_aplicado")
        .eq("empresa_id", empresaId)
        .eq("estado", "confirmada")
        .order("id")
        .range(a, b),
    ),
    todas<{ id: string; fecha: string; monto: number }>((a, b) =>
      supabase
        .from("movimientos_bancarios")
        .select("id, fecha, monto")
        .eq("empresa_id", empresaId)
        .gte("fecha", desde)
        .order("id")
        .range(a, b),
    ),
  ]);

  const fechaMov = new Map(movs.map((m) => [m.id, m.fecha]));
  return {
    proyeccion: p,
    indicadores: calcularIndicadores({
      hoy: p.hoy,
      saldoHoy: p.tieneSaldo ? p.resultado.saldoInicial : null,
      docs: docs.map((d) => ({
        id: d.id,
        direccion: d.direccion,
        fecha_emision: d.fecha_emision,
        vencimiento: d.vencimiento,
        total: Number(d.total_con_signo),
      })),
      // Pagos con movimiento anterior a la ventana ya estaban hechos en ambos cortes.
      pagos: concs.map((c) => ({
          documento_id: c.documento_id,
          fecha: fechaMov.get(c.movimiento_id) ?? "0000-01-01",
          monto: Number(c.monto_aplicado),
        })),
      movs: movs.map((m) => ({ fecha: m.fecha, monto: Number(m.monto) })),
    }),
  };
});

const CAMPOS_DECLARACION =
  "periodo, c502, c510, c538, c520, c528, c504, c537, c089, c077, c563, c142";

/** Convierte los bigint que llegan como texto o número a number. */
function declaracionDesdeFila(f: Record<string, unknown>): DeclaracionF29 {
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    periodo: String(f.periodo),
    c502: n(f.c502) ?? 0,
    c510: n(f.c510) ?? 0,
    c538: n(f.c538) ?? 0,
    c520: n(f.c520) ?? 0,
    c528: n(f.c528) ?? 0,
    c504: n(f.c504) ?? 0,
    c537: n(f.c537) ?? 0,
    c089: n(f.c089) ?? 0,
    c077: n(f.c077) ?? 0,
    c563: n(f.c563),
    c142: n(f.c142),
  };
}

/**
 * Cuadre del F29: todos los documentos del RCV (pagados o no) con sus montos
 * de IVA, y las declaraciones ingresadas, mes a mes.
 */
export const cuadreF29 = cache(async (empresaId: string) => {
  const supabase = await createClient();
  const hoy = hoyChile();
  let docs: DocumentoIva[];
  let decl: Record<string, unknown>[];
  try {
    [docs, decl] = await Promise.all([
      todas<DocumentoIva>((a, b) =>
        supabase
          .from("documentos")
          .select("direccion, tipo_dte, fecha_emision, monto_neto, monto_exento, monto_iva, monto_iva_no_recuperable")
          .eq("empresa_id", empresaId)
          .order("id")
          .range(a, b),
      ),
      todas<Record<string, unknown>>((a, b) =>
        supabase
          .from("declaraciones_f29")
          .select(CAMPOS_DECLARACION)
          .eq("empresa_id", empresaId)
          .order("periodo")
          .range(a, b),
      ),
    ]);
  } catch {
    // Lo más común: la base todavía no tiene la migración del F29 (falta `supabase db push`).
    // El cuadre no debe botar Inicio ni Gestión: se informa solo en su pantalla.
    return { hoy, disponible: false as const, meses: [] };
  }
  return {
    hoy,
    disponible: true as const,
    meses: cuadrarPeriodos(
      docs.map((d) => ({
        direccion: d.direccion,
        tipo_dte: Number(d.tipo_dte),
        fecha_emision: d.fecha_emision,
        monto_neto: Number(d.monto_neto),
        monto_exento: Number(d.monto_exento),
        monto_iva: Number(d.monto_iva),
        monto_iva_no_recuperable: Number(d.monto_iva_no_recuperable),
      })),
      decl.map(declaracionDesdeFila),
      hoy,
    ),
  };
});

/** Totales por tramo para una dirección (ventas = me deben, compras = debo). */
export function totalesPorTramo(docs: DocumentoPendiente[]) {
  const base = Object.fromEntries(TRAMOS.map((t) => [t.id, { monto: 0, cantidad: 0 }])) as Record<
    Tramo,
    { monto: number; cantidad: number }
  >;
  for (const d of docs) {
    base[d.tramo].monto += Number(d.saldo);
    base[d.tramo].cantidad++;
  }
  const total = docs.reduce((t, d) => t + Number(d.saldo), 0);
  const vencido = total - base.al_dia.monto;
  return { porTramo: base, total, vencido };
}

export function nombreTipoDte(tipo: number): string {
  return (
    {
      33: "Factura",
      34: "Factura exenta",
      46: "Factura de compra",
      56: "Nota de débito",
      61: "Nota de crédito",
    }[tipo] ?? `DTE ${tipo}`
  );
}
