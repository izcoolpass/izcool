import type { RateLimiter, SecurityEventSink } from "@/modules/security";
import type { Analytics } from "@/shared/domain/analytics";
import { canonicalEmail } from "@/shared/domain/email";
import type { LoginIdentifier } from "../domain/credentials";
import type { AuthDirectory, AuthMailer, AuthSession, IdentityStore } from "./ports";

export type DigestDomain = "cpf" | "activation_code" | "subject";

/** Everything the identity use cases touch, injected so they are unit-testable with fakes. */
export interface IdentityDeps {
  session: AuthSession;
  mailer: AuthMailer;
  directory: AuthDirectory;
  store: IdentityStore;
  limiter: RateLimiter;
  events: SecurityEventSink;
  /** Product metrics (anonymous, no personal data). Optional so tests can omit it. */
  analytics?: Analytics;
  digest: (value: string, domain: DigestDomain) => string;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  /** Runs `task` after the response is sent (`after()` in production), so its duration is not observable. */
  defer: (task: () => Promise<void>) => void;
}

export interface RequestInfo {
  ip: string | null;
  userAgent: string | null;
}

/**
 * Pads a failure path to a fixed floor so "unknown CPF" and "wrong password" take the same time
 * (V29: v2 answered faster for CPFs without an account).
 */
export async function padTo(deps: Pick<IdentityDeps, "now" | "sleep">, startedAt: number, floorMs: number): Promise<void> {
  const elapsed = deps.now() - startedAt;
  if (elapsed < floorMs) await deps.sleep(floorMs - elapsed + Math.floor(Math.random() * 60));
}

/** Non-reversible tag for events: lets the console group attempts on one account without PII. */
export function subjectTag(deps: Pick<IdentityDeps, "digest">, value: string): string {
  return deps.digest(value.trim().toLowerCase(), "subject").slice(0, 12);
}

/**
 * Rate-limit key of the ACCOUNT behind a login identifier (D98): its email when one is known, so an
 * email and a CPF of the same person share one budget; otherwise the identifier itself.
 */
export function accountKey(email: string | null, identifier: LoginIdentifier): string {
  // Keyed by the canonical e-mail (D114): every Gmail variant of one inbox shares one budget.
  if (email) return canonicalEmail(email);
  return identifier.kind === "email" ? canonicalEmail(identifier.email) : `cpf:${identifier.cpf}`;
}

/** Strict per-(account, IP) key. Without a trusted IP (local, tests) it degrades to per account. */
export function accountIpKey(account: string, ip: string | null): string {
  return `${account}|${ip ?? "sem-ip"}`;
}
