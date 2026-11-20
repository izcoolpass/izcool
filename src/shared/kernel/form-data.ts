/** A text field of a submitted form ("" when absent or a file). Validation happens in the use case. */
export function formText(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
}

/** Checkbox fields submit "on" (or their `value`) only when checked. */
export function formChecked(data: FormData, name: string): boolean {
  return data.get(name) !== null;
}
