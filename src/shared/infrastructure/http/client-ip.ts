type HeaderSource = { get(name: string): string | null | undefined };

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** The value when it is an IP address; null otherwise (the `inet` columns reject garbage). */
function validIp(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value || value.length > 45) return null;
  if (IPV4.test(value)) return value;
  if (value.includes(":") && /^[0-9a-fA-F:.]+$/.test(value) && value.split("::").length <= 2) return value;
  return null;
}

/**
 * Client IP from the ONE header the hosting platform guarantees (`TRUSTED_IP_HEADER`, V19). Any
 * other forwarding header is client-controlled and would let an attacker reset per-IP limits.
 * Without a configured header there is no trustworthy IP: per-IP limits are skipped (per-account
 * limits still apply) and logs carry no IP — better than an invented one.
 */
export function clientIp(headers: HeaderSource, trustedHeader: string | undefined): string | null {
  if (!trustedHeader) return null;
  return validIp(headers.get(trustedHeader.toLowerCase())?.split(",")[0]);
}
