/** Validates a `markdown` field value, which is stored as a string. */
export function validateMarkdownValue(value: unknown): string | undefined {
  return typeof value === "string" ? undefined : "Expected a Markdown string";
}
