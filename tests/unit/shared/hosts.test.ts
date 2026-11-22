import { describe, expect, it } from "vitest";
import { adminMfaRequired, classifyHost, demoDecision, hostDecision, normalizeHost, type HostConfig } from "@/shared/config/hosts";

const config: HostConfig = { appUrl: "https://app.izcool.com.br", adminUrl: "https://admin.izcool.com.br", appEnv: "production" };

describe("classifyHost (D119)", () => {
  it("matches the exact hostname, ignoring case and port", () => {
    expect(classifyHost("admin.izcool.com.br", config)).toBe("admin");
    expect(classifyHost("ADMIN.Izcool.com.br", config)).toBe("admin");
    expect(classifyHost("admin.izcool.com.br:443", config)).toBe("admin");
    expect(classifyHost("app.izcool.com.br", config)).toBe("app");
    expect(classifyHost("APP.izcool.com.br:3000", config)).toBe("app");
  });

  it("never treats look-alike hosts as admin or app", () => {
    for (const host of ["admin.izcool.com.br.evil.com", "xadmin.izcool.com.br", "evil.com/admin.izcool.com.br", "izcool.com.br", "admin.izcool.com.br@evil.com", "", null, undefined]) {
      expect(classifyHost(host, config), String(host)).toBe("other");
    }
  });

  it("is single mode without an admin URL", () => {
    expect(classifyHost("app.izcool.com.br", { ...config, adminUrl: undefined })).toBe("single");
    expect(classifyHost("anything.test", { ...config, adminUrl: undefined })).toBe("single");
  });

  it("normalizes hosts", () => {
    expect(normalizeHost("Foo.Test:8080")).toBe("foo.test");
    expect(normalizeHost("")).toBeNull();
  });
});

describe("hostDecision (D119)", () => {
  const ADMIN = config.adminUrl;
  const decide = (kind: Parameters<typeof hostDecision>[0], path: string, env: HostConfig["appEnv"] = "production", search = "") => hostDecision(kind, path, env, ADMIN, search);

  it("single mode never intervenes", () => {
    expect(hostDecision("single", "/admin", "production")).toEqual({ action: "next" });
    expect(hostDecision("single", "/escola", "production")).toEqual({ action: "next" });
  });

  it("admin host serves /admin/** and the session pages", () => {
    for (const path of ["/admin", "/admin/", "/admin/contas/1", "/login", "/auth/confirm", "/esqueci-senha", "/redefinir-senha", "/conta", "/conta/senha", "/escolher-perfil", "/link-expirado", "/muitas-tentativas", "/acesso-negado", "/manutencao", "/api/health", "/monitoring/envelope", "/ingest/e", "/sentry-tunnel"]) {
      expect(decide("admin", path), path).toEqual({ action: "next" });
    }
  });

  it("admin host sends the root to /admin and 404s everything else", () => {
    expect(decide("admin", "/")).toEqual({ action: "redirect", to: "/admin" });
    for (const path of ["/escola", "/rede/x", "/carteirinha", "/administrador", "/adminx", "/loginx", "/ativar", "/termos", "/api/cron/purge", "/api/fotos/1", "/contas"]) {
      expect(decide("admin", path), path).toEqual({ action: "notFound" });
    }
  });

  it("app host redirects /admin/** to the admin host keeping path and query", () => {
    expect(decide("app", "/admin")).toEqual({ action: "redirect", to: "https://admin.izcool.com.br/admin" });
    expect(decide("app", "/admin/", "production", "?a=1&b=2")).toEqual({ action: "redirect", to: "https://admin.izcool.com.br/admin/?a=1&b=2" });
    expect(decide("app", "/admin/seguranca/9", "test", "?code=x")).toEqual({ action: "redirect", to: "https://admin.izcool.com.br/admin/seguranca/9?code=x" });
  });

  it("app host leaves everything else alone, including look-alike paths", () => {
    for (const path of ["/", "/login", "/escola", "/administrador", "/adminx"]) expect(decide("app", path), path).toEqual({ action: "next" });
  });

  it("redirects to the origin of an admin URL that has a trailing slash or path", () => {
    expect(hostDecision("app", "/admin", "test", "https://admin.izcool.com.br/", "")).toEqual({ action: "redirect", to: "https://admin.izcool.com.br/admin" });
  });

  it("other hosts (previews) open everything outside production", () => {
    for (const env of ["local", "test"] as const) {
      expect(decide("other", "/admin", env)).toEqual({ action: "next" });
      expect(decide("other", "/escola", env)).toEqual({ action: "next" });
    }
  });

  it("other hosts in production behave as app without admin, and never redirect to the real admin", () => {
    expect(decide("other", "/admin")).toEqual({ action: "notFound" });
    expect(decide("other", "/admin/contas", "production", "?x=1")).toEqual({ action: "notFound" });
    expect(decide("other", "/escola")).toEqual({ action: "next" });
    expect(decide("other", "/")).toEqual({ action: "next" });
  });
});

describe("adminMfaRequired (D120)", () => {
  it("is required in production, on any address", () => {
    for (const hostKind of ["app", "admin", "other", "single"] as const) expect(adminMfaRequired({ appEnv: "production", hostKind })).toBe(true);
  });

  it("is required on the admin address of the test environment", () => {
    expect(adminMfaRequired({ appEnv: "test", hostKind: "admin" })).toBe(true);
    expect(adminMfaRequired({ appEnv: "local", hostKind: "admin" })).toBe(true);
  });

  it("is not required on test previews, test single mode or local", () => {
    expect(adminMfaRequired({ appEnv: "test", hostKind: "other" })).toBe(false);
    expect(adminMfaRequired({ appEnv: "test", hostKind: "single" })).toBe(false);
    expect(adminMfaRequired({ appEnv: "test", hostKind: "app" })).toBe(false);
    expect(adminMfaRequired({ appEnv: "local", hostKind: "single" })).toBe(false);
  });
});

describe("demoDecision (D121)", () => {
  it("answers 404 for /admin and below only in demo mode", () => {
    for (const path of ["/admin", "/admin/", "/admin/escolas", "/admin/a/b"]) {
      expect(demoDecision(true, path), path).toEqual({ action: "notFound" });
      expect(demoDecision(false, path), path).toBeNull();
    }
  });

  it("has no opinion about other paths", () => {
    for (const path of ["/", "/login", "/administrador", "/escola/admin"]) expect(demoDecision(true, path), path).toBeNull();
  });
});
