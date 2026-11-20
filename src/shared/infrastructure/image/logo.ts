import "server-only";
import sharp from "sharp";

export type LogoOutput = { webp: Uint8Array } | "unreadable" | "too_small";

const DECODABLE = new Set(["jpeg", "png", "webp"]);
/**
 * Decompression-bomb guard (INPUT-3): the output is a 256-512 px square, so 4 M pixels (2000×2000)
 * is already ~4× more than any logo source needs.
 */
const MAX_INPUT_PIXELS = 4_000_000;

/**
 * Logo pipeline (V16, D91): decode, auto-orient, fit WHOLE inside a transparent square (a logo is
 * never cropped) and re-encode as WebP with alpha. No metadata is written.
 */
export async function toLogoWebp(bytes: Uint8Array, spec: { size: number; minSide: number }): Promise<LogoOutput> {
  try {
    const image = sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error", autoOrient: true, animated: false });
    const meta = await image.metadata();
    if (!DECODABLE.has(meta.format)) return "unreadable";
    const { width, height } = meta.autoOrient;
    if (Math.min(width, height) < spec.minSide) return "too_small";
    const webp = await image
      .resize(spec.size, spec.size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 90, alphaQuality: 100 })
      .toBuffer();
    return { webp: new Uint8Array(webp) };
  } catch {
    return "unreadable";
  }
}
