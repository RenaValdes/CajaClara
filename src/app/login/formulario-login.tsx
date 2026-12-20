"use client";

import { useActionState, useState } from "react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { crearCuenta, entrar, type EstadoLogin } from "./actions";

export function FormularioLogin() {
  const [modo, setModo] = useState<"entrar" | "crear">("entrar");
  const [estadoEntrar, accionEntrar, entrando] = useActionState<EstadoLogin, FormData>(entrar, {});
  const [estadoCrear, accionCrear, creando] = useActionState<EstadoLogin, FormData>(
    crearCuenta,
    {},
  );

  const esEntrar = modo === "entrar";
  const estado = esEntrar ? estadoEntrar : estadoCrear;
  const pendiente = esEntrar ? entrando : creando;

  return (
    <Card className="w-full max-w-sm gap-6 py-8 shadow-lg">
      <CardHeader className="px-8">
        <Logo className="mb-4 lg:hidden" />
        <CardTitle className="text-xl">{esEntrar ? "Entrar a CajaClara" : "Crear cuenta"}</CardTitle>
        <CardDescription>
          {esEntrar ? "Usa tu correo y tu contraseña." : "Solo necesitas un correo y una contraseña de 8 caracteres o más."}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-8">
        <form action={esEntrar ? accionEntrar : accionCrear} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Correo</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Contraseña</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={esEntrar ? "current-password" : "new-password"}
              minLength={esEntrar ? undefined : 8}
              required
            />
          </div>
          {estado.error && (
            <p role="alert" className="text-destructive text-sm">
              {estado.error}
            </p>
          )}
          {estado.aviso && <p className="text-sm">{estado.aviso}</p>}
          <Button type="submit" disabled={pendiente} size="lg">
            {pendiente ? "Un momento…" : esEntrar ? "Entrar" : "Crear cuenta"}
          </Button>
          <Button
            type="button"
            variant="link"
            onClick={() => setModo(esEntrar ? "crear" : "entrar")}
          >
            {esEntrar ? "¿No tienes cuenta? Créala" : "Ya tengo cuenta"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
