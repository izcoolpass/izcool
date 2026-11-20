"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "../cn";

const ITEMS = [
  { href: "/parceiro/balcao", label: "Validar", exact: true },
  { href: "/parceiro/balcao/registros", label: "Registros", exact: false },
  { href: "/parceiro", label: "Painel da loja", exact: true },
] as const;

/** The counter's pills (Validar, Registros) and the way back to the store's panel. */
export function CounterNav() {
  const pathname = usePathname();
  return (
    <>
      {ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn("inline-flex min-h-11 items-center rounded-control px-3 text-body-lg no-underline", active ? "bg-inverse-foreground/15 font-semibold text-inverse-foreground" : "text-inverse-foreground/75 hover:text-inverse-foreground")}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
