import { ArrowLeftRight, LogOut } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/logo";
import { Navegacion } from "@/components/navegacion";
import { SelectorTema } from "@/components/selector-tema";
import { obtenerEmpresa } from "@/lib/datos";

import { salir } from "../../../login/actions";

export default function EmpresaLayout({ children, params }: LayoutProps<"/empresas/[id]">) {
  return (
    <div className="flex min-h-screen flex-1">
      <aside className="bg-lateral text-lateral-foreground sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-6 px-4 py-5 md:flex">
        <Link href="/inicio" className="px-2" aria-label="CajaClara, tus empresas">
          <Logo />
        </Link>
        <Suspense fallback={<div className="h-14 animate-pulse rounded-lg bg-white/5" />}>
          <EmpresaActual params={params} />
        </Suspense>
        <div className="space-y-2">
          <p className="text-lateral-suave px-3 text-[11px] font-semibold tracking-wider uppercase">Menú</p>
          <Suspense>
            <Navegacion />
          </Suspense>
        </div>
        <div className="mt-auto space-y-1 border-t border-white/10 pt-4">
          <SelectorTema className="text-lateral-suave hover:bg-lateral-activo hover:text-lateral-foreground w-full" />
          <form action={salir}>
            <button
              type="submit"
              className="text-lateral-suave hover:bg-lateral-activo hover:text-lateral-foreground flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors"
            >
              <LogOut className="size-4" />
              Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-lateral text-lateral-foreground flex flex-col gap-3 px-4 pt-4 pb-3 md:hidden">
          <div className="flex items-center justify-between gap-3">
            <Link href="/inicio" aria-label="CajaClara, tus empresas">
              <Logo />
            </Link>
            <Suspense>
              <EmpresaActual params={params} compacta />
            </Suspense>
          </div>
          <Suspense>
            <Navegacion horizontal />
          </Suspense>
        </header>
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 p-4 md:p-8 2xl:px-12">{children}</main>
        <footer className="text-muted-foreground mx-auto w-full max-w-7xl px-4 pb-6 text-xs md:px-8 2xl:px-12">
          CajaClara · Las proyecciones son estimaciones basadas en tus datos y supuestos; no reemplazan la asesoría de tu
          contador.
        </footer>
      </div>
    </div>
  );
}

async function EmpresaActual({
  params,
  compacta = false,
}: {
  params: Promise<{ id: string }>;
  compacta?: boolean;
}) {
  const { id } = await params;
  const empresa = await obtenerEmpresa(id);
  if (!empresa) return null;
  if (compacta) return <span className="text-lateral-suave truncate text-sm">{empresa.nombre}</span>;
  const iniciales = empresa.nombre
    .split(/\s+/)
    .filter((p) => /^[A-ZÁÉÍÓÚÑ]/.test(p))
    .slice(0, 2)
    .map((p) => p[0])
    .join("");
  return (
    <Link
      href="/inicio"
      className="group flex items-center gap-3 rounded-lg border border-white/10 bg-white/5 p-2.5 text-sm transition-colors hover:bg-white/10"
      title="Cambiar de empresa"
    >
      <span className="bg-marca-acento/15 text-marca-acento flex size-9 shrink-0 items-center justify-center rounded-md text-xs font-semibold">
        {iniciales || "E"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{empresa.nombre}</span>
        <span className="text-lateral-suave cifras text-xs">RUT {empresa.rut}</span>
      </span>
      <ArrowLeftRight className="text-lateral-suave size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
    </Link>
  );
}
