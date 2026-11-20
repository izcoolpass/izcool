/** What a Brazilian address is made of. `number` and `neighborhood` are null on addresses saved before they were asked for. */
export interface AddressParts {
  /** Rua ou avenida. */
  street: string;
  number?: string | null | undefined;
  complement?: string | null | undefined;
  neighborhood?: string | null | undefined;
  city: string;
  state: string;
}

/**
 * One line, the way it is written on an envelope: "Rua das Flores, 30 - Sala 2 — Centro, Pires do Rio/GO".
 * Parts that are missing are left out, so an old address still reads well.
 */
export function formatAddress(a: AddressParts): string {
  const street = [a.street, a.number].filter(Boolean).join(", ");
  const withComplement = a.complement ? `${street} - ${a.complement}` : street;
  const place = `${a.city}/${a.state}`;
  return a.neighborhood ? `${withComplement} — ${a.neighborhood}, ${place}` : `${withComplement} — ${place}`;
}

/** Google Maps search for one formatted address (a plain link: no embed, no API key). */
export function mapsSearchUrl(formattedAddress: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formattedAddress)}`;
}
