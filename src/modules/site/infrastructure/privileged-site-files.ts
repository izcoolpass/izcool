import "server-only";
import { log } from "@/shared/infrastructure/logger";
import { storageBucket } from "@/shared/infrastructure/supabase/privileged-storage";
import { imageObjectPath } from "../domain/content";
import type { SiteFiles } from "../application/site-ports";

/** Private bucket `site-assets` (D130): only the server writes and reads; `/api/site-assets` is the public face. */
const bucket = () => storageBucket("site-assets");

export const siteFiles: SiteFiles = {
  async put(file, bytes, contentType) {
    const { error } = await bucket().upload(imageObjectPath(file), bytes, { contentType, upsert: false, cacheControl: "31536000" });
    if (error) throw new Error(`storage upload failed: ${error.message}`);
  },

  async remove(file) {
    const { error } = await bucket().remove([imageObjectPath(file)]);
    if (error) throw new Error(`storage remove failed: ${error.message}`);
  },

  async read(file) {
    const { data, error } = await bucket().download(imageObjectPath(file));
    if (error || !data) {
      log.warn("site asset read failed", { reason: error?.message ?? "no data" });
      return null;
    }
    return new Uint8Array(await data.arrayBuffer());
  },
};
