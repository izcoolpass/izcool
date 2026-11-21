const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/**
 * D114: the identity of an inbox. Gmail ignores dots and "+tag" in the local part and treats
 * googlemail.com as gmail.com, so for those domains ONLY the canonical form drops them. Every other
 * domain is just trimmed and lowercased (exact). Mirror of `app_private.canonical_email` in SQL
 * (supabase/migrations/20261121000100_canonical_email.sql); the database is the authority.
 */
export function canonicalEmail(email: string): string {
  const value = email.trim().toLowerCase();
  const at = value.lastIndexOf("@");
  if (at < 0) return value;
  const domain = value.slice(at + 1);
  if (!GMAIL_DOMAINS.has(domain)) return value;
  const local = (value.slice(0, at).split("+")[0] ?? "").replaceAll(".", "");
  return local === "" ? value : `${local}@gmail.com`;
}
