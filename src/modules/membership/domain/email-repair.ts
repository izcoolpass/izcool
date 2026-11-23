import { z } from "zod";

/**
 * Spreadsheet exports (Excel pt-BR) sometimes swallow the first dot of a domain, so a file arrives
 * with "maria@gmailcom". Pure repair: restore that dot, fix a few well-known provider typos, and
 * give up (null) when the address is still not valid. Never guesses beyond these explicit rules.
 */

const GLUED_TLD = ["com", "net", "org"] as const;

const DOMAIN_TYPOS: Readonly<Record<string, string>> = {
  "gmai.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "hotmsil.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "icloud.com.br": "icloud.com",
  "outlok.com": "outlook.com",
};

/** "gmailcom" → "gmail.com", "yahoocom.br" → "yahoo.com.br". Domains that already have a dot there are left alone. */
function restoreDot(domain: string): string {
  const [first = "", ...rest] = domain.split(".");
  const tail = rest.join(".");
  if (tail !== "" && tail !== "br") return domain;
  const suffix = GLUED_TLD.find((tld) => first.length > tld.length && first.endsWith(tld));
  if (!suffix) return domain;
  return [first.slice(0, -suffix.length), suffix, ...rest].join(".");
}

export function repairEmail(raw: string): { email: string; repaired: boolean } | null {
  const original = raw.trim().toLowerCase();
  const at = original.lastIndexOf("@");
  if (at <= 0) return null;
  const domain = restoreDot(original.slice(at + 1));
  const email = `${original.slice(0, at)}@${DOMAIN_TYPOS[domain] ?? domain}`;
  if (!z.email().safeParse(email).success) return null;
  return { email, repaired: email !== original };
}
