import { validateBooleanValue } from "./boolean.ts";
import { validateDateValue } from "./date.ts";
import { validateDateIntervalValue } from "./date-interval.ts";
import { validateMarkdownValue } from "./markdown.ts";
import { validateStringValue } from "./string.ts";

/** Content field types a schema may declare. */
export const CONTENT_FIELD_TYPES = [
  "string",
  "boolean",
  "date",
  "date-interval",
  "markdown",
] as const;

/** Name of a supported content field type. */
export type ContentFieldType = (typeof CONTENT_FIELD_TYPES)[number];

type FieldValidator = (value: unknown) => string | undefined;

const FIELD_VALIDATORS: Record<ContentFieldType, FieldValidator> = {
  string: validateStringValue,
  boolean: validateBooleanValue,
  date: validateDateValue,
  "date-interval": validateDateIntervalValue,
  markdown: validateMarkdownValue,
};

/** Reports whether a value names a supported content field type. */
export function isFieldType(value: unknown): value is ContentFieldType {
  return typeof value === "string" && (CONTENT_FIELD_TYPES as readonly string[]).includes(value);
}

/**
 * Validates one entry value for a field type, returning a field error message or `undefined` when
 * the value is valid.
 */
export function validateFieldValue(type: ContentFieldType, value: unknown): string | undefined {
  return FIELD_VALIDATORS[type](value);
}
