/** Validates a `boolean` field value. */
export function validateBooleanValue(value: unknown): string | undefined {
  return typeof value === "boolean" ? undefined : "Expected a boolean";
}
