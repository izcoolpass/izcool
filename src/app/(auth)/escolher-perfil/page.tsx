import { UserRoundX } from "lucide-react";
import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { areaOf, AuthHeading, homeFor, ProfilePicker, requireSession, SubmitForm } from "@/modules/identity";
import { safeReturnPath } from "@/shared/kernel/return-path";
import { EmptyState } from "@/shared/ui/feedback";
import { selectProfileAction, signOutAction } from "../actions";

export const metadata: Metadata = { title: "Escolher perfil" };

/** Profile picker (D49): shown when an account has more than one profile; also the "switch" page. */
export default async function ChooseProfilePage({ searchParams }: PageProps<"/escolher-perfil">) {
  const params = await searchParams;
  const next = safeReturnPath(typeof params.next === "string" ? params.next : null);
  const state = await requireSession();
  if (state.kind === "suspended") redirect("/acesso-negado?motivo=conta-suspensa");
  if (state.kind === "invited") redirect("/convite");

  const { profiles } = state.context;
  if (profiles.length === 1) redirect(homeFor(areaOf(profiles[0]!), next) as Route);

  return (
    <>
      <AuthHeading title={profiles.length ? "Como você quer entrar?" : "Nenhum acesso ativo"} description={`Olá, ${state.context.account.fullName.split(" ")[0]}.`} />
      {profiles.length ? (
        <ProfilePicker profiles={profiles} action={selectProfileAction} next={next} />
      ) : (
        <EmptyState
          icon={<UserRoundX />}
          title="Sua conta não tem carteirinha nem acesso ativo"
          reason="Isso acontece quando a escola ou a loja ainda não concluiu seu cadastro, ou quando o acesso foi encerrado. Fale com a secretaria da escola."
        />
      )}
      <SubmitForm action={signOutAction} label="Sair" variant="ghost" />
    </>
  );
}
