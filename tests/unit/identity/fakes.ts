import { vi } from "vitest";
import type { IdentityDeps } from "@/modules/identity/application/deps";
import type { AuthClaims, SessionContext } from "@/modules/identity/application/ports";

export const ACCOUNT = "33333333-3333-4333-8333-333333333333";

export function claims(amr: AuthClaims["amr"] = [{ method: "password", timestamp: 1 }]): AuthClaims {
  return { accountId: ACCOUNT, sessionId: "44444444-4444-4444-8444-444444444444", aal: "aal1", amr };
}

export function context(status: SessionContext["account"]["status"]): SessionContext {
  return { account: { id: ACCOUNT, fullName: "Maria Souza", email: "maria@escola.com", status, mfaRequired: false }, sessionLive: true, profiles: [] };
}

/** In-memory deps with a controllable clock: `sleep` advances time instead of waiting. */
export function fakeDeps(overrides: Partial<{ [K in keyof IdentityDeps]: Partial<IdentityDeps[K]> }> = {}) {
  let now = 1_800_000_000_000;
  const deps: IdentityDeps = {
    session: {
      claims: vi.fn(async () => null),
      signInWithPassword: vi.fn(async () => "invalid" as const),
      verifyEmailLink: vi.fn(async () => ({ user: { id: ACCOUNT, email: "novo@escola.com" }, sessionIssued: true })),
      updatePassword: vi.fn(async () => "ok" as const),
      signOut: vi.fn(async () => undefined),
      ...overrides.session,
    },
    mailer: {
      changePasswordWithCurrent: vi.fn(async () => "ok" as const),
      requestEmailChange: vi.fn(async () => "ok" as const),
      sendRecovery: vi.fn(async () => undefined),
      sendLoginLink: vi.fn(async () => undefined),
      ...overrides.mailer,
    },
    directory: { invite: vi.fn(async () => ({ status: "invited" as const, userId: ACCOUNT })), setEmail: vi.fn(async () => true), ...overrides.directory },
    store: {
      loginEmailForCpf: vi.fn(async () => null),
      accountByEmail: vi.fn(async () => null),
      sessionContext: vi.fn(async () => null),
      acceptInvite: vi.fn(async () => "ok" as const),
      matchActivation: vi.fn(async () => null),
      createActivationClaim: vi.fn(async () => "saved" as const),
      completeActivation: vi.fn(async () => "bound" as const),
      recordPasswordChange: vi.fn(async () => undefined),
      suspendAccount: vi.fn(async () => undefined),
      emailChangeState: vi.fn(async () => ({ email: "maria@escola.com", emailChangedAt: null })),
      applyEmailChange: vi.fn(async () => ({ status: "ok" as const })),
      ...overrides.store,
    },
    limiter: { hit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })), ...overrides.limiter },
    events: { record: vi.fn(async () => undefined), ...overrides.events },
    digest: (value, domain) => `${domain}:${value}`,
    now: () => now,
    sleep: vi.fn(async (ms: number) => {
      now += ms;
    }),
    // Runs at once, so tests can assert the deferred side effect.
    defer: vi.fn((task: () => Promise<void>) => {
      void task();
    }),
  };
  return { deps, elapsed: () => now - 1_800_000_000_000, advance: (ms: number) => (now += ms) };
}

export const REQUEST = { ip: "203.0.113.7", userAgent: "vitest" };
