import { describe, expect, it, vi } from "vitest";
import { MAX_VISIBLE, createToastStore } from "@/shared/ui/toast-store";

describe("toast store", () => {
  it("keeps the newest on top and at most 3 visible", () => {
    const store = createToastStore();
    for (let i = 0; i < 5; i += 1) store.push("info", `t${i}`);
    const titles = store.getSnapshot().map((t) => t.title);
    expect(titles).toEqual(["t4", "t3", "t2"]);
    expect(titles).toHaveLength(MAX_VISIBLE);
  });

  it("uses per-tone durations and 6s for toasts with an action", () => {
    const store = createToastStore();
    store.push("error", "e");
    store.push("success", "s", { action: { label: "Desfazer", onAction: () => undefined } });
    const [withAction, error] = store.getSnapshot();
    expect(error?.durationMs).toBe(8000);
    expect(withAction?.durationMs).toBe(6000);
  });

  it("notifies subscribers and dismisses", () => {
    const store = createToastStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const id = store.push("success", "ok");
    store.dismiss(id);
    store.dismiss(id);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot()).toHaveLength(0);
    unsubscribe();
  });
});
