import { ContentApiError, type ContentFieldError } from "./errors.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? "";
}

/** Sends a credentialed JSON request to the content API and maps errors to `ContentApiError`. */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase()}${path}`, {
    credentials: "include",
    ...init,
    headers: {
      "content-type": "application/json",
      ...init?.headers,
    },
  });
  const body: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const message =
      isRecord(body) && typeof body.error === "string" ? body.error : "Request failed";
    const errors =
      isRecord(body) && Array.isArray(body.errors)
        ? body.errors.filter(
            (error): error is ContentFieldError =>
              isRecord(error) &&
              typeof error.field === "string" &&
              typeof error.message === "string",
          )
        : [];
    throw new ContentApiError(message, response.status, errors);
  }

  return body as T;
}
