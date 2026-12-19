import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">CajaClara</h1>
      <p className="text-muted-foreground max-w-md">
        Cuánto te deben, cuánto debes y cuánta plata vas a tener en 90 días, en una sola
        pantalla.
      </p>
      <Button asChild>
        <Link href="/login">Entrar</Link>
      </Button>
    </main>
  );
}
