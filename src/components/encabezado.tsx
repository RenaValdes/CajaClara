import type { ReactNode } from "react";

/** Título de cada sección, con una bajada y acciones a la derecha. */
export function Encabezado({
  titulo,
  antetitulo,
  bajada,
  children,
}: {
  titulo: string;
  antetitulo?: ReactNode;
  bajada?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1.5">
        {antetitulo && (
          <p className="text-primary text-xs font-semibold tracking-wider uppercase">{antetitulo}</p>
        )}
        <h1 className="text-2xl font-semibold md:text-[1.75rem]">{titulo}</h1>
        {bajada && <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">{bajada}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

function Bloque({ className }: { className: string }) {
  return <div className={`bg-muted animate-pulse rounded-xl ${className}`} />;
}

/** Esqueleto de carga con la misma forma que las pantallas: título, cifras y un panel. */
export function Cargando() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando">
      <div className="space-y-2">
        <Bloque className="h-3 w-24 rounded-md" />
        <Bloque className="h-8 w-72 rounded-md" />
        <Bloque className="h-4 w-96 max-w-full rounded-md" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-card space-y-3 rounded-xl border p-5">
            <Bloque className="h-8 w-32 rounded-lg" />
            <Bloque className="h-7 w-40 rounded-md" />
            <Bloque className="h-3 w-24 rounded-md" />
          </div>
        ))}
      </div>
      <div className="bg-card space-y-4 rounded-xl border p-6">
        <Bloque className="h-5 w-48 rounded-md" />
        <Bloque className="h-64 w-full rounded-lg" />
      </div>
    </div>
  );
}
