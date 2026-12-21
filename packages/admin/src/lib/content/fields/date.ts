import type { EntryFieldModel } from "./types.ts";

/** Form model for `date` fields; blank optional dates are omitted from requests. */
export const dateFieldModel: EntryFieldModel = {
  emptyValue: () => "",
  readValue: (value) => (typeof value === "string" ? value : ""),
  toRequestValue: (value, required) => {
    if (typeof value !== "string") {
      return required ? "" : undefined;
    }
    if (!required && value === "") {
      return undefined;
    }
    return value;
  },
};
