import { request } from "./client.ts";
import { ContentApiError } from "./errors.ts";

/** Start and end ISO calendar dates (`YYYY-MM-DD`) stored by a `date-interval` field. */
export interface DateIntervalValue {
  start: string;
  end: string;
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

/** Lists entries stored for a content type. */
export async function listContentEntries(slug: string): Promise<ContentEntry[]> {
  const body = await request<{ entries?: ContentEntry[] }>(`/content/${encodeURIComponent(slug)}`);
  return body.entries ?? [];
}

/** Reads one content entry, returning `undefined` when it does not exist. */
export async function getContentEntry(slug: string, id: string): Promise<ContentEntry | undefined> {
  try {
    const body = await request<{ entry: ContentEntry }>(
      `/content/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`,
    );
    return body.entry;
  } catch (error) {
    if (error instanceof ContentApiError && error.status === 404) {
      return undefined;
    }
    throw error;
  }
}

/** Creates an entry for a content type. */
export async function createContentEntry(
  slug: string,
  values: ContentEntryValues,
): Promise<ContentEntry> {
  const body = await request<{ entry: ContentEntry }>(`/content/${encodeURIComponent(slug)}`, {
    method: "POST",
    body: JSON.stringify({ values }),
  });
  return body.entry;
}

/** Replaces the values of an existing entry. */
export async function updateContentEntry(
  slug: string,
  id: string,
  values: ContentEntryValues,
): Promise<ContentEntry> {
  const body = await request<{ entry: ContentEntry }>(
    `/content/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`,
    { method: "PUT", body: JSON.stringify({ values }) },
  );
  return body.entry;
}
