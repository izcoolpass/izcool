import { afterEach, describe, expect, it } from "vitest";
import { fail, ok } from "@/shared/kernel/result";
import { withSuccessToast } from "@/shared/ui/action-toast";
import { toastStore } from "@/shared/ui/toast-store";

afterEach(() => toastStore.clear());

const data = new FormData();
data.set("name", "Ana");

describe("withSuccessToast", () => {
  it("toasts the fixed message on success and returns the result untouched", async () => {
    const result = ok({ id: 1 });
    const out = await withSuccessToast(async () => result, "Logo removido.")(null, data);
    expect(out).toBe(result);
    expect(toastStore.getSnapshot()).toMatchObject([{ tone: "success", title: "Logo removido." }]);
  });

  it("builds the message from the submitted data", async () => {
    await withSuccessToast(async () => ok(null), (d) => `${String(d.get("name"))} salva.`)(null, data);
    expect(toastStore.getSnapshot()[0]?.title).toBe("Ana salva.");
  });

  it("stays silent on failure so the inline error is the only feedback", async () => {
    const failure = fail("VALIDATION_FAILED", { message: "Dados inválidos." });
    const out = await withSuccessToast(async () => failure, "Feito.")(null, data);
    expect(out).toBe(failure);
    expect(toastStore.getSnapshot()).toHaveLength(0);
  });
});
