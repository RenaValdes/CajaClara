import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { PanelMarca } from "@/components/panel-marca";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="bg-lateral grid flex-1 lg:grid-cols-[1.1fr_1fr]">
      <PanelMarca>
        <Button asChild size="lg" className="bg-[#2dd4bf] text-[#0f2740] hover:bg-[#5eead4]">
          <Link href="/login">
            Entrar <ArrowRight />
          </Link>
        </Button>
      </PanelMarca>
      <div className="hidden items-center justify-center p-12 lg:flex">
        <VistaPrevia />
      </div>
    </main>
  );
}

/** Maqueta decorativa del panel, con cifras inventadas. */
function VistaPrevia() {
  const linea = "M0,70 L40,40 L80,55 L120,35 L160,45 L200,62 L240,60 L280,78 L320,74 L360,90";
  return (
    <figure className="w-full max-w-lg rotate-1 rounded-2xl border border-white/10 bg-white p-6 text-[#0f1b2d] shadow-2xl shadow-black/40">
      <div className="mb-5 flex items-center justify-between">
        <span className="text-sm font-semibold">Resumen</span>
        <span className="rounded-full bg-[#eef2f7] px-2.5 py-1 text-xs text-[#5b6779]">Ejemplo con datos inventados</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[
          ["Te deben", "$21,1 M"],
          ["Debes", "$6,6 M"],
          ["Caja en 90 días", "$4,8 M"],
        ].map(([t, v], i) => (
          <div key={t} className={i === 2 ? "rounded-xl bg-[#163d6b] p-3 text-white" : "rounded-xl border border-[#e3e8ef] p-3"}>
            <div className={i === 2 ? "text-[11px] text-white/70" : "text-[11px] text-[#5b6779]"}>{t}</div>
            <div className="mt-1 text-lg font-semibold">{v}</div>
          </div>
        ))}
      </div>
      <svg viewBox="0 0 360 110" className="mt-5 w-full" aria-hidden="true">
        {[20, 50, 80].map((y) => (
          <line key={y} x1="0" x2="360" y1={y} y2={y} stroke="#e7e7e7" />
        ))}
        <path d={`${linea} L360,105 L0,105 Z`} fill="#257de0" opacity="0.1" />
        <path d={linea} fill="none" stroke="#257de0" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="360" cy="90" r="4" fill="#257de0" stroke="#fff" strokeWidth="2" />
      </svg>
      <figcaption className="mt-2 text-xs text-[#5b6779]">Saldo proyectado, próximas 13 semanas</figcaption>
    </figure>
  );
}
