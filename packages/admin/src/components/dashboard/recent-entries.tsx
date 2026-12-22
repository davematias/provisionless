import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@provisionless/design-system";
import Link from "next/link";

import { entrySummary } from "../../lib/content.ts";
import type { DashboardEntry } from "../../lib/dashboard.ts";

export default function RecentEntries({ entries }: { entries: DashboardEntry[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent entries</CardTitle>
        <CardDescription>The latest content updates across all types.</CardDescription>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No entries yet. Create your first entry from a content type above.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {entries.map(({ contentType, entry }) => (
              <li
                key={`${contentType.slug}:${entry.id}`}
                className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 space-y-0.5">
                  <Link
                    href={`/content/${encodeURIComponent(contentType.slug)}/${encodeURIComponent(entry.id)}`}
                    className="block truncate font-medium hover:underline"
                  >
                    {entrySummary(entry, contentType)}
                  </Link>
                  <p className="text-sm text-muted-foreground">{contentType.name}</p>
                </div>
                <time dateTime={entry.updatedAt} className="shrink-0 text-sm text-muted-foreground">
                  Updated {entry.updatedAt.slice(0, 10)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
