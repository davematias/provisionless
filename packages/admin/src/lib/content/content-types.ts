import { request } from "./client.ts";
import { ContentApiError } from "./errors.ts";
import type { ContentField } from "./fields/index.ts";

export type { ContentField, ContentFieldType } from "./fields/index.ts";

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

/** Deletes a content type and every entry stored in it. */
export async function deleteContentType(slug: string): Promise<void> {
  await request(`/content-types/${encodeURIComponent(slug)}`, { method: "DELETE" });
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
