/**
 * D124: where the site's links go. Pure, so the targets are unit-tested.
 * Pages of the site live under `/site` on every address except the marketing one (previews, local, test);
 * the marketing address serves the same pages at the root.
 */

export const SITE_PAGES = ["/", "/alunos", "/escolas", "/lojas", "/seguranca", "/contato"] as const;
export type SitePage = (typeof SITE_PAGES)[number];

/** The demo is its own deployment and address (D121). */
export const DEMO_URL = "https://demo.izcool.com.br";
/** The one address shown on the site and used by the contact form. */
export const CONTACT_EMAIL = "contato@izcool.com.br";

export type LinkTarget = `site:${SitePage}` | `app:/${string}` | "demo";

export interface LinkContext {
  /** "/site" when the page was reached under that prefix, "" on the marketing address. */
  base: "" | "/site";
  /** Origin of the app address, used from the marketing address (where `/login` is not an app route). */
  appOrigin: string;
}

export function resolveTarget(target: LinkTarget, { base, appOrigin }: LinkContext): { href: string; external: boolean } {
  if (target === "demo") return { href: DEMO_URL, external: true };
  if (target.startsWith("site:")) {
    const page = target.slice("site:".length);
    return { href: page === "/" ? base || "/" : `${base}${page}`, external: false };
  }
  const path = target.slice("app:".length);
  // Under /site the app is the same deployment: a relative link is always right. From the marketing address it is another host.
  return base === "/site" ? { href: path, external: false } : { href: `${appOrigin}${path}`, external: true };
}

/** `/site/...` → "/site"; anything else → "". Reads the path the visitor typed. */
export function baseOfPath(pathname: string | null | undefined): LinkContext["base"] {
  return pathname === "/site" || pathname?.startsWith("/site/") || pathname?.startsWith("/site?") ? "/site" : "";
}

export function absoluteUrl(origin: string, page: SitePage, base: "" | "/site" = ""): string {
  const clean = origin.replace(/\/+$/, "");
  return page === "/" ? `${clean}${base || "/"}` : `${clean}${base}${page}`;
}
