import { CalendarRange, HandCoins, ShieldCheck } from "lucide-react";

import { Logo } from "@/components/logo";

const PUNTOS = [
  { icono: HandCoins, titulo: "Quién te debe y a quién debes", texto: "Facturas pendientes por antigüedad, cruzadas con tu cartola." },
  { icono: CalendarRange, titulo: "Tu caja a 90 días", texto: "Saldo semana a semana, con los supuestos siempre a la vista." },
  { icono: ShieldCheck, titulo: "Tus datos, solo tuyos", texto: "Cada empresa ve solo su información." },
];

/** Columna azul con la propuesta de valor: portada y pantalla de entrada. */
export function PanelMarca({ children }: { children?: React.ReactNode }) {
  return (
    <div className="bg-lateral text-lateral-foreground relative flex min-h-full flex-col justify-between gap-10 overflow-hidden p-8 md:p-12">
      <Logo className="relative text-white" />
      <div className="relative space-y-8">
        <div className="space-y-4">
          <h1 className="max-w-md text-3xl leading-tight font-semibold text-white md:text-4xl">
            Cuánto te deben, cuánto debes y cuánta plata vas a tener en 90 días.
          </h1>
          <p className="text-lateral-suave max-w-md">
            En una sola pantalla, con las facturas del SII y la cartola de tu banco. Para pymes chilenas.
          </p>
        </div>
        <ul className="space-y-4">
          {PUNTOS.map(({ icono: Icono, titulo, texto }) => (
            <li key={titulo} className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#7ee8d8]">
                <Icono className="size-4" />
              </span>
              <span>
                <span className="block font-medium text-white">{titulo}</span>
                <span className="text-lateral-suave text-sm">{texto}</span>
              </span>
            </li>
          ))}
        </ul>
        {children}
      </div>
      <p className="text-lateral-suave relative text-xs">© CajaClara · Hecho en Chile</p>
    </div>
  );
}
