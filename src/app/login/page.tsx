import type { Metadata } from "next";

import { FormularioLogin } from "./formulario-login";

export const metadata: Metadata = { title: "Entrar · CajaClara" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6">
      <FormularioLogin />
    </main>
  );
}
