import type { EntryFieldModel } from "./types.ts";

/** Form model for `boolean` fields. */
export const booleanFieldModel: EntryFieldModel = {
  emptyValue: () => false,
  readValue: (value) => (typeof value === "boolean" ? value : false),
  toRequestValue: (value) => (typeof value === "boolean" ? value : false),
};
