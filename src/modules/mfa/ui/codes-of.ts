/** The recovery codes inside an action's success data (`{ recoveryCodes: string[] }`), or none. */
export function codesOf(data: unknown): readonly string[] {
  if (typeof data !== "object" || data === null || !("recoveryCodes" in data)) return [];
  const codes = (data as { recoveryCodes: unknown }).recoveryCodes;
  return Array.isArray(codes) ? codes.filter((c): c is string => typeof c === "string") : [];
}
