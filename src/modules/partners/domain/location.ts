import { z } from "zod";
import { onlyDigits } from "@/shared/domain/cpf";
import { UF } from "@/shared/domain/geo";
import { formatAddress } from "@/shared/domain/address";
import { singleLineText } from "@/shared/domain/text";

/** US6.4 — a store address with its opening hours. Exactly one is primary at any time (DB trigger). */

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Day = (typeof DAYS)[number];
export const DAY_LABEL: Record<Day, string> = {
  mon: "Segunda", tue: "Terça", wed: "Quarta", thu: "Quinta", fri: "Sexta", sat: "Sábado", sun: "Domingo",
};

/** One interval per day, `HH:MM`; a day without an entry is closed. Stored as `{"mon":[["09:00","18:00"]]}`. */
export type OpeningHours = Partial<Record<Day, [string, string][]>>;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Reads `hours_<day>_open` / `hours_<day>_close` pairs from a submitted form. */
export function hoursFromForm(raw: Record<string, string>): { hours: OpeningHours; errors: Record<string, string[]> } {
  const hours: OpeningHours = {};
  const errors: Record<string, string[]> = {};
  for (const day of DAYS) {
    const open = (raw[`hours_${day}_open`] ?? "").trim();
    const close = (raw[`hours_${day}_close`] ?? "").trim();
    if (open === "" && close === "") continue;
    if (!TIME.test(open) || !TIME.test(close)) {
      errors[`hours_${day}_open`] = ["Informe a abertura e o fechamento, como 09:00 e 18:00."];
    } else if (open >= close) {
      errors[`hours_${day}_close`] = ["O fechamento precisa ser depois da abertura."];
    } else {
      hours[day] = [[open, close]];
    }
  }
  return { hours, errors };
}

// A missing key reads in Portuguese too (zod would say "expected string, received undefined").
const line = (min: number, max: number, message: string) => z.string({ error: message }).transform(singleLineText).pipe(z.string().min(min, message).max(max, message));

export const locationInput = z.object({
  label: line(2, 60, "Use de 2 a 60 caracteres."),
  address: line(3, 200, "Informe a rua ou avenida."),
  streetNumber: line(1, 10, "Informe o número, ou S/N.").transform((v) => (/^s\/?n$/i.test(v) ? "S/N" : v)),
  complement: z.string({ error: "Use até 60 caracteres." }).transform(singleLineText).pipe(z.string().max(60, "Use até 60 caracteres.")).transform((v) => (v === "" ? null : v)),
  neighborhood: line(2, 80, "Informe o bairro."),
  city: line(2, 80, "Informe a cidade."),
  state: z.enum(UF, { error: "Escolha a UF." }),
  postalCode: z
    .string({ error: "O CEP tem 8 números." })
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const digits = onlyDigits(v);
      if (digits.length !== 8) ctx.addIssue({ code: "custom", message: "O CEP tem 8 números." });
      return digits.length === 8 ? digits : z.NEVER;
    }),
  isPrimary: z.boolean({ error: "Informe se é o endereço principal." }),
});
export type LocationInput = z.output<typeof locationInput> & { hours: OpeningHours };

/** The form fields the server action reads: the schema's own keys plus the hidden id, so a new field cannot be forgotten there. */
export const LOCATION_FORM_FIELDS: readonly string[] = ["locationId", ...Object.keys(locationInput.shape)];

/** One line for lists: "Av. Paulista, 100 - Sala 2 — Bela Vista, São Paulo/SP". Old addresses without número or bairro still read well. */
export function addressLine(l: { address: string; streetNumber?: string | null; complement?: string | null; neighborhood?: string | null; city: string; state: string }): string {
  return formatAddress({ street: l.address, number: l.streetNumber, complement: l.complement, neighborhood: l.neighborhood, city: l.city, state: l.state });
}
