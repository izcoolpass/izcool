import { SubmitForm } from "@/modules/identity";
import { signOutAction } from "./actions";

/**
 * "Continue as X?" (V30): a link opened from someone else's email would sign this browser into THEIR
 * account. Showing whose account this is — with a one-tap way out — defuses that login CSRF.
 */
export function SignedInAs({ email }: { email: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-subtle px-4 py-3 text-body-md">
      <p className="min-w-0">
        Conta: <strong className="break-all">{email}</strong>
      </p>
      <SubmitForm action={signOutAction} label="Não é você? Sair" variant="ghost" size="sm" block={false} />
    </div>
  );
}
