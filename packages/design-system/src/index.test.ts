import { expect, it } from "vitest";

import { DatePicker, DateRangePicker, MarkdownEditor } from "./index.ts";

it("exports the date picker, date-range picker, and Markdown editor from the package entry", () => {
  expect(typeof DatePicker).toBe("function");
  expect(typeof DateRangePicker).toBe("function");
  expect(typeof MarkdownEditor).toBe("function");
});
