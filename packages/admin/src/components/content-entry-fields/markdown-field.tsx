"use client";

import { Label, MarkdownEditor } from "@provisionless/design-system";

import type { EntryFieldProps } from "./field-props.ts";

/** Markdown editing control for a `markdown` field. */
export function MarkdownField({
  field,
  id,
  value,
  onChange,
  invalid,
  describedBy,
}: EntryFieldProps) {
  return (
    <>
      <Label htmlFor={id}>
        {field.name}
        {field.required ? " *" : ""}
      </Label>
      <MarkdownEditor
        id={id}
        value={typeof value === "string" ? value : ""}
        onChange={(next) => onChange(next)}
        required={field.required}
        invalid={invalid}
        aria-describedby={describedBy}
      />
    </>
  );
}
