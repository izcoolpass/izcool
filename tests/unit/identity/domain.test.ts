import { describe, expect, it } from "vitest";
import { newPasswordSchema, parseLoginIdentifier, passwordSchema } from "@/modules/identity/domain/credentials";
import { LINK_LOGIN_WINDOW_SECONDS, recentLinkLogin } from "@/modules/identity/domain/link-login";
import { areaOf, homeOf, profileKey, resolveActiveProfile, type Profile } from "@/modules/identity/domain/profiles";

const admin: Profile = { kind: "role", id: "11111111-1111-4111-8111-111111111111", role: "school_admin", schoolId: "s1", partnerId: null, networkId: null, scopeName: "Escola A" };
const card: Profile = { kind: "card", id: "22222222-2222-4222-8222-222222222222", memberKind: "student", status: "active", schoolId: "s2", scopeName: "Escola B" };

describe("login identifier (US2.1)", () => {
  it("accepts an email (normalized) or a valid CPF with or without mask", () => {
    expect(parseLoginIdentifier("  Maria@Escola.COM ")).toEqual({ kind: "email", email: "maria@escola.com" });
    expect(parseLoginIdentifier("529.982.247-25")).toEqual({ kind: "cpf", cpf: "52998224725" });
    expect(parseLoginIdentifier("52998224725")).toEqual({ kind: "cpf", cpf: "52998224725" });
  });

  it("rejects malformed emails and invalid CPFs", () => {
    expect(parseLoginIdentifier("maria@")).toBeNull();
    expect(parseLoginIdentifier("111.111.111-11")).toBeNull();
    expect(parseLoginIdentifier("12345")).toBeNull();
  });
});

describe("password policy (mirrors Supabase Auth config)", () => {
  it("requires 10+ characters mixing letters and digits, at most 72 bytes", () => {
    expect(passwordSchema.safeParse("curta1").success).toBe(false);
    expect(passwordSchema.safeParse("somenteletras").success).toBe(false);
    expect(passwordSchema.safeParse("1234567890").success).toBe(false);
    expect(passwordSchema.safeParse("carteirinha2026").success).toBe(true);
    expect(passwordSchema.safeParse(`a1${"é".repeat(36)}`).success).toBe(false);
  });

  it("requires the confirmation to match", () => {
    const result = newPasswordSchema.safeParse({ password: "carteirinha2026", passwordConfirm: "carteirinha2025" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["passwordConfirm"]);
  });
});

describe("recent link login (V03)", () => {
  const now = 1_800_000_000;
  it("accepts a link-based login inside the window only", () => {
    expect(recentLinkLogin([{ method: "recovery", timestamp: now - 60 }], now)).toBe(true);
    expect(recentLinkLogin([{ method: "invite", timestamp: now - LINK_LOGIN_WINDOW_SECONDS - 1 }], now)).toBe(false);
  });

  it("ignores password logins, string-form amr, future timestamps and missing claims", () => {
    expect(recentLinkLogin([{ method: "password", timestamp: now }], now)).toBe(false);
    expect(recentLinkLogin(["otp"], now)).toBe(false);
    expect(recentLinkLogin([{ method: "otp", timestamp: now + 600 }], now)).toBe(false);
    expect(recentLinkLogin(undefined, now)).toBe(false);
  });
});

describe("profiles (D49, D64)", () => {
  it("maps every profile to one area and home", () => {
    expect(areaOf(admin)).toBe("escola");
    expect(homeOf(card)).toBe("/carteirinha");
    expect(profileKey(admin)).toBe(`r:${admin.id}`);
    expect(profileKey(card)).toBe(`c:${card.id}`);
  });

  it("uses the signed choice only while it is still a live profile", () => {
    expect(resolveActiveProfile([admin, card], profileKey(card))).toEqual({ kind: "selected", profile: card });
    expect(resolveActiveProfile([admin, card], "r:revoked")).toEqual({ kind: "choose", profiles: [admin, card] });
    expect(resolveActiveProfile([admin], "c:stale")).toEqual({ kind: "selected", profile: admin });
    expect(resolveActiveProfile([], null)).toEqual({ kind: "none" });
  });
});
