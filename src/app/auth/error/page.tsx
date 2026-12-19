import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function AuthErrorPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-xl font-semibold">No pudimos confirmar tu correo</h1>
      <p className="text-muted-foreground max-w-sm text-sm">
        El enlace puede haber vencido o ya se usó. Intenta entrar o pide otro correo.
      </p>
      <Button asChild>
        <Link href="/login">Volver a entrar</Link>
      </Button>
    </main>
  );
}
