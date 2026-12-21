/** A single field problem returned by content schema or entry validation. */
export interface ContentValidationError {
  field: string;
  message: string;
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
