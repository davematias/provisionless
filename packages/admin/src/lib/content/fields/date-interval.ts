import type { EntryFieldModel } from "./types.ts";

/** Start and end ISO calendar dates (`YYYY-MM-DD`) stored by a `date-interval` field. */
export interface DateIntervalValue {
  start: string;
  end: string;
}

/** Reports whether a value has the `{ start, end }` date-interval shape. */
export function isDateIntervalValue(value: unknown): value is DateIntervalValue {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { start?: unknown }).start === "string" &&
    typeof (value as { end?: unknown }).end === "string"
  );
}

/** Form model for `date-interval` fields; blank optional ranges are omitted from requests. */
export const dateIntervalFieldModel: EntryFieldModel = {
  emptyValue: () => ({ start: "", end: "" }),
  readValue: (value) =>
    isDateIntervalValue(value) ? { start: value.start, end: value.end } : { start: "", end: "" },
  toRequestValue: (value, required) => {
    if (!isDateIntervalValue(value)) {
      return required ? { start: "", end: "" } : undefined;
    }
    if (!required && value.start === "" && value.end === "") {
      return undefined;
    }
    return { start: value.start, end: value.end };
  },
};
