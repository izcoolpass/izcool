import { describe, expect, it } from "vitest";
import { scrollEdges, shouldRefresh } from "@/shared/ui/scroll-edges";

describe("scrollEdges", () => {
  it("shows only the end hint at the start", () => {
    expect(scrollEdges(0, 300, 900)).toEqual({ start: false, end: true });
  });
  it("shows both hints in the middle", () => {
    expect(scrollEdges(200, 300, 900)).toEqual({ start: true, end: true });
  });
  it("shows only the start hint at the end", () => {
    expect(scrollEdges(600, 300, 900)).toEqual({ start: true, end: false });
  });
  it("shows none when everything fits", () => {
    expect(scrollEdges(0, 300, 300)).toEqual({ start: false, end: false });
  });
});

describe("shouldRefresh", () => {
  it("throttles refreshes inside the gap", () => {
    expect(shouldRefresh(1_000, 0, 5_000)).toBe(false);
    expect(shouldRefresh(5_000, 0, 5_000)).toBe(true);
  });
});
