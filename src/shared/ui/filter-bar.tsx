"use client";

import { LoaderCircle, Search } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { isValidCpf } from "@/shared/domain/cpf";
import type { Result } from "@/shared/kernel/result";
import { SelectField, type SelectOption } from "./select-field";
import { TextField } from "./text-field";

const TYPING_DELAY_MS = 350;

/**
 * Search + status filter. Filters live in the URL (shareable, back button works) and the server
 * applies them in SQL, but changing them is a soft navigation inside a transition: the shell and
 * this bar stay put (focus included) and only the results re-render. Typing is debounced.
 * Without JavaScript it still works as a plain GET form. Any change restarts at page 1.
 * With `stashCpf`, a full valid CPF is never put in the URL (INPUT-2): it goes to that server
 * action and the URL only says `?busca=cpf`.
 */
export function FilterBar({ q, status, statuses, searchLabel, stashCpf }: { q: string; status: string; statuses: readonly SelectOption[]; searchLabel: string; stashCpf?: (cpf: string) => Promise<Result<{ busca: string }>> }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(q);
  const [state, setState] = useState(status);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function apply(next: { q: string; status: string }) {
    clearTimeout(timer.current);
    const text = next.q.trim();
    startTransition(async () => {
      const params = new URLSearchParams();
      const stashed = stashCpf && isValidCpf(text) ? await stashCpf(text) : null;
      if (stashed?.success) params.set("busca", stashed.data.busca);
      else if (text && !stashed) params.set("q", text);
      if (next.status) params.set("status", next.status);
      const search = params.toString();
      router.replace((search ? `${pathname}?${search}` : pathname) as Route, { scroll: false });
    });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    apply({ q: query, status: state });
  }

  return (
    <form method="get" role="search" onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <TextField
        name="q"
        label={searchLabel}
        value={query}
        onChange={(value) => {
          setQuery(value);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => apply({ q: value, status: state }), TYPING_DELAY_MS);
        }}
        leadingIcon={<Search />}
        className="min-w-56 flex-1"
      />
      <SelectField
        name="status"
        label="Situação"
        value={state}
        onChange={(value) => {
          setState(value);
          apply({ q: query, status: value });
        }}
        options={[{ value: "", label: "Todas" }, ...statuses]}
        className="w-44"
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
