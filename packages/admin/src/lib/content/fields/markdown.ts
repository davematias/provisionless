import type { EntryFieldModel } from "./types.ts";

/** Form model for `markdown` fields. */
export const markdownFieldModel: EntryFieldModel = {
  emptyValue: () => "",
  readValue: (value) => (typeof value === "string" ? value : ""),
  toRequestValue: (value) => (typeof value === "string" ? value : ""),
};
