import { cn } from "@/lib/utils";

/** Marca de CajaClara: una caja con tres barras que suben. */
export function Logo({ className, conTexto = true }: { className?: string; conTexto?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#163d6b" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#ffffff" strokeOpacity="0.14" />
        <rect x="8" y="17" width="4" height="7" rx="1.5" fill="#9fc3ee" />
        <rect x="14" y="13" width="4" height="11" rx="1.5" fill="#d9e8f8" />
        <rect x="20" y="8" width="4" height="16" rx="1.5" fill="#2dd4bf" />
      </svg>
      {conTexto && <span className="text-[1.05rem]">CajaClara</span>}
    </span>
  );
}
