"use client";

import { Input, Label } from "@provisionless/design-system";

import type { EntryFieldProps } from "./field-props.ts";

/** Single-line text control for a `string` field. */
export function StringField({ field, id, value, onChange, invalid, describedBy }: EntryFieldProps) {
  return (
    <>
      <Label htmlFor={id}>
        {field.name}
        {field.required ? " *" : ""}
      </Label>
      <Input
        id={id}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
        required={field.required}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
    </>
  );
}
