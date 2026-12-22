"use client";

import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@provisionless/design-system";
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
          <Link href="/content-types">Back to content</Link>
        </Button>
      </div>
    );
  }

  if (entryCount > 0) {
    return (
      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle>{contentType.name}</CardTitle>
          <CardDescription>Content type schema: {contentType.slug}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Alert>
            <AlertDescription>
              This content type has {entryCount} {entryCount === 1 ? "entry" : "entries"} and cannot
              be edited while entries exist. Delete its entries or the content type to change the
              schema.
            </AlertDescription>
          </Alert>
          <Button asChild variant="outline">
            <Link href={`/content/${encodeURIComponent(slug)}`}>View entries</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return <ContentTypeEditor initial={contentType} />;
}
