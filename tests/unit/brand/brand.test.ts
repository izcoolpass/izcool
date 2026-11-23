import { describe, expect, it, vi } from "vitest";
import { brandIconFile, resetBrandIcon, uploadBrandIcon } from "@/modules/brand/application/brand";
import type { BrandActor, BrandDeps, ClearOutcome, IconOutput } from "@/modules/brand/application/ports";

const ADMIN: BrandActor = { accountId: "11111111-1111-4111-8111-111111111111", requestIp: null, isSuperAdmin: true };
const OTHER: BrandActor = { ...ADMIN, isSuperAdmin: false };
const ID = "66666666-6666-4666-8666-666666666666";
const OLD_ID = "55555555-5555-4555-8555-555555555555";
const OLD = `brand/app/${OLD_ID}`;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const one = new Uint8Array([1]);
const SET: IconOutput = { icons: { "32": one, "180": one, "192": one, "512": one, maskable: one } };

function deps(image: IconOutput = SET) {
  return {
    store: {
      list: vi.fn(async () => []),
      set: vi.fn(async (_a: BrandActor, _s: string, _p: string, upload: () => Promise<void>) => {
        await upload();
        return { kind: "ok" as const, previous: OLD as string | null };
      }),
      clear: vi.fn(async (): Promise<ClearOutcome> => ({ kind: "ok", previous: OLD })),
    },
    files: { put: vi.fn(async () => undefined), removePrefix: vi.fn(async () => undefined), read: vi.fn(async (): Promise<Uint8Array | null> => new Uint8Array([7])) },
    images: { icons: vi.fn(async () => image) },
    newId: () => ID,
  } satisfies BrandDeps;
}

const code = (r: { success: boolean; error?: { code: string } }) => (r.success ? "ok" : r.error?.code);
const message = (r: { success: boolean; error?: { message: string } }) => (r.success ? "" : (r.error?.message ?? ""));

describe("uploadBrandIcon (D131)", () => {
  it("stores the five sizes under a new prefix and deletes the previous files after the commit", async () => {
    const d = deps();
    const result = await uploadBrandIcon(d, ADMIN, "app", PNG);
    expect(result).toEqual({ success: true, data: { version: ID } });
    expect(d.store.set).toHaveBeenCalledWith(ADMIN, "app", `brand/app/${ID}`, expect.any(Function));
    expect(d.files.put).toHaveBeenCalledWith(`brand/app/${ID}`, SET.icons);
    expect(d.files.removePrefix).toHaveBeenCalledWith(OLD);
  });

  it("refuses anyone who is not a super admin before touching the file", async () => {
    const d = deps();
    expect(code(await uploadBrandIcon(d, OTHER, "app", PNG))).toBe("FORBIDDEN");
    expect(d.images.icons).not.toHaveBeenCalled();
  });

  it("refuses an unknown slot, an empty file, a big file and bytes that are not an image", async () => {
    const d = deps();
    expect(code(await uploadBrandIcon(d, ADMIN, "../x", PNG))).toBe("VALIDATION_FAILED");
    expect(message(await uploadBrandIcon(d, ADMIN, "app", new Uint8Array()))).toMatch(/Escolha/);
    expect(message(await uploadBrandIcon(d, ADMIN, "app", new Uint8Array(2 * 1024 * 1024 + 1)))).toMatch(/2 MB/);
    expect(message(await uploadBrandIcon(d, ADMIN, "app", new Uint8Array([1, 2, 3, 4])))).toMatch(/PNG, JPG ou WebP/);
    expect(d.images.icons).not.toHaveBeenCalled();
  });

  it("says why the image was refused: not square, too small, unreadable", async () => {
    expect(message(await uploadBrandIcon(deps("not_square"), ADMIN, "app", PNG))).toMatch(/quadrado/);
    expect(message(await uploadBrandIcon(deps("too_small"), ADMIN, "app", PNG))).toMatch(/512/);
    expect(message(await uploadBrandIcon(deps("unreadable"), ADMIN, "app", PNG))).toMatch(/abrir/);
  });

  it("removes the new files when the row cannot be saved", async () => {
    const d = deps();
    d.store.set.mockRejectedValueOnce(new Error("db down"));
    await expect(uploadBrandIcon(d, ADMIN, "app", PNG)).rejects.toThrow("db down");
    expect(d.files.removePrefix).toHaveBeenCalledWith(`brand/app/${ID}`);
  });
});

describe("resetBrandIcon and brandIconFile (D131)", () => {
  it("goes back to the default and deletes the files; a slot without upload is NOT_FOUND", async () => {
    const d = deps();
    expect(code(await resetBrandIcon(d, ADMIN, "test"))).toBe("ok");
    expect(d.files.removePrefix).toHaveBeenCalledWith(OLD);
    d.store.clear.mockResolvedValueOnce({ kind: "not_found" });
    expect(code(await resetBrandIcon(d, ADMIN, "test"))).toBe("NOT_FOUND");
    expect(code(await resetBrandIcon(d, OTHER, "test"))).toBe("FORBIDDEN");
  });

  it("serves the uploaded file (immutable only for the live version) or falls back to the default", async () => {
    const d = deps();
    const rows = [{ slot: "app" as const, filePrefix: OLD, updatedAt: "" }];
    expect(await brandIconFile(d, rows, { slot: "app", size: "32", v: OLD_ID })).toMatchObject({ success: true, data: { kind: "file", current: true } });
    expect(d.files.read).toHaveBeenCalledWith(`${OLD}/32.png`);
    expect(await brandIconFile(d, rows, { slot: "app", size: "32", v: "old" })).toMatchObject({ data: { kind: "file", current: false } });
    expect(await brandIconFile(d, rows, { slot: "admin", size: "32" })).toEqual({ success: true, data: { kind: "default" } });
    d.files.read.mockResolvedValueOnce(null);
    expect(await brandIconFile(d, rows, { slot: "app", size: "32" })).toEqual({ success: true, data: { kind: "default" } });
  });

  it("answers NOT_FOUND for a slot or size that does not exist", async () => {
    const d = deps();
    expect(code(await brandIconFile(d, [], { slot: "nope", size: "32" }))).toBe("NOT_FOUND");
    expect(code(await brandIconFile(d, [], { slot: "app", size: "64" }))).toBe("NOT_FOUND");
  });
});
