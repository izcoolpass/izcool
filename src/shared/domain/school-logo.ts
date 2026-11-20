/**
 * The app's own address of a school logo (D91). The file name changes with every upload, so the
 * browser may keep it; `/api/logos/...` checks the viewer may read the school on every request.
 */
export function logoUrl(path: string): string {
  return `/api/logos/${path}`;
}
