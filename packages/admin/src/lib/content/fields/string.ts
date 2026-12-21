import type { EntryFieldModel } from "./types.ts";

/** Form model for `string` fields. */
export const stringFieldModel: EntryFieldModel = {
  emptyValue: () => "",
  readValue: (value) => (typeof value === "string" ? value : ""),
  toRequestValue: (value) => (typeof value === "string" ? value : ""),
};
