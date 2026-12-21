/** Validates a `string` field value. */
export function validateStringValue(value: unknown): string | undefined {
  return typeof value === "string" ? undefined : "Expected a string";
}
