/** Content field types a schema may declare. */
export const CONTENT_FIELD_TYPES = [
  "string",
  "boolean",
  "date",
  "date-interval",
  "markdown",
] as const;

export type ContentFieldType = (typeof CONTENT_FIELD_TYPES)[number];

/** Start and end ISO calendar dates (`YYYY-MM-DD`) stored by a `date-interval` field. */
export interface DateIntervalValue {
  start: string;
  end: string;
}

export interface ContentField {
  name: string;
  type: ContentFieldType;
  required?: boolean;
}

export interface ContentTypeInput {
  slug: string;
  name: string;
  fields: ContentField[];
}

export interface ContentType extends ContentTypeInput {
  createdAt: string;
  updatedAt: string;
}

export type ContentEntryValue = string | boolean | DateIntervalValue;

export type ContentEntryValues = Record<string, ContentEntryValue>;

export interface ContentEntry {
  type: string;
  id: string;
  values: ContentEntryValues;
  createdAt: string;
  updatedAt: string;
}

export interface ContentValidationError {
  field: string;
  message: string;
}

const SLUG_PATTERN = /^[a-z][a-z0-9-]*$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFieldType(value: unknown): value is ContentFieldType {
  return typeof value === "string" && (CONTENT_FIELD_TYPES as readonly string[]).includes(value);
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function isValidCalendarDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  const maxDay = month === 2 && isLeapYear(year) ? 29 : (MONTH_DAYS[month - 1] ?? 0);
  return day <= maxDay;
}

function validateDateIntervalValue(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return "Expected a date interval with start and end dates";
  }
  const keys = Object.keys(value);
  if (keys.some((key) => key !== "start" && key !== "end")) {
    return "Date interval may only contain start and end";
  }
  const { start, end } = value;
  if (typeof start !== "string" || !isValidCalendarDate(start)) {
    return "Date interval start must be a valid date in YYYY-MM-DD format";
  }
  if (typeof end !== "string" || !isValidCalendarDate(end)) {
    return "Date interval end must be a valid date in YYYY-MM-DD format";
  }
  if (end < start) {
    return "Date interval end must be on or after the start date";
  }
  return undefined;
}

/**
 * Raised when a content schema fails validation. `errors` lists every field problem in a
 * client-safe shape.
 */
export class ContentTypeValidationError extends Error {
  readonly errors: ContentValidationError[];

  constructor(errors: ContentValidationError[]) {
    super(`Invalid content type: ${errors.map((error) => error.message).join("; ")}`);
    this.name = "ContentTypeValidationError";
    this.errors = errors;
  }
}

/**
 * Raised when entry values fail validation against their schema. `errors` lists every field problem
 * in a client-safe shape.
 */
export class ContentEntryValidationError extends Error {
  readonly errors: ContentValidationError[];

  constructor(errors: ContentValidationError[]) {
    super(`Invalid content entry: ${errors.map((error) => error.message).join("; ")}`);
    this.name = "ContentEntryValidationError";
    this.errors = errors;
  }
}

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

/**
 * Checks entry values against a schema: missing required fields, wrong value types, and unknown
 * fields. An empty array means the values are valid.
 */
export function validateContentEntryValues(
  contentType: Pick<ContentType, "fields">,
  values: unknown,
): ContentValidationError[] {
  if (!isRecord(values)) {
    return [{ field: "values", message: "Values must be an object" }];
  }

  const errors: ContentValidationError[] = [];
  const fields = new Map(contentType.fields.map((field) => [field.name, field]));

  for (const field of contentType.fields) {
    if (!(field.name in values)) {
      if (field.required) {
        errors.push({ field: field.name, message: "Field is required" });
      }
      continue;
    }

    const value = values[field.name];
    switch (field.type) {
      case "string":
        if (typeof value !== "string") {
          errors.push({ field: field.name, message: "Expected a string" });
        }
        break;
      case "boolean":
        if (typeof value !== "boolean") {
          errors.push({ field: field.name, message: "Expected a boolean" });
        }
        break;
      case "date":
        if (typeof value !== "string" || !isValidCalendarDate(value)) {
          errors.push({
            field: field.name,
            message: "Expected a valid date in YYYY-MM-DD format",
          });
        }
        break;
      case "date-interval": {
        const message = validateDateIntervalValue(value);
        if (message) {
          errors.push({ field: field.name, message });
        }
        break;
      }
      case "markdown":
        if (typeof value !== "string") {
          errors.push({ field: field.name, message: "Expected a Markdown string" });
        }
        break;
    }
  }

  for (const name of Object.keys(values)) {
    if (!fields.has(name)) {
      errors.push({ field: name, message: "Unknown field" });
    }
  }

  return errors;
}
