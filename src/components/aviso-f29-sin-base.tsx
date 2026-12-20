import { Aviso } from "@/components/aviso";

/** La base no tiene la tabla del F29: falta aplicar la migración. */
export function AvisoF29SinBase() {
  return (
    <Aviso tono="peligro">
      No pudimos leer los datos del cuadre F29. Lo más probable es que falte actualizar la base de datos: en la carpeta del
      proyecto, corre <code className="font-mono">git pull</code> y luego <code className="font-mono">npx supabase db push</code>.
    </Aviso>
  );
}
