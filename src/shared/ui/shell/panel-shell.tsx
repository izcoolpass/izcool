import type { ReactNode } from "react";
import { brand } from "@/shared/config/brand";
import { MobileMenu, PanelTabBar } from "./mobile-nav";
import { SidebarLink, type NavGroup } from "./nav-link";

export type { NavGroup } from "./nav-link";

function Brand({ tenantName }: { tenantName: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-control bg-brand text-[17px] font-extrabold text-white">
        {brand.name.slice(0, 1)}
      </span>
      <span className="min-w-0 text-lg leading-tight font-extrabold tracking-[-0.02em] text-brand-text">
        {brand.name}
        <span className="block truncate text-xs font-medium tracking-normal text-subtle-foreground">{tenantName}</span>
      </span>
    </div>
  );
}

/**
 * Back-office shell (admin, network, school, partner owner).
 * lg+: 256px sidebar on bg-subtle, no top bar, content max 1024px (manual § Painéis).
 * Below lg: glass top bar with ☰ (full menu in a drawer) and a bottom tab bar with the area's
 * first four pages — the order of NAV_BY_AREA is the order of importance (D85).
 */
export function PanelShell({ tenantName, groups, footer, banner, menuMark, children }: { tenantName: ReactNode; groups: readonly NavGroup[]; footer: ReactNode; banner?: ReactNode; /** Total of waiting work, on the ☰ button. */ menuMark?: ReactNode; children: ReactNode }) {
  const items = groups.flatMap((g) => g.items);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-(--z-toast) focus:rounded-control focus:bg-card focus:px-3 focus:py-2">
        Pular para o conteúdo
      </a>
      <header className="glass sticky top-0 z-(--z-sticky) flex h-14 items-center justify-between gap-2 border-b border-border pr-2 pl-4 pt-[env(safe-area-inset-top,0px)] lg:hidden">
        <Brand tenantName={tenantName} />
        <MobileMenu title={tenantName} groups={groups} footer={footer} mark={menuMark} />
      </header>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-5 overflow-y-auto border-r border-border bg-subtle px-3 pt-5 pb-8 lg:flex">
        <div className="px-2 py-1">
          <Brand tenantName={tenantName} />
        </div>
        <nav aria-label="Principal" className="flex flex-col gap-4">
          {groups.map((group, i) => (
            <div key={group.title ?? i} className="flex flex-col gap-0.5">
              {group.title ? <p className="px-3 pb-1 text-xs font-semibold tracking-[0.06em] text-subtle-foreground uppercase">{group.title}</p> : null}
              {group.items.map((item) => (
                <SidebarLink key={item.href} item={item} />
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto border-t border-border pt-3">{footer}</div>
      </aside>
      <div className="min-w-0">
        {banner}
        <main id="conteudo" className="mx-auto w-full max-w-(--container-content) px-4 pt-6 pb-28 sm:px-8 lg:pt-10 lg:pb-24">
          {children}
        </main>
      </div>
      <PanelTabBar items={items} />
    </div>
  );
}
