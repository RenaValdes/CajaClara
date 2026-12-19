"use server";

import { revalidatePath } from "next/cache";

import { sugerirConciliaciones } from "@/lib/conciliacion";
import { createClient } from "@/lib/supabase/server";

export type EstadoConciliacion = { error?: string; mensaje?: string };

function refrescar(empresaId: string) {
  revalidatePath(`/empresas/${empresaId}`, "layout");
}

/** Busca pagos en la cartola que calcen con facturas pendientes y los deja como sugeridos. */
export async function buscarSugerencias(
  _prev: EstadoConciliacion,
  formData: FormData,
): Promise<EstadoConciliacion> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const supabase = await createClient();

  const [docs, movs, rechazadas] = await Promise.all([
    supabase
      .from("documentos_con_saldo")
      .select("id, direccion, folio, rut_contraparte, razon_social, fecha_emision, vencimiento, saldo, sugerido")
      .eq("empresa_id", empresaId)
      .gt("saldo", 0),
    supabase
      .from("movimientos_con_conciliacion")
      .select("id, fecha, descripcion, nro_documento, monto, disponible")
      .eq("empresa_id", empresaId)
      .gt("disponible", 0),
    supabase
      .from("conciliaciones")
      .select("documento_id, movimiento_id")
      .eq("empresa_id", empresaId)
      .eq("estado", "rechazada"),
  ]);
  if (docs.error || movs.error || rechazadas.error) {
    return { error: "No pudimos leer las facturas o la cartola." };
  }

  const excluir = new Set((rechazadas.data ?? []).map((r) => `${r.documento_id}|${r.movimiento_id}`));
  const sugerencias = sugerirConciliaciones(
    (docs.data ?? []).map((d) => ({
      id: d.id,
      direccion: d.direccion,
      folio: Number(d.folio),
      rut: d.rut_contraparte,
      razon_social: d.razon_social,
      fecha_emision: d.fecha_emision,
      vencimiento: d.vencimiento,
      disponible: Number(d.saldo) - Number(d.sugerido),
    })),
    (movs.data ?? []).map((m) => ({
      id: m.id,
      fecha: m.fecha,
      descripcion: m.descripcion,
      nro_documento: m.nro_documento,
      monto: Number(m.monto),
      disponible: Number(m.disponible),
    })),
  ).filter((s) => !excluir.has(`${s.documento_id}|${s.movimiento_id}`));

  if (sugerencias.length === 0) {
    return { mensaje: "No encontramos pagos nuevos que calcen con tus facturas pendientes." };
  }

  const { error } = await supabase.from("conciliaciones").upsert(
    sugerencias.map((s) => ({
      empresa_id: empresaId,
      documento_id: s.documento_id,
      movimiento_id: s.movimiento_id,
      monto_aplicado: s.monto,
      estado: "sugerida",
      origen: "automatica",
    })),
    { onConflict: "documento_id,movimiento_id", ignoreDuplicates: true },
  );
  if (error) return { error: "No pudimos guardar las sugerencias." };

  refrescar(empresaId);
  return {
    mensaje: `Encontramos ${sugerencias.length} ${sugerencias.length === 1 ? "pago" : "pagos"} para revisar.`,
  };
}

export async function confirmar(formData: FormData) {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const ids = formData.getAll("id").map(String);
  if (ids.length === 0) return;
  const supabase = await createClient();
  const { data: usuario } = await supabase.auth.getClaims();
  await supabase
    .from("conciliaciones")
    .update({ estado: "confirmada", confirmada_en: new Date().toISOString(), confirmada_por: usuario?.claims.sub })
    .eq("empresa_id", empresaId)
    .eq("estado", "sugerida")
    .in("id", ids);
  refrescar(empresaId);
}

export async function rechazar(formData: FormData) {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  await supabase
    .from("conciliaciones")
    .update({ estado: "rechazada" })
    .eq("empresa_id", empresaId)
    .eq("estado", "sugerida")
    .eq("id", id);
  refrescar(empresaId);
}

/** Quita una conciliación confirmada: la factura vuelve a quedar pendiente. */
export async function deshacer(formData: FormData) {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  await supabase.from("conciliaciones").delete().eq("empresa_id", empresaId).eq("id", id);
  refrescar(empresaId);
}

/** Cruce manual: el usuario elige la factura y el movimiento. */
export async function conciliarManual(
  _prev: EstadoConciliacion,
  formData: FormData,
): Promise<EstadoConciliacion> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const documentoId = String(formData.get("documento_id") ?? "");
  const movimientoId = String(formData.get("movimiento_id") ?? "");
  const montoTexto = String(formData.get("monto") ?? "").replace(/[.$\s]/g, "");
  if (!documentoId || !movimientoId) return { error: "Elige una factura y un movimiento." };

  const supabase = await createClient();
  const [{ data: doc }, { data: mov }] = await Promise.all([
    supabase.from("documentos_con_saldo").select("direccion, saldo, sugerido").eq("id", documentoId).maybeSingle(),
    supabase.from("movimientos_con_conciliacion").select("monto, disponible").eq("id", movimientoId).maybeSingle(),
  ]);
  if (!doc || !mov) return { error: "No encontramos la factura o el movimiento." };
  if ((doc.direccion === "venta") !== Number(mov.monto) > 0) {
    return {
      error:
        doc.direccion === "venta"
          ? "Una factura de venta se paga con un abono (plata que entra)."
          : "Una factura de compra se paga con un cargo (plata que sale).",
    };
  }

  const maximo = Math.min(Number(doc.saldo) - Number(doc.sugerido), Number(mov.disponible));
  const monto = montoTexto === "" ? maximo : Number(montoTexto);
  if (!Number.isSafeInteger(monto) || monto <= 0) return { error: "El monto debe ser un número entero de pesos." };
  if (monto > maximo) {
    return { error: `El monto no puede superar $${maximo.toLocaleString("es-CL")} (lo disponible en ambos).` };
  }

  const { data: usuario } = await supabase.auth.getClaims();
  const { error } = await supabase.from("conciliaciones").insert({
    empresa_id: empresaId,
    documento_id: documentoId,
    movimiento_id: movimientoId,
    monto_aplicado: monto,
    estado: "confirmada",
    origen: "manual",
    confirmada_por: usuario?.claims.sub,
    confirmada_en: new Date().toISOString(),
  });
  if (error) {
    return {
      error: error.code === "23505" ? "Ese movimiento ya estaba cruzado con esa factura." : "No pudimos guardar el cruce.",
    };
  }
  refrescar(empresaId);
  return { mensaje: `Listo: se aplicaron $${monto.toLocaleString("es-CL")} a la factura.` };
}
