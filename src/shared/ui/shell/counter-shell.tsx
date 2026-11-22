import { Store } from "lucide-react";
import type { ReactNode } from "react";
import { OnlineStatus } from "./online-status";

/**
 * Counter (POS) shell (manual § Balcão): no sidebar, a 64px ink bar in both themes with the store,
 * the Validar/Registros pills, the connection pill, the attendant and "Encerrar turno". System banners never show here.
 */
export function CounterShell({ storeName, nav, attendant, children }: { storeName: string; nav?: ReactNode; attendant: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-(--z-toast) focus:rounded-control focus:bg-card focus:px-3 focus:py-2 focus:text-foreground">
        Pular para o conteúdo
      </a>
      <header className="flex min-h-16 flex-wrap items-center gap-4 bg-night px-5 pb-2 text-body-lg sm:pb-0 text-neutral-50 [--focus:var(--brand-fg)]">
        <p className="flex items-center gap-2 font-semibold">
          <Store aria-hidden className="size-5" />
          {storeName}
        </p>
        {nav ? (
          <nav aria-label="Balcão" className="flex w-full justify-between gap-1 sm:w-auto sm:justify-start">
            {nav}
          </nav>
        ) : null}
        <div className="flex w-full items-center justify-between gap-5 sm:ml-auto sm:w-auto sm:justify-start sm:gap-2.5">
          <OnlineStatus />
          {attendant}
        </div>
      </header>
      <main id="conteudo" className="flex flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
