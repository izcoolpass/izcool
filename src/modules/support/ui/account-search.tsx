"use client";

import { Search, SearchX, UserSearch } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/feedback";
import { FormError } from "@/shared/ui/form-status";
import { TextField } from "@/shared/ui/text-field";
import type { Result } from "@/shared/kernel/result";
import { SEARCH_LIMIT, type AccountSearchOutcome } from "../application/read";
import { AccountResults } from "./account-views";

export type SearchState = Result<AccountSearchOutcome> | null;
export type SearchAction = (state: SearchState, data: FormData) => Promise<SearchState>;

function summary(outcome: AccountSearchOutcome, count: number): string {
  const what = outcome.kind === "cpf" ? "Busca por CPF" : `Busca por “${outcome.echo}”`;
  if (count === SEARCH_LIMIT) return `${what}: mostrando as ${SEARCH_LIMIT} primeiras contas. Refine a busca para ver outras.`;
  return `${what}: ${count === 1 ? "1 conta encontrada" : `${count} contas encontradas`}.`;
}

/**
 * The search runs as a server action, never as a GET: what is typed (a CPF included) stays out of the
 * URL, the history, the access logs and the Referer. A CPF is not put back in the box either.
 */
export function AccountSearch({ action }: { action: SearchAction }) {
  const [state, submit, pending] = useActionState(action, null);
  const outcome = state?.success ? state.data : null;
  const results = outcome?.results ?? null;

  return (
    <div className="flex flex-col gap-6">
      <form action={submit} role="search" className="flex flex-wrap items-end gap-3">
        <TextField
          name="q" label="Buscar por e-mail, nome, CPF ou código da carteirinha" defaultValue={outcome?.echo ?? ""} leadingIcon={<Search />} className="min-w-56 flex-1"
          autoComplete="off" description="O CPF serve só para encontrar a conta. Ele nunca aparece na tela nem no endereço da página."
        />
        <Button type="submit" variant="primary" size="md" loading={pending}>
          Buscar
        </Button>
      </form>
      <FormError state={state} title="Não foi possível buscar" />
      {results === null ? (
        <EmptyState icon={<UserSearch />} title="Busque uma conta" reason="Digite o e-mail, o nome, o CPF ou o código da carteirinha. Nome pede pelo menos 2 letras." />
      ) : (
        <>
          <p aria-live="polite" className="text-body-md text-muted-foreground">
            {outcome ? summary(outcome, results.length) : null}
          </p>
          <AccountResults rows={results} empty={<EmptyState icon={<SearchX />} title="Nenhuma conta encontrada" reason="Confira a escrita ou tente outro dado da pessoa, como o e-mail ou o código da carteirinha." />} />
        </>
      )}
    </div>
  );
}
