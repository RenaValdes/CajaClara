"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

const CLAVE = "cajaclara-tema";

function suscribir(avisar: () => void) {
  const observador = new MutationObserver(avisar);
  observador.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observador.disconnect();
}

/** Botón para alternar entre modo claro y oscuro. El claro es el predeterminado. */
export function SelectorTema({ className }: { className?: string }) {
  const oscuro = useSyncExternalStore(
    suscribir,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );

  function alternar() {
    const siguiente = !oscuro;
    document.documentElement.classList.toggle("dark", siguiente);
    try {
      localStorage.setItem(CLAVE, siguiente ? "oscuro" : "claro");
    } catch {}
  }

  return (
    <button
      type="button"
      onClick={alternar}
      aria-pressed={oscuro}
      className={cn(
        "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
        className,
      )}
    >
      {oscuro ? <Sun className="size-4" /> : <Moon className="size-4" />}
      {oscuro ? "Modo claro" : "Modo oscuro"}
    </button>
  );
}
