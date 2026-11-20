import { describe, expect, it } from "vitest";
import { CPF_SEARCH_TTL_SECONDS, openCpfSearch, sealCpfSearch } from "@/modules/membership/infrastructure/cpf-search-cookie";
import { signValue } from "@/shared/infrastructure/crypto/signed-value";

const ring = { k1: Buffer.alloc(32, 3).toString("base64") };
const ACCOUNT = "33333333-3333-4333-8333-333333333333";
const NOW = 1_800_000_000;

describe("CPF search kept out of the URL (INPUT-2)", () => {
  it("opens only for the same account and before the TTL", () => {
    const token = sealCpfSearch(ACCOUNT, "52998224725", NOW, ring, "k1");
    expect(token).not.toContain("52998224725");
    expect(openCpfSearch(token, ACCOUNT, NOW + 60, ring)).toBe("52998224725");
    expect(openCpfSearch(token, "44444444-4444-4444-8444-444444444444", NOW + 60, ring)).toBeNull();
    expect(openCpfSearch(token, ACCOUNT, NOW + CPF_SEARCH_TTL_SECONDS, ring)).toBeNull();
    expect(CPF_SEARCH_TTL_SECONDS).toBeLessThanOrEqual(600);
  });

  it("rejects missing, forged, foreign-purpose and malformed values", () => {
    expect(openCpfSearch(undefined, ACCOUNT, NOW, ring)).toBeNull();
    expect(openCpfSearch(signValue(`${ACCOUNT}|52998224725|${NOW + 60}`, "profile", ring, "k1"), ACCOUNT, NOW, ring)).toBeNull();
    expect(openCpfSearch(signValue(`${ACCOUNT}|123|${NOW + 60}`, "cpf_search", ring, "k1"), ACCOUNT, NOW, ring)).toBeNull();
    expect(openCpfSearch(signValue(`${ACCOUNT}|52998224725|soon`, "cpf_search", ring, "k1"), ACCOUNT, NOW, ring)).toBeNull();
    expect(openCpfSearch(signValue(`${ACCOUNT}|52998224725|${NOW + 60}|x`, "cpf_search", ring, "k1"), ACCOUNT, NOW, ring)).toBeNull();
  });
});
