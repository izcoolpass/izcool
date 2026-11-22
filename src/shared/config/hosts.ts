/**
 * D119: which address the request came in on decides what opens. Pure (no process access) so it is
 * unit-tested. Without `adminUrl` the system runs in single mode and nothing here changes behavior.
 */

export type HostKind = "app" | "admin" | "other" | "single";
export type AppEnv = "local" | "test" | "production";

export type HostDecision = { action: "next" } | { action: "redirect"; to: string } | { action: "notFound" };

export interface HostConfig {
  appUrl: string;
  adminUrl?: string | undefined;
  appEnv: AppEnv;
}

/** Pages the admin address serves besides /admin/**: sign-in and session support, health and third-party pass-throughs. */
const ADMIN_HOST_PATHS = [
  "/admin",
  "/login",
  "/auth/confirm",
  "/esqueci-senha",
  "/redefinir-senha",
  "/conta",
  "/escolher-perfil",
  "/link-expirado",
  "/muitas-tentativas",
  "/acesso-negado",
  "/manutencao",
  "/api/health",
  "/monitoring",
  "/ingest",
  "/sentry-tunnel",
] as const;

/** Lowercase hostname without port; null when the value is not a usable host. */
export function normalizeHost(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const hostname = new URL(`http://${value.trim()}`).hostname.toLowerCase();
    return hostname === "" ? null : hostname;
  } catch {
    return null;
  }
}

function hostOfUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Exact hostname match only: `admin.izcool.com.br.evil.com` is never the admin address. */
export function classifyHost(host: string | null | undefined, { appUrl, adminUrl }: HostConfig): HostKind {
  const adminHost = hostOfUrl(adminUrl);
  if (!adminHost) return "single";
  const current = normalizeHost(host);
  if (current === null) return "other";
  if (current === adminHost) return "admin";
  if (current === hostOfUrl(appUrl)) return "app";
  return "other";
}

function trimTrailingSlash(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function isAdminPath(pathname: string): boolean {
  return isUnder(trimTrailingSlash(pathname), "/admin");
}

export function hostDecision(kind: HostKind, pathname: string, appEnv: AppEnv, adminUrl?: string, search = ""): HostDecision {
  if (kind === "single") return { action: "next" };
  const path = trimTrailingSlash(pathname);

  if (kind === "admin") {
    if (path === "/") return { action: "redirect", to: "/admin" };
    return ADMIN_HOST_PATHS.some((prefix) => isUnder(path, prefix)) ? { action: "next" } : { action: "notFound" };
  }

  if (kind === "other" && appEnv !== "production") return { action: "next" };

  if (isAdminPath(path)) {
    if (kind === "other" || !adminUrl) return { action: "notFound" };
    return { action: "redirect", to: `${new URL(adminUrl).origin}${pathname}${search}` };
  }
  return { action: "next" };
}

/**
 * D120: the super admin area asks for the second step (AAL2) in production and on the admin address
 * (also the test one). Test previews, single mode in local/test and CI do not, so PRs can be checked.
 */
export function adminMfaRequired({ appEnv, hostKind }: { appEnv: AppEnv; hostKind: HostKind }): boolean {
  return appEnv === "production" || hostKind === "admin";
}

/**
 * D121: the demo has no super admin. With demo mode on, `/admin` and everything under it answer 404 on
 * any address (there is no admin address either). Null = the demo has no opinion about this path.
 */
export function demoDecision(demo: boolean, pathname: string): HostDecision | null {
  return demo && isAdminPath(pathname) ? { action: "notFound" } : null;
}
