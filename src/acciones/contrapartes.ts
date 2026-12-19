"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

/** Cambia el plazo de pago de un cliente o proveedor (afecta los vencimientos estimados). */
export async function actualizarPlazo(formData: FormData) {
  const empresaId = String(formData.get("empresa_id") ?? "");
  const contraparteId = String(formData.get("contraparte_id") ?? "");
  const dias = Number(formData.get("plazo"));
  if (!Number.isInteger(dias) || dias < 0 || dias > 365) return;

  const supabase = await createClient();
  await supabase
    .from("contrapartes")
    .update({ plazo_pago_dias: dias })
    .eq("empresa_id", empresaId)
    .eq("id", contraparteId);

  revalidatePath(`/empresas/${empresaId}`, "layout");
}
