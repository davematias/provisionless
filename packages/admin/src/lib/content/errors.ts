/** One field-level validation error returned by the content API. */
export interface ContentFieldError {
  field: string;
  message: string;
}

/** Error thrown when a content API request fails, carrying status and field errors. */
export class ContentApiError extends Error {
  readonly status: number;
  readonly errors: ContentFieldError[];

  constructor(message: string, status: number, errors: ContentFieldError[] = []) {
    super(message);
    this.name = "ContentApiError";
    this.status = status;
    this.errors = errors;
  }
}

/** Turns a caught content API error into a user-facing message, falling back for unknown errors. */
export function contentErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ContentApiError) {
    if (error.status === 403) {
      return "Only administrators can manage content types.";
    }
    return error.message;
  }
  return fallback;
}
