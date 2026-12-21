import type { ContentValidationError } from "./errors.ts";
import { CONTENT_FIELD_TYPES, isFieldType, type ContentFieldType } from "./fields/index.ts";
import { isRecord } from "./guards.ts";

/** One field declared on a content type schema. */
export interface ContentField {
  name: string;
  type: ContentFieldType;
  required?: boolean;
}

/** Input used to create or replace a content type schema. */
export interface ContentTypeInput {
  slug: string;
  name: string;
  fields: ContentField[];
}

/** Stored content type schema with timestamps. */
export interface ContentType extends ContentTypeInput {
  createdAt: string;
  updatedAt: string;
}

const SLUG_PATTERN = /^[a-z][a-z0-9-]*$/;

/**
 * Checks a candidate schema and returns one problem per invalid field. An empty array means the
 * schema is valid.
 */
export function validateContentType(input: unknown): ContentValidationError[] {
  if (!isRecord(input)) {
    return [{ field: "", message: "Content type must be an object" }];
  }

  const errors: ContentValidationError[] = [];
  if (typeof input.slug !== "string" || !SLUG_PATTERN.test(input.slug)) {
    errors.push({
      field: "slug",
      message:
        "Slug must start with a lowercase letter and contain only lowercase letters, numbers, and hyphens",
    });
  }
  if (typeof input.name !== "string" || input.name.trim() === "") {
    errors.push({ field: "name", message: "Name is required" });
  }

  if (!Array.isArray(input.fields) || input.fields.length === 0) {
    errors.push({ field: "fields", message: "At least one field is required" });
    return errors;
  }

  const names = new Set<string>();
  input.fields.forEach((field, index) => {
    const path = `fields[${index}]`;
    if (!isRecord(field)) {
      errors.push({ field: path, message: "Field must be an object" });
      return;
    }

    if (typeof field.name !== "string" || field.name.trim() === "") {
      errors.push({ field: `${path}.name`, message: "Field name is required" });
    } else if (names.has(field.name)) {
      errors.push({ field: `${path}.name`, message: "Field names must be unique" });
    } else {
      names.add(field.name);
    }

    if (!isFieldType(field.type)) {
      errors.push({
        field: `${path}.type`,
        message: `Field type must be one of ${CONTENT_FIELD_TYPES.map((type) => `"${type}"`).join(", ")}`,
      });
    }

    if (field.required !== undefined && typeof field.required !== "boolean") {
      errors.push({ field: `${path}.required`, message: "required must be a boolean" });
    }
  });

  return errors;
}
