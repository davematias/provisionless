import type { ContentType } from "./content-type.ts";
import type { ContentValidationError } from "./errors.ts";
import type { DateIntervalValue } from "./fields/date-interval.ts";
import { validateFieldValue } from "./fields/index.ts";
import { isRecord } from "./guards.ts";

/** Value stored for one content entry field. */
export type ContentEntryValue = string | boolean | DateIntervalValue;

/** Field values keyed by field name. */
export type ContentEntryValues = Record<string, ContentEntryValue>;

/** Stored content entry with timestamps. */
export interface ContentEntry {
  type: string;
  id: string;
  values: ContentEntryValues;
  createdAt: string;
  updatedAt: string;
}

/**
 * Checks entry values against a schema: missing required fields, wrong value types, and unknown
 * fields. An empty array means the values are valid.
 */
export function validateContentEntryValues(
  contentType: Pick<ContentType, "fields">,
  values: unknown,
): ContentValidationError[] {
  if (!isRecord(values)) {
    return [{ field: "values", message: "Values must be an object" }];
  }

  const errors: ContentValidationError[] = [];
  const fields = new Map(contentType.fields.map((field) => [field.name, field]));

  for (const field of contentType.fields) {
    if (!(field.name in values)) {
      if (field.required) {
        errors.push({ field: field.name, message: "Field is required" });
      }
      continue;
    }

    const message = validateFieldValue(field.type, values[field.name]);
    if (message) {
      errors.push({ field: field.name, message });
    }
  }

  for (const name of Object.keys(values)) {
    if (!fields.has(name)) {
      errors.push({ field: name, message: "Unknown field" });
    }
  }

  return errors;
}
