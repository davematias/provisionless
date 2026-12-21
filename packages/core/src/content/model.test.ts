import { expect, it } from "vitest";

import { validateContentEntryValues, validateContentType, type ContentType } from "./model.ts";

it("accepts a valid content type", () => {
  const errors = validateContentType({
    slug: "blog-post",
    name: "Blog post",
    fields: [
      { name: "title", type: "string", required: true },
      { name: "published", type: "boolean" },
    ],
  });

  expect(errors).toEqual([]);
});

it("rejects an invalid slug and empty name", () => {
  const errors = validateContentType({
    slug: "Blog Post",
    name: "  ",
    fields: [{ name: "title", type: "string" }],
  });

  expect(errors.map((error) => error.field)).toEqual(["slug", "name"]);
});

it("requires at least one field", () => {
  const errors = validateContentType({ slug: "post", name: "Post", fields: [] });

  expect(errors).toEqual([{ field: "fields", message: "At least one field is required" }]);
});

it("rejects empty and duplicate field names", () => {
  const errors = validateContentType({
    slug: "post",
    name: "Post",
    fields: [
      { name: "", type: "string" },
      { name: "title", type: "string" },
      { name: "title", type: "boolean" },
    ],
  });

  expect(errors.map((error) => error.field)).toEqual(["fields[0].name", "fields[2].name"]);
});

it("rejects unsupported field types and non-boolean required values", () => {
  const errors = validateContentType({
    slug: "post",
    name: "Post",
    fields: [
      { name: "title", type: "number" as never },
      { name: "published", type: "boolean", required: "yes" as never },
    ],
  });

  expect(errors.map((error) => error.field)).toEqual(["fields[0].type", "fields[1].required"]);
});

const contentType: ContentType = {
  slug: "post",
  name: "Post",
  fields: [
    { name: "title", type: "string", required: true },
    { name: "published", type: "boolean", required: true },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

it("accepts entry values that match the schema", () => {
  expect(validateContentEntryValues(contentType, { title: "", published: false })).toEqual([]);
});

it("rejects missing required fields", () => {
  const errors = validateContentEntryValues(contentType, { title: "Hello" });

  expect(errors).toEqual([{ field: "published", message: "Field is required" }]);
});

it("rejects wrong value types", () => {
  const errors = validateContentEntryValues(contentType, { title: 42, published: "yes" });

  expect(errors).toEqual([
    { field: "title", message: "Expected a string" },
    { field: "published", message: "Expected a boolean" },
  ]);
});

it("rejects unknown fields and non-object values", () => {
  expect(
    validateContentEntryValues(contentType, { title: "Hi", published: true, extra: 1 }),
  ).toEqual([{ field: "extra", message: "Unknown field" }]);
  expect(validateContentEntryValues(contentType, null)).toEqual([
    { field: "values", message: "Values must be an object" },
  ]);
});

it("accepts date, date-interval, and markdown field types", () => {
  const errors = validateContentType({
    slug: "event",
    name: "Event",
    fields: [
      { name: "startsOn", type: "date", required: true },
      { name: "window", type: "date-interval" },
      { name: "notes", type: "markdown" },
    ],
  });

  expect(errors).toEqual([]);
});

it("lists every supported field type when rejecting an unsupported one", () => {
  const errors = validateContentType({
    slug: "post",
    name: "Post",
    fields: [{ name: "title", type: "number" as never }],
  });

  expect(errors).toEqual([
    {
      field: "fields[0].type",
      message: 'Field type must be one of "string", "boolean", "date", "date-interval", "markdown"',
    },
  ]);
});

const extendedContentType: ContentType = {
  slug: "event",
  name: "Event",
  fields: [
    { name: "startsOn", type: "date", required: true },
    { name: "window", type: "date-interval" },
    { name: "notes", type: "markdown" },
  ],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

it("accepts valid date, date-interval, and markdown values", () => {
  const validValues = {
    startsOn: "2028-02-29",
    window: { start: "2026-12-10", end: "2026-12-10" },
    notes: "# Notes\n\n**Bold** [link](https://example.com)",
  };

  expect(validateContentEntryValues(extendedContentType, validValues)).toEqual([]);
  expect(
    validateContentEntryValues(extendedContentType, {
      startsOn: "2026-12-21",
      window: { start: "2026-12-10", end: "2026-12-20" },
    }),
  ).toEqual([]);
  expect(
    validateContentEntryValues(extendedContentType, {
      window: { start: "2026-12-10", end: "2026-12-20" },
    }),
  ).toEqual([{ field: "startsOn", message: "Field is required" }]);
});

it("rejects invalid date values", () => {
  const invalidDates: unknown[] = [
    "2026-02-29",
    "2026-02-30",
    "2026-13-01",
    "2026-00-10",
    "2026-12-1",
    "2026/12/21",
    "",
    20261221,
    null,
  ];

  for (const startsOn of invalidDates) {
    expect(
      validateContentEntryValues(extendedContentType, {
        startsOn,
        window: { start: "2026-12-10", end: "2026-12-20" },
      }),
    ).toEqual([{ field: "startsOn", message: "Expected a valid date in YYYY-MM-DD format" }]);
  }
});

it("rejects invalid date-interval values", () => {
  const cases: Array<[unknown, string]> = [
    [null, "Expected a date interval with start and end dates"],
    [[], "Expected a date interval with start and end dates"],
    ["2026-12-10", "Expected a date interval with start and end dates"],
    [{ start: "2026-12-10" }, "Date interval end must be a valid date in YYYY-MM-DD format"],
    [{ end: "2026-12-20" }, "Date interval start must be a valid date in YYYY-MM-DD format"],
    [
      { start: "2026-02-30", end: "2026-12-20" },
      "Date interval start must be a valid date in YYYY-MM-DD format",
    ],
    [
      { start: "2026-12-10", end: "2026-13-01" },
      "Date interval end must be a valid date in YYYY-MM-DD format",
    ],
    [
      { start: "2026-12-20", end: "2026-12-10" },
      "Date interval end must be on or after the start date",
    ],
    [
      { start: "2026-12-10", end: "2026-12-20", extra: true },
      "Date interval may only contain start and end",
    ],
  ];

  for (const [windowValue, message] of cases) {
    expect(
      validateContentEntryValues(extendedContentType, {
        startsOn: "2026-12-21",
        window: windowValue,
      }),
    ).toEqual([{ field: "window", message }]);
  }
});

it("rejects wrong value types for the new field types", () => {
  expect(
    validateContentEntryValues(extendedContentType, {
      startsOn: 20261221,
      window: "2026-12-10/2026-12-20",
      notes: { text: "not a string" },
    }),
  ).toEqual([
    { field: "startsOn", message: "Expected a valid date in YYYY-MM-DD format" },
    { field: "window", message: "Expected a date interval with start and end dates" },
    { field: "notes", message: "Expected a Markdown string" },
  ]);
});
