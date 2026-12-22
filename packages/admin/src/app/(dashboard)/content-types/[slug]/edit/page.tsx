"use client";

import { Alert, AlertDescription, Button, Card, CardContent } from "@provisionless/design-system";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import ContentTypeEditor from "../../../../../components/content-type-editor.tsx";
import {
  contentErrorMessage,
  getContentType,
  listContentEntries,
  type ContentType,
} from "../../../../../lib/content.ts";

export default function EditContentTypePage() {
  const { slug } = useParams<{ slug: string }>();
  const [contentType, setContentType] = useState<ContentType | null | undefined>();
  const [entryCount, setEntryCount] = useState(0);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    void getContentType(slug)
      .then(async (found) => {
        if (!active) {
          return;
        }
        if (!found) {
          setContentType(null);
          return;
        }
        const entries = await listContentEntries(slug);
        if (active) {
          setEntryCount(entries.length);
          setContentType(found);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setContentType(null);
          setError(
            contentErrorMessage(caught, "Could not load the content type. Please try again."),
          );
        }
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (contentType === undefined) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading content type…
      </p>
    );
  }

  if (contentType === null) {
    return (
      <div className="max-w-md space-y-4">
        <Alert variant="destructive">
          <AlertDescription>{error ?? "Content type not found."}</AlertDescription>
        </Alert>
        <Button asChild variant="outline">
          <Link href="/content-types">Back to content types</Link>
        </Button>
      </div>
    );
  }

  const entriesHref = `/content/${encodeURIComponent(slug)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{contentType.name}</h1>
          <p className="text-sm text-muted-foreground">Content type: {contentType.slug}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={entriesHref}>View entries</Link>
          </Button>
          <Button asChild>
            <Link href={`${entriesHref}/new`}>New entry</Link>
          </Button>
        </div>
      </div>

      {entryCount > 0 ? (
        <Card className="max-w-3xl">
          <CardContent className="pt-6">
            <Alert>
              <AlertDescription>
                This content type has {entryCount} {entryCount === 1 ? "entry" : "entries"} and
                cannot be edited while entries exist. Delete its entries or the content type to
                change the schema.
              </AlertDescription>
            </Alert>
          </CardContent>
        </Card>
      ) : (
        <ContentTypeEditor initial={contentType} />
      )}
    </div>
  );
}
