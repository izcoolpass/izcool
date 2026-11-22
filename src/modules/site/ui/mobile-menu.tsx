"use client";

import { ArrowRight, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { Route } from "next";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface MenuItem {
  label: string;
  href: string;
  external: boolean;
}

const PILL = "flex h-13 w-full items-center justify-center rounded-control font-display text-base font-bold no-underline";

function Item({ item, onNavigate, className, children }: { item: MenuItem; onNavigate: () => void; className: string; children: React.ReactNode }) {
  if (item.external) return <a href={item.href} className={className}>{children}</a>;
  return <Link href={item.href as Route} onNavigate={onNavigate} className={className}>{children}</Link>;
}

/** The phone menu: a full-screen sheet over the page. Escape and the close button leave it; focus goes to the close button and back. */
export function MobileMenu({ items, home, demo, login, contact }: { items: MenuItem[]; home: MenuItem; demo: MenuItem; login: MenuItem; contact: MenuItem }) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closer.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    const trigger = opener.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      trigger?.focus();
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <button ref={opener} type="button" aria-label="Abrir o menu" aria-expanded={open} onClick={() => setOpen(true)} className="grid size-11 place-items-center rounded-full bg-white/15 text-white">
        <Menu aria-hidden className="size-6" />
      </button>
      {open ? createPortal(
        <div role="dialog" aria-modal="true" aria-label="Menu do site" className="fixed inset-0 z-(--z-modal) flex flex-col overflow-y-auto bg-linear-160 from-cobalt to-cobalt-deep text-white">
          <div className="flex h-18 shrink-0 items-center justify-between px-5">
            <Image src="/brand/izcool-pass-logo-branco.svg" alt="izcool pass" width={116} height={54} priority />
            <button ref={closer} type="button" aria-label="Fechar o menu" onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-full bg-white/15">
              <X aria-hidden className="size-6" />
            </button>
          </div>
          <nav aria-label="Principal" className="flex flex-col px-5 pt-6">
            {[home, ...items].map((item) => (
              <Item key={item.label} item={item} onNavigate={() => setOpen(false)} className="flex h-16 items-center justify-between border-b border-white/15 font-display text-3xl font-bold text-white no-underline">
                {item.label}
                <ArrowRight aria-hidden className="size-5.5 text-white/70" />
              </Item>
            ))}
          </nav>
          <div className="flex flex-col gap-3 px-5 py-8">
            <Item item={demo} onNavigate={() => setOpen(false)} className={`${PILL} border-[1.5px] border-white/50 text-white`}>{demo.label}</Item>
            <Item item={login} onNavigate={() => setOpen(false)} className={`${PILL} bg-white text-night`}>{login.label}</Item>
            <Item item={contact} onNavigate={() => setOpen(false)} className={`${PILL} bg-mint text-night`}>{contact.label}</Item>
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
