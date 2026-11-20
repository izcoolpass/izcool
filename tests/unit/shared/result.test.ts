import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AppError, httpStatusFor } from "@/shared/kernel/errors";
import { fail, failFromAppError, failFromZod, ok } from "@/shared/kernel/result";

describe("Result contract", () => {
  it("wraps data", () => {
    expect(ok({ id: 1 })).toEqual({ success: true, data: { id: 1 } });
  });

  it("uses the default pt-BR message for a code", () => {
    const result = fail("FORBIDDEN");
    expect(result).toEqual({ success: false, error: { code: "FORBIDDEN", message: "Você não tem permissão para fazer isso." } });
  });

  it("maps zod issues to field errors", () => {
    const parsed = z.object({ name: z.string().min(3, "Nome curto"), tags: z.array(z.string()) }).safeParse({ name: "a", tags: [1] });
    if (parsed.success) throw new Error("expected failure");
    const result = failFromZod(parsed.error);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.code).toBe("VALIDATION_FAILED");
    expect(result.error.fields?.name).toEqual(["Nome curto"]);
    expect(result.error.fields?.["tags.0"]).toHaveLength(1);
  });

  it("carries retry-after from an AppError", () => {
    const result = failFromAppError(new AppError("RATE_LIMITED", { retryAfterSeconds: 90 }));
    expect(result).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 90 } });
  });

  it("maps codes to HTTP statuses", () => {
    expect(httpStatusFor("VALIDATION_FAILED")).toBe(422);
    expect(httpStatusFor("RATE_LIMITED")).toBe(429);
    expect(new AppError("NOT_FOUND").httpStatus).toBe(404);
  });
});
