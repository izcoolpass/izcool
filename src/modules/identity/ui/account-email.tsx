import { Lock } from "lucide-react";
import { EmailChangeDialog } from "./email-change-dialog";

type Action = Parameters<typeof EmailChangeDialog>[0]["action"];

/** The login e-mail: wraps instead of clipping, looks read-only (no input chrome, lock icon), and offers the D115 change. */
export function AccountEmail({ email, action, nextAllowedLabel }: { email: string; action: Action; nextAllowedLabel: string | null }) {
  return (
    <div className="flex flex-col gap-1">
      <p id="email-label" className="text-sm font-medium leading-[18px]">E-mail de acesso</p>
      <p className="flex items-start gap-2 rounded-control border border-dashed border-border bg-subtle px-3 py-2.5 text-body-md text-subtle-foreground">
        <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{email}</span>
      </p>
      <p className="mb-2 text-label-sm text-muted-foreground">É com ele que você entra. Para trocar, use o botão abaixo e confirme pelo novo e-mail.</p>
      <EmailChangeDialog action={action} nextAllowedLabel={nextAllowedLabel} />
    </div>
  );
}
