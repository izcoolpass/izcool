import type { Profile } from "../domain/profiles";

export type AccountStatus = "invited" | "active" | "suspended";

/** Verified JWT claims of the request's Supabase session. */
export interface AuthClaims {
  accountId: string;
  sessionId: string;
  aal: string;
  amr: ReadonlyArray<{ method?: unknown; timestamp?: unknown } | string> | undefined;
}

export interface SessionContext {
  account: { id: string; fullName: string; email: string; status: AccountStatus; mfaRequired: boolean };
  /** False once the Auth session was revoked (password change elsewhere, suspension). */
  sessionLive: boolean;
  profiles: Profile[];
}

export type SignInOutcome = "ok" | "invalid" | "throttled";
export type EmailLinkType = "invite" | "recovery" | "magiclink";

/** Supabase Auth bound to the current request's cookies (the user's own session). */
export interface AuthSession {
  claims(): Promise<AuthClaims | null>;
  signInWithPassword(email: string, password: string, options: { sessionOnly: boolean }): Promise<SignInOutcome>;
  verifyEmailLink(tokenHash: string, type: EmailLinkType): Promise<boolean>;
  updatePassword(password: string): Promise<"ok" | "rejected">;
  signOut(scope: "local" | "others"): Promise<void>;
}

/** Auth side effects that do not touch the caller's cookies. */
export interface AuthMailer {
  /**
   * Re-authenticates with the current password on a throwaway (cookie-less) session and sets the new
   * one there — Auth's `secure_password_change` requires a recent login, which that session is.
   */
  changePasswordWithCurrent(email: string, current: string, next: string): Promise<"ok" | "wrong_current" | "rejected">;
  sendRecovery(email: string): Promise<void>;
  sendLoginLink(email: string): Promise<void>;
}

/** Auth Admin (service role) — privileged. */
export interface AuthDirectory {
  /** Creates the Auth user unconfirmed and emails an invite link; `exists` when already registered. */
  invite(email: string, fullName: string): Promise<{ status: "invited"; userId: string } | { status: "exists" } | { status: "failed" }>;
}

export interface ConsentInput {
  accountId: string;
  email: string;
  ip: string | null;
  userAgent: string | null;
}

export interface ActivationMatch {
  memberId: string;
  schoolId: string;
  fullName: string;
  /** The code typed at `/ativar`: the claim binds only while THIS code is still the card's live one. */
  codeDigest: string;
}

export interface IdentityStore {
  loginEmailForCpf(cpfDigest: string): Promise<string | null>;
  accountByEmail(email: string): Promise<{ id: string; status: AccountStatus } | null>;
  sessionContext(claims: AuthClaims): Promise<SessionContext | null>;
  /** invited → active with consents, bound activation claim and audit, in one transaction. */
  /** "ok_bound": the account was also bound to the member card it was invited for. */
  acceptInvite(input: ConsentInput): Promise<"ok" | "ok_bound" | "not_invited">;
  /** Validates code + CPF + birth date against an active member with no account and a live code. */
  matchActivation(input: { codeDigest: string; cpfDigest: string; birthDate: string }): Promise<ActivationMatch | null>;
  /**
   * Creates the invited account row (when new) and the pending claim. `kept_other`: the account
   * already has a live claim for another member, which is kept untouched (AUTHZ-9).
   */
  createActivationClaim(input: { accountId: string; email: string; fullName: string; match: ActivationMatch; newAccount: boolean }): Promise<"saved" | "kept_other">;
  /** Binds the member to the account, consumes the code and drops the claim — one transaction. */
  completeActivation(accountId: string): Promise<"bound" | "none" | "expired">;
  recordPasswordChange(accountId: string, reason: "reset" | "change", ip: string | null): Promise<void>;
  suspendAccount(input: { accountId: string; actorAccountId: string; reason: string }): Promise<void>;
}
