import type { Metadata } from "next";

import { PanelMarca } from "@/components/panel-marca";

import { FormularioLogin } from "./formulario-login";

export const metadata: Metadata = { title: "Entrar · CajaClara" };

export default function LoginPage() {
  return (
    <main className="grid flex-1 lg:grid-cols-2">
      <div className="hidden lg:grid">
        <PanelMarca />
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <FormularioLogin />
      </div>
    </main>
  );
}
