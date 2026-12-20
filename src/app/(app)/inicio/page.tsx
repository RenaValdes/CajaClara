import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ArrowRight, Building2, LogOut } from "lucide-react";

import { Cargando, Encabezado } from "@/components/encabezado";
import { Logo } from "@/components/logo";
import { SelectorTema } from "@/components/selector-tema";
import { Vacio } from "@/components/vacio";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { salir } from "../../login/actions";
import { FormularioEmpresa } from "./formulario-empresa";

export const metadata: Metadata = { title: "Inicio · CajaClara" };

/** Lista de empresas del usuario: la puerta de entrada a cada resumen. */
export default function InicioPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="bg-lateral text-lateral-foreground">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 py-4">
          <Logo />
          <div className="flex items-center gap-1">
            <SelectorTema className="text-lateral-suave hover:bg-lateral-activo hover:text-lateral-foreground" />
            <form action={salir}>
              <button
                type="submit"
                className="text-lateral-suave hover:bg-lateral-activo hover:text-lateral-foreground flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors"
              >
                <LogOut className="size-4" />
                <span className="hidden sm:inline">Cerrar sesión</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-10">
        <Suspense fallback={<Cargando />}>
          <Contenido />
        </Suspense>
      </main>
    </div>
  );
}

async function Contenido() {
  const usuario = await getUsuario();
  const supabase = await createClient();
  // RLS hace el filtro: solo vuelven las empresas de las que eres miembro.
  const { data: empresas } = await supabase
    .from("empresas")
    .select("id, nombre, rut")
    .order("nombre");

  return (
    <>
      <Encabezado
        antetitulo="Tus empresas"
        titulo="Hola, elige una empresa"
        bajada={`Entraste como ${usuario.email}. Cada empresa ve solo sus propios datos.`}
      />

      {empresas && empresas.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {empresas.map((e) => (
            <li key={e.id}>
              <Link
                href={`/empresas/${e.id}`}
                className="bg-card group flex h-full flex-col gap-4 rounded-xl border p-5 shadow-xs transition-all hover:-translate-y-px hover:shadow-md"
              >
                <span className="bg-secondary text-primary flex size-10 items-center justify-center rounded-lg">
                  <Building2 className="size-5" />
                </span>
                <span className="space-y-1">
                  <span className="block font-semibold">{e.nombre}</span>
                  <span className="text-muted-foreground cifras block text-sm">RUT {e.rut}</span>
                </span>
                <span className="text-primary mt-auto flex items-center gap-1 text-sm font-medium">
                  Abrir resumen <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Vacio icono={Building2} titulo="Todavía no tienes empresas" className="bg-card">
          Crea la primera con su nombre y RUT. Después podrás importar sus facturas y cartolas.
        </Vacio>
      )}

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Agregar una empresa</CardTitle>
          <CardDescription>Quedas como dueño y eres el único que la ve.</CardDescription>
        </CardHeader>
        <CardContent>
          <FormularioEmpresa />
        </CardContent>
      </Card>
    </>
  );
}
