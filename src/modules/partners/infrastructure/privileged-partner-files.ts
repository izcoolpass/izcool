import "server-only";
import { log } from "@/shared/infrastructure/logger";
import { storageBucket } from "@/shared/infrastructure/supabase/privileged-storage";
import type { LogoFiles } from "../application/ports";

/** Private bucket created by migration 0028; WebP only, because the server re-encodes every upload. */
const bucket = () => storageBucket("partner-logos");

export const partnerLogoFiles: LogoFiles = {
  async put(path, webp) {
    const { error } = await bucket().upload(path, webp, { contentType: "image/webp", upsert: false, cacheControl: "600" });
    if (error) throw new Error(`storage upload failed: ${error.message}`);
  },

  async remove(paths) {
    if (paths.length === 0) return;
    const { error } = await bucket().remove([...paths]);
    if (error) throw new Error(`storage remove failed: ${error.message}`);
  },

  async read(path) {
    const { data, error } = await bucket().download(path);
    if (error || !data) {
      log.warn("partner logo read failed", { reason: error?.message ?? "no data" });
      return null;
    }
    return new Uint8Array(await data.arrayBuffer());
  },
};
