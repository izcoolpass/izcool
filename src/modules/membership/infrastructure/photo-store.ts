import "server-only";
import { executorOf } from "@/shared/infrastructure/db/executor";
import { withUserTransaction } from "@/shared/infrastructure/db/session";
import { toPortraitWebp } from "@/shared/infrastructure/image/portrait";
import type { PhotoProcessor, PhotoStore } from "../application/ports";
import { PHOTO_MIN_SOURCE, PHOTO_OUTPUT } from "../domain/photo";
import { pgErrorOf } from "./member-sql";
import { insertDraftSql, reviewPhotoSql, submitDraftSql, viewablePhotoSql } from "./photo-sql";

const identity = (actor: { accountId: string; requestIp: string | null }) => ({ accountId: actor.accountId, requestIp: actor.requestIp ?? undefined });

/** Both sides run as the caller's own session — no privileged connection for the rows. */
export const photoStore: PhotoStore = {
  async createDraft(card, path, upload) {
    try {
      const photoId = await withUserTransaction(identity(card), async (tx) => {
        const id = await insertDraftSql(executorOf(tx), card, path);
        await upload();
        return id;
      });
      return { photoId };
    } catch (error) {
      const e = pgErrorOf(error);
      if (e.code === "P0001" && e.hint === "card_inactive") return "card_inactive";
      // RLS: not this account's card, or the account is not active.
      if (e.code === "42501") return "forbidden";
      throw error;
    }
  },

  async submit(card, photoId) {
    try {
      return await withUserTransaction(identity(card), (tx) => submitDraftSql(executorOf(tx), card, photoId));
    } catch (error) {
      const e = pgErrorOf(error);
      if (e.code === "P0001" && (e.hint === "draft_expired" || e.hint === "card_inactive")) return e.hint;
      throw error;
    }
  },

  async review(schoolId, input, actor) {
    return withUserTransaction(identity(actor), (tx) => reviewPhotoSql(executorOf(tx), schoolId, input));
  },

  async viewable(viewer, photoId) {
    return withUserTransaction(identity(viewer), (tx) => viewablePhotoSql(executorOf(tx), viewer, photoId));
  },
};

export const photoProcessor: PhotoProcessor = {
  portrait: (bytes) => toPortraitWebp(bytes, { ...PHOTO_OUTPUT, minWidth: PHOTO_MIN_SOURCE.width, minHeight: PHOTO_MIN_SOURCE.height }),
};
