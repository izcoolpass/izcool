/** `YYYY-MM-DD` of the effective date (America/Sao_Paulo); `.2`, `.3`… when that name is taken. */
export function versionName(effectiveOn: string, taken: readonly string[]): string {
  const used = new Set(taken);
  if (!used.has(effectiveOn)) return effectiveOn;
  for (let n = 2; ; n += 1) {
    const candidate = `${effectiveOn}.${n}`;
    if (!used.has(candidate)) return candidate;
  }
}
