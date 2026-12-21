import { request } from "./client.ts";
import { ContentApiError } from "./errors.ts";

export type ContentFieldType = "string" | "boolean" | "date" | "date-interval" | "markdown";

export interface ContentField {
  name: string;
  type: ContentFieldType;
  required?: boolean;
}

export interface ContentType {
  slug: string;
  name: string;
  fields: ContentField[];
  createdAt: string;
  updatedAt: string;
}

/** Lists content type schemas. */
export async function listContentTypes(): Promise<ContentType[]> {
  const body = await request<{ contentTypes?: ContentType[] }>("/content-types");
  return body.contentTypes ?? [];
}

/** Reads one content type schema, returning `undefined` when it does not exist. */
export async function getContentType(slug: string): Promise<ContentType | undefined> {
  try {
    const body = await request<{ contentType: ContentType }>(
      `/content-types/${encodeURIComponent(slug)}`,
    );
    return body.contentType;
  } catch (error) {
    if (error instanceof ContentApiError && error.status === 404) {
      return undefined;
    }
    throw error;
  }
}

/** Creates or replaces a content type schema. */
export async function saveContentType(
  slug: string,
  input: { name: string; fields: ContentField[] },
): Promise<ContentType> {
  const body = await request<{ contentType: ContentType }>(
    `/content-types/${encodeURIComponent(slug)}`,
    { method: "PUT", body: JSON.stringify(input) },
  );
  return body.contentType;
}
