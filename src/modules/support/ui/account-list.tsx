import { SearchX, UserX } from "lucide-react";
import type { Route } from "next";
import { EmptyState } from "@/shared/ui/feedback";
import { Pagination } from "@/shared/ui/navigation";
import type { AccountPage } from "../application/ports";
import { AccountResults } from "./account-views";

/** The default view of /admin/contas: every account, newest first, with the total and the page links. `q` is only ever text that is safe to show. */
export function AccountList({ data, q }: { data: AccountPage; q: string }) {
  const hrefFor = (page: number) => `/admin/contas?${new URLSearchParams({ ...(q ? { q } : {}), pagina: String(page) })}` as Route;
  return (
    <div className="flex flex-col">
      <AccountResults
        rows={data.rows}
        caption={q ? "Contas que combinam com a busca" : "Contas"}
        empty={
          q ? (
            <EmptyState icon={<SearchX />} title="Nenhuma conta encontrada" reason="Confira a escrita ou tente outro dado da pessoa, como o e-mail ou o código da carteirinha. Nome pede pelo menos 2 letras." />
          ) : (
            <EmptyState icon={<UserX />} title="Nenhuma conta ainda" reason="Quando alguém tiver uma conta, ela aparece aqui." />
          )
        }
      />
      <Pagination page={data.page} pageCount={data.pageCount} total={data.total} hrefFor={hrefFor} noun="contas" nounOne="conta" />
      {data.pageCount > 1 ? (
        <p className="tabular mt-2 text-sm text-muted-foreground">
          Página {data.page} de {data.pageCount}
        </p>
      ) : null}
    </div>
  );
}
