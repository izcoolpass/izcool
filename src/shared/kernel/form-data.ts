/** A text field of a submitted form ("" when absent or a file). Validation happens in the use case. */
export function formText(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
}

/** Checkbox fields submit "on" (or their `value`) only when checked. */
export function formChecked(data: FormData, name: string): boolean {
  return data.get(name) !== null;
}

/** Only the named fields the form actually carried: an absent key means "not on the form", unlike a blank one. */
export function formTexts(data: FormData, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.filter((name) => data.has(name)).map((name) => [name, formText(data, name)]));
}
