import { Aviso } from "@/components/aviso";
import { nombrePeriodo, type AlertaF29 } from "@/lib/cuadre-f29";
import { formatearCLP } from "@/lib/dinero";

/** Alerta del cuadre F29 para Inicio y Gestión. */
export function AvisoF29({ alerta, base }: { alerta: AlertaF29; base: string }) {
  if (alerta.tipo === "falta") {
    return (
      <Aviso tono="aviso" href={`${base}/f29/${alerta.mes.periodo.slice(0, 7)}`} accion="Ingresar F29">
        Falta ingresar el F29 de {nombrePeriodo(alerta.mes.periodo)} para revisar que cuadre con tus facturas.
      </Aviso>
    );
  }
  const { meses, peor } = alerta;
  const dif = peor.diferenciaIva ?? 0;
  return (
    <Aviso tono="peligro" href={`${base}/f29/${peor.periodo.slice(0, 7)}`} accion="Ver cuadre">
      El F29 de {nombrePeriodo(peor.periodo)} no cuadra con el RCV
      {dif !== 0 && (
        <>
          : se declararon <strong>{formatearCLP(Math.abs(dif))}</strong> {dif < 0 ? "menos" : "más"} de IVA a pagar
        </>
      )}
      .{meses.length > 1 && ` Hay ${meses.length - 1} ${meses.length === 2 ? "mes más" : "meses más"} con diferencias.`}
    </Aviso>
  );
}
