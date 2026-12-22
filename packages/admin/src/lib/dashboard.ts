import {
  listContentEntries,
  listContentTypes,
  type ContentEntry,
  type ContentType,
} from "./content.ts";

/** A content type with the number of entries stored for it. */
export interface ContentTypeSummary {
  contentType: ContentType;
  entryCount: number;
}

/** An entry paired with the content type it belongs to. */
export interface DashboardEntry {
  contentType: ContentType;
  entry: ContentEntry;
}

/** Data shown on the admin dashboard. */
export interface DashboardOverview {
  types: ContentTypeSummary[];
  recentEntries: DashboardEntry[];
}

export const RECENT_ENTRIES_LIMIT = 5;

/** Picks a readable label for an entry, falling back to its id when no text value exists. */
export function entryLabel(entry: ContentEntry): string {
  for (const value of Object.values(entry.values)) {
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
  }
  return entry.id;
}

/** Loads content types, their entry counts, and the most recently updated entries. */
export async function loadDashboardOverview(): Promise<DashboardOverview> {
  const contentTypes = await listContentTypes();
  const loaded = await Promise.all(
    contentTypes.map(async (contentType) => ({
      contentType,
      entries: await listContentEntries(contentType.slug),
    })),
  );
  const types = loaded.map(({ contentType, entries }) => ({
    contentType,
    entryCount: entries.length,
  }));
  const recentEntries = loaded
    .flatMap(({ contentType, entries }) => entries.map((entry) => ({ contentType, entry })))
    .sort((left, right) => right.entry.updatedAt.localeCompare(left.entry.updatedAt))
    .slice(0, RECENT_ENTRIES_LIMIT);
  return { types, recentEntries };
}
