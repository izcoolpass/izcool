/**
 * Security seams (plan §6). Each backlog upgrade — Upstash, Turnstile, MFA — is a new adapter
 * behind one of these ports plus configuration; no use case changes.
 */

export interface RateRule {
  /** Stable bucket name, e.g. "login.account" (DB check: ^[a-z0-9_.]{1,60}$). */
  bucket: string;
  limit: number;
  windowSeconds: number;
}

export interface RateCheck {
  rule: RateRule;
  /** Raw key (email, CPF, IP). Adapters digest it before storage — never persisted in clear. */
  key: string;
}

export interface RateVerdict {
  allowed: boolean;
  retryAfterSeconds: number;
  /** True when the refusal is only because the store was down and the rule fails closed (not a real limit hit). */
  unavailable?: boolean;
}

export interface RateOptions {
  /**
   * Limits that guard availability fail OPEN when the store is down (the default). Limits that
   * guard a disclosure (revealing PII, answering "does this CPF exist?") must fail CLOSED.
   */
  failClosed?: boolean;
}

export interface RateLimiter {
  /** Counts one hit on every check and returns the strictest verdict. */
  hit(checks: readonly RateCheck[], options?: RateOptions): Promise<RateVerdict>;
}

/**
 * Reading a limit without counting a hit. Separate from `RateLimiter` so only the callers that need
 * it (limits that count some outcomes and not others, like wrong PINs) have to provide it.
 */
export interface RatePeeker {
  /** The strictest verdict WITHOUT counting anything: `allowed` means one more hit would still fit. */
  peek(checks: readonly RateCheck[], options?: RateOptions): Promise<RateVerdict>;
}

export type SecuritySeverity = "info" | "warning" | "critical";

export interface SecurityEvent {
  kind: string;
  severity?: SecuritySeverity;
  statusCode?: number;
  actorAccountId?: string | null;
  schoolId?: string | null;
  partnerId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  method?: string;
  path?: string;
  /** Short, already-masked description. The sink scrubs it again. */
  message?: string;
  /** Support digest shown to the user on error pages. */
  digest?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface SecurityEventSink {
  record(event: SecurityEvent): Promise<void>;
}

/** Progressive CAPTCHA seam: today a no-op that always passes. */
export interface BotChallenge {
  readonly enabled: boolean;
  verify(token: string | null, ip: string | null): Promise<boolean>;
}

/** MFA seam: today no role requires aal2; privileged use cases already call `requireAal2`. */
export interface MfaPolicy {
  requiresAal2(input: { roles: readonly string[]; mfaRequired: boolean }): boolean;
}
