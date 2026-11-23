import { describe, expect, it, vi } from "vitest";
import { listAccounts } from "@/modules/support/application/read";
import { ACCOUNTS_PAGE_SIZE, pageWindow, parseAccountListQuery } from "@/modules/support/domain/account-list";
import { ADMIN, makeDeps, NOT_SUPER } from "./harness";

describe("parseAccountListQuery", () => {
  it("defaults to page 1 and no filter", () => {
    expect(parseAccountListQuery({})).toEqual({ pagina: 1, q: "" });
  });
  it("accepts a page and a trimmed filter, taking the first of repeated params", () => {
    expect(parseAccountListQuery({ pagina: ["3", "9"], q: "  ana " })).toEqual({ pagina: 3, q: "ana" });
  });
  it("falls back on garbage, zero, negatives and absurd pages", () => {
    for (const pagina of ["abc", "0", "-2", "1.5", "999999999"]) expect(parseAccountListQuery({ pagina }).pagina).toBe(1);
  });
});

describe("pageWindow", () => {
  it("an empty list still has one page", () => {
    expect(pageWindow(0, 1)).toEqual({ page: 1, pageCount: 1, offset: 0 });
  });
  it("counts pages by the page size and gives the offset", () => {
    expect(pageWindow(ACCOUNTS_PAGE_SIZE + 1, 2)).toEqual({ page: 2, pageCount: 2, offset: ACCOUNTS_PAGE_SIZE });
    expect(pageWindow(ACCOUNTS_PAGE_SIZE, 1).pageCount).toBe(1);
  });
  it("clamps a page past the end and below one", () => {
    expect(pageWindow(60, 99).page).toBe(3);
    expect(pageWindow(60, 0).page).toBe(1);
  });
});

describe("listAccounts", () => {
  it("is super admin only", async () => {
    expect(await listAccounts(makeDeps(), NOT_SUPER, { pagina: 1, q: "" })).toMatchObject({ success: false, error: { code: "FORBIDDEN" } });
  });
  it("lists everything without a filter", async () => {
    const deps = makeDeps();
    await listAccounts(deps, ADMIN, { pagina: 2, q: "" });
    expect(deps.store.list).toHaveBeenCalledWith(null, 2);
  });
  it("filters like the search and digests a CPF", async () => {
    const deps = makeDeps();
    await listAccounts(deps, ADMIN, { pagina: 1, q: "Ana Silva" });
    expect(deps.store.list).toHaveBeenLastCalledWith({ kind: "name", value: "Ana Silva" }, 1);
    await listAccounts(deps, ADMIN, { pagina: 1, q: "123.456.789-09" });
    expect(deps.store.list).toHaveBeenLastCalledWith({ kind: "cpf", digest: "cpf:12345678909" }, 1);
    expect(JSON.stringify(vi.mocked(deps.store.list).mock.calls)).not.toContain("digits");
  });
  it("a filter too short to search matches nothing, without a query", async () => {
    const deps = makeDeps();
    expect(await listAccounts(deps, ADMIN, { pagina: 1, q: "a" })).toMatchObject({ success: true, data: { rows: [], total: 0 } });
    expect(deps.store.list).not.toHaveBeenCalled();
  });
});
