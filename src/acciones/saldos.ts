"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

export type EstadoSaldo = { error?: string; mensaje?: string };

/**
 * Guarda el saldo de una cuenta a una fecha. Si la empresa no tiene cuentas,
 * crea una con el banco y número indicados.
 */
export async function guardarSaldo(_prev: EstadoSaldo, formData: FormData): Promise<EstadoSaldo> {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const cuentaId = String(formData.get("cuenta_id") ?? "");
  const banco = String(formData.get("banco") ?? "").trim();
  const numero = String(formData.get("numero") ?? "").trim();
  const texto = String(formData.get("saldo") ?? "").replace(/[.$\s]/g, "");
  const fecha = String(formData.get("fecha") ?? "");

  const saldo = Number(texto);
  if (texto === "" || !Number.isSafeInteger(saldo)) return { error: "El saldo debe ser un número entero de pesos." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: "Indica la fecha del saldo." };

  const supabase = await createClient();
  if (cuentaId) {
    const { error } = await supabase
      .from("cuentas_bancarias")
      .update({ saldo_actual: saldo, saldo_actual_fecha: fecha })
      .eq("empresa_id", empresaId)
      .eq("id", cuentaId);
    if (error) return { error: "No pudimos guardar el saldo." };
  } else {
    if (!banco || !numero) return { error: "Indica el banco y el número de cuenta." };
    const { error } = await supabase.from("cuentas_bancarias").insert({
      empresa_id: empresaId,
      banco,
      numero,
      saldo_actual: saldo,
      saldo_actual_fecha: fecha,
    });
    if (error) return { error: error.code === "23505" ? "Esa cuenta ya existe." : "No pudimos crear la cuenta." };
  }

  revalidatePath(`/empresas/${empresaId}`, "layout");
  return { mensaje: "Saldo guardado. La proyección ya se actualizó." };
}
