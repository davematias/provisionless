"use client";

import { DateRangePicker } from "@provisionless/design-system";

import { isDateIntervalValue } from "../../lib/content.ts";
import type { EntryFieldProps } from "./field-props.ts";

/** Start/end date control for a `date-interval` field. */
export function DateIntervalField({ field, id, value, onChange, invalid }: EntryFieldProps) {
  const range = isDateIntervalValue(value) ? value : { start: "", end: "" };
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm leading-none font-medium">
        {field.name}
        {field.required ? " *" : ""}
      </legend>
      <DateRangePicker
        id={id}
        value={range}
        onChange={(next) => onChange(next)}
        required={field.required}
        invalid={invalid}
        groupLabel={field.name}
      />
    </fieldset>
  );
}
