import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@provisionless/design-system";
import Link from "next/link";

import type { ContentTypeSummary } from "../../lib/dashboard.ts";

export default function ContentTypeCards({ types }: { types: ContentTypeSummary[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {types.map(({ contentType, entryCount }) => (
        <Card key={contentType.slug}>
          <CardHeader>
            <CardTitle>{contentType.name}</CardTitle>
            <CardDescription>
              {contentType.slug} · {entryCount} {entryCount === 1 ? "entry" : "entries"}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link
                href={`/content/${encodeURIComponent(contentType.slug)}`}
                aria-label={`View entries for ${contentType.name}`}
              >
                View entries
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link
                href={`/content/${encodeURIComponent(contentType.slug)}/new`}
                aria-label={`New entry for ${contentType.name}`}
              >
                New entry
              </Link>
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
