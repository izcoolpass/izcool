import { safeReturnPath, withoutQuery } from "./return-path";

/** The acceptance screen itself: a return path must never point back at it (no redirect loop). */
export const ACCEPTANCE_PATH = "/aceite";

/** A safe same-origin path to return to after accepting, or null (invalid, or the screen itself). */
export function acceptanceReturnPath(value: string | null | undefined): string | null {
  const path = safeReturnPath(value);
  if (!path) return null;
  const bare = withoutQuery(path);
  return bare === ACCEPTANCE_PATH || bare.startsWith(`${ACCEPTANCE_PATH}/`) ? null : path;
}

/** Where the gate sends a person who has something to accept, remembering the page they asked for. */
export function acceptanceUrl(currentPath: string | null | undefined): string {
  const next = acceptanceReturnPath(currentPath);
  return next ? `${ACCEPTANCE_PATH}?next=${encodeURIComponent(next)}` : ACCEPTANCE_PATH;
}
