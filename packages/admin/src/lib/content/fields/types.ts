import type { DateIntervalValue } from "./date-interval.ts";

/** Value stored for one content entry field. */
export type ContentEntryValue = string | boolean | DateIntervalValue;

/** Field values keyed by field name. */
export type ContentEntryValues = Record<string, ContentEntryValue>;

/** Per-field behavior needed by admin forms: defaults, stored-value parsing, and request shaping. */
export interface EntryFieldModel {
  /** Empty form value for a new entry. */
  emptyValue(): ContentEntryValue;
  /** Converts a stored API value into a form value, using the empty value when absent or mistyped. */
  readValue(value: unknown): ContentEntryValue;
  /** Returns the API value to send, or `undefined` when an optional blank field should be omitted. */
  toRequestValue(
    value: ContentEntryValue | undefined,
    required: boolean,
  ): ContentEntryValue | undefined;
}
