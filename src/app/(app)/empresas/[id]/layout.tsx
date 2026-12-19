import { Building2, LogOut } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Navegacion } from "@/components/navegacion";
import { Button } from "@/components/ui/button";
import { obtenerEmpresa } from "@/lib/datos";

import { salir } from "../../../login/actions";

export default function EmpresaLayout({ children, params }: LayoutProps<"/empresas/[id]">) {
  return (
    <div className="flex min-h-screen flex-1">
      <aside className="bg-muted/30 sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-6 border-r p-4 md:flex">
        <Link href="/inicio" className="flex items-center gap-2 px-2 text-lg font-semibold tracking-tight">
          <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-md text-sm">
            C
          </span>
          CajaClara
        </Link>
        <Suspense fallback={<div className="bg-muted h-12 animate-pulse rounded-md" />}>
          <EmpresaActual params={params} />
        </Suspense>
        <Suspense>
          <Navegacion />
        </Suspense>
        <form action={salir} className="mt-auto">
          <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground w-full justify-start">
            <LogOut />
            Cerrar sesión
          </Button>
        </form>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-col gap-3 border-b p-4 md:hidden">
          <div className="flex items-center justify-between">
            <Link href="/inicio" className="font-semibold">
              CajaClara
            </Link>
            <Suspense>
              <EmpresaActual params={params} compacta />
            </Suspense>
          </div>
          <Suspense>
            <Navegacion horizontal />
          </Suspense>
        </header>
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-8">{children}</main>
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
  if (compacta) return <span className="text-muted-foreground truncate text-sm">{empresa.nombre}</span>;
  return (
    <Link
      href="/inicio"
      className="hover:bg-accent flex items-start gap-2 rounded-md border bg-background p-2 text-sm"
      title="Cambiar de empresa"
    >
      <Building2 className="text-muted-foreground mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate font-medium">{empresa.nombre}</span>
        <span className="text-muted-foreground font-mono text-xs">{empresa.rut}</span>
      </span>
    </Link>
  );
}
