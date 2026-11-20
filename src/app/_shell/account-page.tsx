import { Repeat } from "lucide-react";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { accountProfileDeps, AccountProfileForm, NewPasswordForm, profileKey, profileLabel, readAccountProfile, requireActor } from "@/modules/identity";
import type { Area } from "@/shared/domain/access";
import { formatBrPhone } from "@/shared/domain/phone";
import { Badge } from "@/shared/ui/badge";
import { ButtonLink } from "@/shared/ui/button-link";
import { Card } from "@/shared/ui/card";
import { InstallAppPrompt } from "@/shared/ui/install/install-app-prompt";
import { PageHeader } from "@/shared/ui/navigation";
import { changePasswordAction, updateAccountProfileAction } from "../(auth)/actions";

/**
 * "Minha conta" for any area, drawn inside that area's own shell: the person's data, the profiles
 * they can act as, and the password. One component, mounted at `<area>/conta` by each area.
 */
export async function AccountPage({ area }: { area: Area }) {
  const actor = await requireActor(area);
  const account = await readAccountProfile(accountProfileDeps(), actor.accountId);
  if (!account) notFound();
  const active = profileKey(actor.profile);
  return (
    <div className="@container flex flex-col gap-6">
      <PageHeader title="Minha conta" description="Seus dados, os perfis que você usa e a senha de acesso." />
      <div className="flex max-w-4xl flex-col gap-4">
        <Section
          id="dados"
          title="Seus dados"
          description="O nome aparece no menu e nos registros de quem você atende."
        >
          <AccountProfileForm action={updateAccountProfileAction} fullName={account.fullName} email={account.email} phone={account.phone ? formatBrPhone(account.phone) : ""} />
        </Section>
        <Section id="senha" title="Trocar senha" description="Depois da troca, os outros aparelhos conectados à sua conta saem automaticamente.">
          <NewPasswordForm action={changePasswordAction} submitLabel="Salvar nova senha" withCurrent successMessage="Senha alterada. Os outros aparelhos foram desconectados." />
        </Section>
        <Section
          id="perfis"
          title="Seus perfis"
          description={actor.profiles.length > 1 ? "Você acessa o sistema por mais de um perfil." : "Este é o perfil da sua conta."}
        >
          <ul className="flex flex-col divide-y divide-border">
            {actor.profiles.map((profile) => (
              <li key={profileKey(profile)} className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block text-body-md font-semibold">{profileLabel(profile)}</span>
                  <span className="block text-body-md text-muted-foreground">{profile.scopeName}</span>
                </span>
                {profileKey(profile) === active ? <Badge tone="info">Em uso</Badge> : null}
              </li>
            ))}
          </ul>
          {actor.profiles.length > 1 ? (
            <ButtonLink href="/escolher-perfil" variant="secondary" className="mt-4 self-start">
              <Repeat aria-hidden />
              Trocar perfil
            </ButtonLink>
          ) : null}
        </Section>
        <InstallAppPrompt variant="inline" />
      </div>
    </div>
  );
}

/** Narrow container: title above the form. Wide container: title and help beside it, form kept readable. */
function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <Card as="section" aria-labelledby={id} className="grid gap-4 @[720px]:grid-cols-[minmax(0,15rem)_minmax(0,28rem)] @[720px]:gap-10">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id={id} className="text-title-md">{title}</h2>
        <p className="text-body-md text-muted-foreground">{description}</p>
      </div>
      <div className="flex min-w-0 flex-col">{children}</div>
    </Card>
  );
}
