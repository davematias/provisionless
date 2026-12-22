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

// Kept free-form instead of a union: OpenAPI Generator's typescript-fetch target models
// `anyOf` as only its last branch, which would drop string and boolean values from the client.
export const ContentEntryValueSchema = z
  .unknown()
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
