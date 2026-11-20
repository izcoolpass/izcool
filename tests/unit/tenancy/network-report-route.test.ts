import { describe, expect, it, vi } from "vitest";
import { fail, ok, type Result } from "@/shared/kernel/result";

let next: Result<{ csv: string; filename: string }> = ok({ csv: "a;b\r\n", filename: "rede.csv" });

vi.mock("@/modules/identity", () => ({ requireActor: async () => ({ accountId: "a", requestIp: null }) }));
vi.mock("@/modules/tenancy", () => ({ networkReportDeps: () => ({}), networkReport: async () => next }));

const { GET } = await import("@/app/(areas)/rede/relatorio/route");
const request = () => new Request("https://app.test/rede/relatorio?periodo=30d");

describe("network report download status codes", () => {
  it("answers 429 with Retry-After only when rate limited", async () => {
    next = fail("RATE_LIMITED", { retryAfterSeconds: 120 });
    const limited = await GET(request());
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("120");
  });

  it("maps other failures to their own 4xx, without Retry-After", async () => {
    next = fail("VALIDATION_FAILED");
    const invalid = await GET(request());
    expect(invalid.status).toBe(422);
    expect(invalid.headers.get("Retry-After")).toBeNull();
    expect(invalid.headers.get("Cache-Control")).toBe("private, no-store");

    next = fail("FORBIDDEN");
    expect((await GET(request())).status).toBe(403);
  });

  it("serves the CSV on success", async () => {
    next = ok({ csv: "a;b\r\n", filename: "rede.csv" });
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain("rede.csv");
  });
});
