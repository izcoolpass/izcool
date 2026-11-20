import { onlyDigits } from "./cpf";

/** Brazilian phone → E.164 (+55 + DDD + 8/9 digits), or null. Accepts "(11) 91234-5678", "+55 11…". */
export function parseBrPhone(input: string): string | null {
  let d = onlyDigits(input);
  // National numbers are 10 (landline) or 11 (mobile) digits; 12/13 means the +55 country code came along.
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  if (!/^[1-9]{2}/.test(d)) return null;
  if (d.length === 11 && d[2] !== "9") return null;
  return `+55${d}`;
}

/** +5511912345678 → (11) 91234-5678 */
export function formatBrPhone(e164: string): string {
  const d = onlyDigits(e164).replace(/^55/, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return e164;
}

/** wa.me deep link — navigation only, no API (Blueprint §3.5). */
export function whatsappLink(e164: string, text?: string): string {
  const base = `https://wa.me/${onlyDigits(e164)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
