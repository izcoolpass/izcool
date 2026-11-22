import type { RateLimiter, SecurityEventSink } from "@/modules/security";
import type { Analytics } from "@/shared/domain/analytics";
import { canonicalEmail } from "@/shared/domain/email";
import type { LoginIdentifier } from "../domain/credentials";
import type { AuthDirectory, AuthMailer, AuthSession, IdentityStore } from "./ports";

/** The demo's derived passwords and the e-mail/password locks. Never reaches the client. */
export interface DemoDeps {
  passwordFor(email: string): string;
}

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
  /** D121: set only when DEMO_MODE is on. Null/absent = normal behavior everywhere. */
  demo?: DemoDeps | null;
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

/** One spelling per address: trimmed, lowercase, and an IPv4-mapped IPv6 (`::ffff:1.2.3.4`) is the plain IPv4. */
export function normaliseIp(ip: string): string {
  return ip.trim().toLowerCase().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, "");
}

/** Strict per-(account, IP) key. Without a trusted IP (local, tests) it degrades to per account. The IP is normalised, so the login limiter and the support unlock build the same key. */
export function accountIpKey(account: string, ip: string | null): string {
  return `${account}|${ip ? normaliseIp(ip) : "sem-ip"}`;
}
