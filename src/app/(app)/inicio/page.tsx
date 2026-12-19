import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

import { salir } from "../../login/actions";
import { FormularioEmpresa } from "./formulario-empresa";

export const metadata: Metadata = { title: "Inicio · CajaClara" };

/**
 * Zona privada (v0): solo confirma que el login y el RLS funcionan.
 * Las pantallas de negocio llegan en la v1.
 */
export default function InicioPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10">
      <Suspense fallback={<p className="text-muted-foreground text-sm">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </main>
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
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hola</h1>
          <p className="text-muted-foreground text-sm">{usuario.email}</p>
        </div>
        <form action={salir}>
          <Button type="submit" variant="outline" size="sm">
            Cerrar sesión
          </Button>
        </form>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Tus empresas</CardTitle>
          <CardDescription>Cada empresa ve solo sus propios datos.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {empresas && empresas.length > 0 ? (
            <ul className="divide-y rounded-md border">
              {empresas.map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/empresas/${e.id}`}
                    className="hover:bg-accent flex justify-between px-4 py-3 text-sm"
                  >
                    <span>{e.nombre}</span>
                    <span className="text-muted-foreground font-mono">{e.rut}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">Todavía no tienes empresas.</p>
          )}
          <FormularioEmpresa />
        </CardContent>
      </Card>
    </>
  );
}
