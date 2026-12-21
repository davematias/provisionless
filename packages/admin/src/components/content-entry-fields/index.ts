import type { ComponentType } from "react";

import type { ContentFieldType } from "../../lib/content.ts";
import { BooleanField } from "./boolean-field.tsx";
import { DateField } from "./date-field.tsx";
import { DateIntervalField } from "./date-interval-field.tsx";
import type { EntryFieldProps } from "./field-props.ts";
import { MarkdownField } from "./markdown-field.tsx";
import { StringField } from "./string-field.tsx";

export type { EntryFieldProps } from "./field-props.ts";

/** Entry form control component for each content field type. */
export const ENTRY_FIELD_COMPONENTS: Record<ContentFieldType, ComponentType<EntryFieldProps>> = {
  string: StringField,
  boolean: BooleanField,
  date: DateField,
  "date-interval": DateIntervalField,
  markdown: MarkdownField,
};
