import { expect, it } from "vitest";

import { validateContentType } from "./content-type.ts";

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
