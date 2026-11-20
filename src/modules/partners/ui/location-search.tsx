"use client";

import { LoaderCircle, Search } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { TextField } from "@/shared/ui/text-field";

const TYPING_DELAY_MS = 350;

/** Search box of the addresses page: the text lives in the URL (`q`), the server filters. */
export function LocationSearch({ q }: { q: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Back/forward changes the URL under the input: adopt it when it differs from what is typed.
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    setSyncedQ(q);
    if (query.trim() !== q) setQuery(q);
  }
  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(text: string) {
    clearTimeout(timer.current);
    startTransition(() => {
      const value = text.trim();
      router.replace((value ? `${pathname}?${new URLSearchParams({ q: value })}` : pathname) as Route, { scroll: false });
    });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    apply(query);
  }

  return (
    <form method="get" role="search" onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <TextField
        name="q"
        label="Buscar por nome, rua, bairro ou cidade"
        value={query}
        onChange={(value) => {
          setQuery(value);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => apply(value), TYPING_DELAY_MS);
        }}
        leadingIcon={<Search />}
        className="min-w-56 max-w-md flex-1"
      />
      <p aria-live="polite" className="flex h-11 items-center gap-1.5 text-sm text-muted-foreground">
        {pending ? (
          <>
            <LoaderCircle aria-hidden className="size-4 animate-spin" />
            Atualizando…
          </>
        ) : null}
      </p>
    </form>
  );
}
