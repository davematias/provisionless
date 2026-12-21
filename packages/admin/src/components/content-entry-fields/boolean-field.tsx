"use client";

import { Label } from "@provisionless/design-system";

import type { EntryFieldProps } from "./field-props.ts";

/** Checkbox control for a `boolean` field. */
export function BooleanField({
  field,
  id,
  value,
  onChange,
  invalid,
  describedBy,
}: EntryFieldProps) {
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="checkbox"
        className="size-4 rounded border-input"
        checked={value === true}
        onChange={(event) => onChange(event.target.checked)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <Label htmlFor={id}>
        {field.name}
        {field.required ? " (required)" : ""}
      </Label>
    </div>
  );
}
