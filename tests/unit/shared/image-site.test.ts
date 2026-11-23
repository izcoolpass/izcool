import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { toHeroWebp, toIconSet, toShareJpeg } from "@/shared/infrastructure/image/site";

const png = (width: number, height: number, background = "#336699") => sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
const info = async (bytes: Uint8Array) => {
  const meta = await sharp(bytes).metadata();
  return { format: meta.format, width: meta.width, height: meta.height, exif: meta.exif };
};

describe("site image pipelines (D130, D131)", () => {
  it("hero: WebP, at most 1600 px wide, never enlarged, no metadata", async () => {
    const big = await toHeroWebp(await png(2400, 1200), { maxWidth: 1600, minWidth: 800 });
    if (typeof big === "string") throw new Error(big);
    expect(await info(big.webp)).toMatchObject({ format: "webp", width: 1600, height: 800 });
    const small = await toHeroWebp(await png(1000, 500), { maxWidth: 1600, minWidth: 800 });
    if (typeof small === "string") throw new Error(small);
    expect((await info(small.webp)).width).toBe(1000);
    expect(await toHeroWebp(await png(700, 700), { maxWidth: 1600, minWidth: 800 })).toBe("too_small");
    expect(await toHeroWebp(new Uint8Array([1, 2, 3]), { maxWidth: 1600, minWidth: 800 })).toBe("unreadable");
  });

  it("share image: exactly 1200 x 630 JPEG (cover crop), too small is refused", async () => {
    const out = await toShareJpeg(await png(2000, 2000), { width: 1200, height: 630 });
    if (typeof out === "string") throw new Error(out);
    expect(await info(out.jpeg)).toMatchObject({ format: "jpeg", width: 1200, height: 630 });
    expect(await toShareJpeg(await png(1000, 600), { width: 1200, height: 630 })).toBe("too_small");
  });

  it("icon set: PNG 32, 180, 192, 512 and a maskable 512 with the logo inside the safe zone", async () => {
    const out = await toIconSet(await png(1024, 1024, "#ff0000"), { minSide: 512, background: "#1A4BFF" });
    if (typeof out === "string") throw new Error(out);
    const sizes = { "32": 32, "180": 180, "192": 192, "512": 512, maskable: 512 } as const;
    for (const [name, side] of Object.entries(sizes)) expect(await info(out.icons[name as keyof typeof sizes]), name).toMatchObject({ format: "png", width: side, height: side });
    // The corner of the maskable icon is the brand background; its centre is the logo.
    const { data } = await sharp(out.icons.maskable).raw().toBuffer({ resolveWithObject: true });
    const channels = data.length / (512 * 512);
    const at = (x: number, y: number) => [...data.slice((y * 512 + x) * channels, (y * 512 + x) * channels + 3)];
    expect(at(4, 4)).toEqual([0x1a, 0x4b, 0xff]);
    expect(at(256, 256)).toEqual([255, 0, 0]);
  });

  it("icon set: refuses a non-square image and a small one, with distinct answers", async () => {
    expect(await toIconSet(await png(800, 600), { minSide: 512, background: "#1A4BFF" })).toBe("not_square");
    expect(await toIconSet(await png(256, 256), { minSide: 512, background: "#1A4BFF" })).toBe("too_small");
    expect(await toIconSet(new Uint8Array([1, 2, 3]), { minSide: 512, background: "#1A4BFF" })).toBe("unreadable");
  });
});
