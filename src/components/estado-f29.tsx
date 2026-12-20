import { CircleAlert, CircleCheck, CircleDashed, Clock, FileQuestion } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { EstadoMes } from "@/lib/cuadre-f29";

const ESTADOS: Record<EstadoMes, { texto: string; variante: "exito" | "peligro" | "aviso" | "secondary" | "outline"; icono: typeof CircleCheck }> = {
  cuadra: { texto: "Cuadra", variante: "exito", icono: CircleCheck },
  no_cuadra: { texto: "No cuadra", variante: "peligro", icono: CircleAlert },
  sin_f29: { texto: "Falta el F29", variante: "aviso", icono: FileQuestion },
  por_declarar: { texto: "Por declarar", variante: "secondary", icono: Clock },
  sin_rcv: { texto: "Falta el RCV", variante: "outline", icono: CircleDashed },
};

/** Estado de un mes con ícono y texto (nunca solo color). */
export function EstadoF29({ estado }: { estado: EstadoMes }) {
  const e = ESTADOS[estado];
  const Icono = e.icono;
  return (
    <Badge variant={e.variante}>
      <Icono aria-hidden />
      {e.texto}
    </Badge>
  );
}

export const TEXTO_ESTADO: Record<EstadoMes, string> = {
  cuadra: "Lo declarado coincide con el RCV.",
  no_cuadra: "Hay diferencias entre lo declarado y el RCV.",
  sin_f29: "El plazo para declarar pasó y no hay F29 ingresado.",
  por_declarar: "Todavía está dentro del plazo para declarar (día 20 del mes siguiente).",
  sin_rcv: "Hay F29 pero no hay documentos del RCV de ese mes en CajaClara.",
};
