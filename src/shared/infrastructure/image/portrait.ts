import "server-only";
import sharp from "sharp";

export interface PortraitSpec {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
}

export type PortraitOutput = { webp: Uint8Array } | "unreadable" | "too_small";

const DECODABLE = new Set(["jpeg", "png", "webp"]);
/**
 * Decompression-bomb guard (INPUT-3): every decoded pixel costs ~3-4 bytes of RAM per request.
 * Phones save 12 MP by default (4032×3024 ≈ 12.2 M) and the browser redraws the photo at
 * 1600 px before sending (photo-shrink.ts), so a real upload is ~2 MP. 16 M admits any 12 MP photo
 * sent as is, with margin; a 24 MP or 48 MP original is refused and the UI asks for another.
 */
const MAX_INPUT_PIXELS = 16_000_000;

/**
 * The server image pipeline (V16): decode, apply the EXIF orientation, crop to the target ratio
 * around the face-like region (sharp's "attention" strategy) and re-encode as WebP. Sharp writes no
 * metadata unless asked, so EXIF, GPS and ICC comments are gone from the output.
 */
export async function toPortraitWebp(bytes: Uint8Array, spec: PortraitSpec): Promise<PortraitOutput> {
  try {
    const image = sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error", autoOrient: true, animated: false });
    const meta = await image.metadata();
    if (!DECODABLE.has(meta.format)) return "unreadable";
    const { width, height } = meta.autoOrient;
    if (width < spec.minWidth || height < spec.minHeight) return "too_small";
    const webp = await image
      .resize(spec.width, spec.height, { fit: "cover", position: sharp.strategy.attention })
      .webp({ quality: 82 })
      .toBuffer();
    return { webp: new Uint8Array(webp) };
  } catch {
    // Truncated, corrupt or oversized input: sharp throws; the caller asks for another photo.
    return "unreadable";
  }
}
