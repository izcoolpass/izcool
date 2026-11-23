import "server-only";
import sharp from "sharp";

const DECODABLE = new Set(["jpeg", "png", "webp"]);
/** Decompression-bomb guard (INPUT-3): a 4 MB upload can still decode to a huge bitmap. */
const MAX_INPUT_PIXELS = 36_000_000;

export type SiteImageFailure = "unreadable" | "too_small";

function open(bytes: Uint8Array) {
  return sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error", autoOrient: true, animated: false });
}

/** D130 hero image: decode, auto-orient, at most 1600 px wide, WebP, no metadata. */
export async function toHeroWebp(bytes: Uint8Array, spec: { maxWidth: number; minWidth: number }): Promise<{ webp: Uint8Array } | SiteImageFailure> {
  try {
    const image = open(bytes);
    const meta = await image.metadata();
    if (!DECODABLE.has(meta.format)) return "unreadable";
    if (meta.autoOrient.width < spec.minWidth) return "too_small";
    const webp = await image.resize({ width: spec.maxWidth, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    return { webp: new Uint8Array(webp) };
  } catch {
    return "unreadable";
  }
}

/** D130 share image: exactly width × height (cover crop), JPEG because social networks dislike WebP; transparency goes onto white. */
export async function toShareJpeg(bytes: Uint8Array, spec: { width: number; height: number }): Promise<{ jpeg: Uint8Array } | SiteImageFailure> {
  try {
    const image = open(bytes);
    const meta = await image.metadata();
    if (!DECODABLE.has(meta.format)) return "unreadable";
    if (meta.autoOrient.width < spec.width || meta.autoOrient.height < spec.height) return "too_small";
    const jpeg = await image
      .flatten({ background: "#ffffff" })
      .resize(spec.width, spec.height, { fit: "cover", position: "centre" })
      .jpeg({ quality: 86 })
      .toBuffer();
    return { jpeg: new Uint8Array(jpeg) };
  } catch {
    return "unreadable";
  }
}

export type IconFiles = Record<"32" | "180" | "192" | "512" | "maskable", Uint8Array>;

/**
 * D131 icon set from one square source: PNG 32, 192 and 512 keep transparency; 180 (Apple) is flattened onto the
 * brand background because iOS paints transparency black; `maskable` keeps the logo inside the 80% safe zone.
 */
export async function toIconSet(bytes: Uint8Array, spec: { minSide: number; background: string }): Promise<{ icons: IconFiles } | SiteImageFailure | "not_square"> {
  try {
    const image = open(bytes);
    const meta = await image.metadata();
    if (!DECODABLE.has(meta.format)) return "unreadable";
    const { width, height } = meta.autoOrient;
    if (width !== height) return "not_square";
    if (width < spec.minSide) return "too_small";
    const source = await image.png().toBuffer();
    const square = (size: number) => sharp(source).resize(size, size, { fit: "cover" });
    const [s32, s192, s512, s180, maskable] = await Promise.all([
      square(32).png().toBuffer(),
      square(192).png().toBuffer(),
      square(512).png().toBuffer(),
      square(180).flatten({ background: spec.background }).png().toBuffer(),
      sharp({ create: { width: 512, height: 512, channels: 3, background: spec.background } })
        .composite([{ input: await square(410).png().toBuffer(), gravity: "centre" }])
        .png()
        .toBuffer(),
    ]);
    return { icons: { "32": new Uint8Array(s32), "180": new Uint8Array(s180), "192": new Uint8Array(s192), "512": new Uint8Array(s512), maskable: new Uint8Array(maskable) } };
  } catch {
    return "unreadable";
  }
}
