/**
 * Progressive input masks (manual § Máscaras). They only format what was typed so far; the server
 * always re-validates. Pure functions, unit-tested.
 */
const digits = (v: string, max: number) => v.replace(/\D+/g, "").slice(0, max);

export type MaskName = "cpf" | "phone" | "cep" | "brl" | "memberCode" | "pin" | "cnpj" | "date" | "activationCode";

export const masks: Record<MaskName, (value: string) => string> = {
  cpf(value) {
    const d = digits(value, 11);
    return d
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  },
  cnpj(value) {
    const d = digits(value, 14);
    return d
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
  },
  phone(value) {
    const d = digits(value, 11);
    if (d.length <= 2) return d.length ? `(${d}` : "";
    const ddd = d.slice(0, 2);
    const rest = d.slice(2);
    const split = d.length === 11 ? 5 : 4;
    return rest.length > split ? `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}` : `(${ddd}) ${rest}`;
  },
  cep(value) {
    const d = digits(value, 8);
    return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
  },
  brl(value) {
    const d = digits(value, 11);
    if (!d) return "";
    const cents = Number(d);
    return (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  },
  memberCode(value) {
    return value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 13);
  },
  pin(value) {
    return digits(value, 4);
  },
  date(value) {
    const d = digits(value, 8);
    return d.replace(/^(\d{2})(\d)/, "$1/$2").replace(/^(\d{2})\/(\d{2})(\d)/, "$1/$2/$3");
  },
  activationCode(value) {
    const c = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
  },
};
