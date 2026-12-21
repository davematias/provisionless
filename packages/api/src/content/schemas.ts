import { CONTENT_FIELD_TYPES } from "@provisionless/core";
import { z } from "zod";

export const ContentFieldSchema = z.object({
  name: z.string(),
  type: z.enum(CONTENT_FIELD_TYPES),
  required: z.boolean().optional(),
});

export const ContentTypeSchema = z.object({
  slug: z.string(),
  name: z.string(),
  fields: z.array(ContentFieldSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const ContentDateIntervalValueSchema = z
  .object({
    start: z.string().describe("Start date in YYYY-MM-DD format"),
    end: z.string().describe("End date in YYYY-MM-DD format, on or after start"),
  })
  .describe("Value for a date-interval field");

export const ContentEntryValueSchema = z
  .union([z.string(), z.boolean(), ContentDateIntervalValueSchema])
  .describe(
    "A string (string or markdown), boolean, YYYY-MM-DD date string, or { start, end } date interval",
  );

export const ContentEntryValuesSchema = z
  .object({})
  .catchall(ContentEntryValueSchema)
  .describe(
    "Field values keyed by field name: strings for string/markdown/date, booleans, or { start, end } date intervals",
  );

export const ContentEntrySchema = z.object({
  type: z.string(),
  id: z.string(),
  values: ContentEntryValuesSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const ContentTypeResponseSchema = z.object({ contentType: ContentTypeSchema });
export const ContentTypesResponseSchema = z.object({ contentTypes: z.array(ContentTypeSchema) });
export const ContentEntryResponseSchema = z.object({ entry: ContentEntrySchema });
export const ContentEntriesResponseSchema = z.object({ entries: z.array(ContentEntrySchema) });

export const ContentTypeRequestSchema = z.object({
  name: z.string(),
  fields: z.array(ContentFieldSchema),
});

export const ContentEntryRequestSchema = z.object({
  values: ContentEntryValuesSchema,
});
