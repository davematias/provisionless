"use client";

import { DatePicker, Label } from "@provisionless/design-system";

import type { EntryFieldProps } from "./field-props.ts";

/** Calendar date control for a `date` field. */
export function DateField({ field, id, value, onChange, invalid, describedBy }: EntryFieldProps) {
  return (
    <>
      <Label htmlFor={id}>
        {field.name}
        {field.required ? " *" : ""}
      </Label>
      <DatePicker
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
