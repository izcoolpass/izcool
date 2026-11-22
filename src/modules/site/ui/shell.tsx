import type { ReactNode } from "react";
import { SiteFooter } from "./footer";

/** Every site page: the light surface, a skip link and the footer. The page brings its own header (inside the hero) and `<main>`. */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="surface-light surface-site min-h-dvh">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-(--z-toast) focus:rounded-control focus:bg-white focus:px-4 focus:py-2 focus:text-night">
        Ir para o conteúdo
      </a>
      {children}
      <SiteFooter />
    </div>
  );
}
