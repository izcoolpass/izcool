"use client";

import { Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "../button";
import { SidebarLink, TabLink, type NavGroup, type NavItem } from "./nav-link";

/**
 * Below lg: a ☰ button that opens every page of the area in a side drawer (focus trapped, Esc and
 * outside tap close it). Tapping a link closes it too.
 */
export function MobileMenu({ title, groups, footer, mark }: { title: ReactNode; groups: readonly NavGroup[]; footer: ReactNode; /** Work waiting somewhere in the menu, shown on the button's corner. */ mark?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <span className="relative inline-flex">
        <Button variant="ghost" size="icon" aria-label="Abrir menu" aria-expanded={open} className="text-foreground" onPress={() => setOpen(true)}>
          <Menu />
        </Button>
        {mark ? <span className="pointer-events-none absolute top-0 right-0 flex">{mark}</span> : null}
      </span>
      <ModalOverlay isOpen={open} onOpenChange={setOpen} isDismissable className="fixed inset-0 z-(--z-scrim) bg-backdrop">
        <Modal className="fixed inset-y-0 left-0 z-(--z-modal) flex w-80 max-w-full flex-col overflow-y-auto bg-subtle shadow-lg outline-none">
          <Dialog aria-label="Menu" className="flex min-h-full flex-col gap-5 px-3 pt-4 pb-8 outline-none">
            <div className="flex items-center justify-between gap-2 pl-2">
              <Heading slot="title" className="min-w-0 truncate text-title-md">
                {title}
              </Heading>
              <Button variant="ghost" size="icon" aria-label="Fechar menu" className="text-muted-foreground" onPress={close}>
                <X />
              </Button>
            </div>
            <nav aria-label="Menu completo" className="flex flex-col gap-4">
              {groups.map((group, i) => (
                <div key={group.title ?? i} className="flex flex-col gap-0.5">
                  {group.title ? <p className="px-3 pb-1 text-xs font-semibold tracking-[0.06em] text-subtle-foreground uppercase">{group.title}</p> : null}
                  {group.items.map((item) => (
                    <SidebarLink key={item.href} item={item} onNavigate={close} />
                  ))}
                </div>
              ))}
            </nav>
            <div className="mt-auto border-t border-border pt-3">{footer}</div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}

/** Below lg: the area's first four pages as a bottom tab bar (thumb reach). Hidden with fewer than two. */
export function PanelTabBar({ items }: { items: readonly NavItem[] }) {
  const tabs = items.filter((i) => !i.soon).slice(0, 4);
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="Atalhos" className="glass fixed inset-x-0 bottom-0 z-(--z-sticky) border-t border-border pb-[env(safe-area-inset-bottom,0px)] lg:hidden">
      <div className="mx-auto grid w-full max-w-(--container-app) px-1 pt-1.5 pb-2.5" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((t) => (
          <TabLink key={t.href} item={t} />
        ))}
      </div>
    </nav>
  );
}
