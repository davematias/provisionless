import { booleanFieldModel } from "./boolean.ts";
import { dateIntervalFieldModel } from "./date-interval.ts";
import { dateFieldModel } from "./date.ts";
import { markdownFieldModel } from "./markdown.ts";
import { stringFieldModel } from "./string.ts";
import type { EntryFieldModel } from "./types.ts";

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

/** One field declared on a content type schema. */
export interface ContentField {
  name: string;
  type: ContentFieldType;
  required?: boolean;
}

const FIELD_MODELS: Record<ContentFieldType, EntryFieldModel> = {
  string: stringFieldModel,
  boolean: booleanFieldModel,
  date: dateFieldModel,
  "date-interval": dateIntervalFieldModel,
  markdown: markdownFieldModel,
};

/** Returns the form model for a content field type. */
export function getFieldModel(type: ContentFieldType): EntryFieldModel {
  return FIELD_MODELS[type];
}

export type { EntryFieldModel } from "./types.ts";
export type { ContentEntryValue, ContentEntryValues } from "./types.ts";
export type { DateIntervalValue } from "./date-interval.ts";
export { isDateIntervalValue } from "./date-interval.ts";
