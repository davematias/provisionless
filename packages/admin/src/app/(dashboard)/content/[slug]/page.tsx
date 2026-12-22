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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@provisionless/design-system";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import DeleteContentEntryDialog from "../../../../components/delete-content-entry-dialog.tsx";
import {
  contentErrorMessage,
  entrySummary,
  getContentType,
  listContentEntries,
  type ContentEntry,
  type ContentType,
} from "../../../../lib/content.ts";

export default function ContentEntriesPage() {
  const { slug } = useParams<{ slug: string }>();
  const [contentType, setContentType] = useState<ContentType | null | undefined>();
  const [entries, setEntries] = useState<ContentEntry[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();
  const [deleting, setDeleting] = useState<ContentEntry | undefined>();

  useEffect(() => {
    let active = true;
    void Promise.all([getContentType(slug), listContentEntries(slug)])
      .then(([found, loadedEntries]) => {
        if (active) {
          setContentType(found ?? null);
          setEntries(loadedEntries);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setContentType(null);
          setError(contentErrorMessage(caught, "Could not load entries. Please try again."));
        }
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (contentType === undefined) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading entries…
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">{contentType.name} entries</h1>
          <p className="text-sm text-muted-foreground">
            Entries stored for the {contentType.slug} content type.
          </p>
        </div>
        <Button asChild>
          <Link href={`/content/${encodeURIComponent(slug)}/new`}>New entry</Link>
        </Button>
      </div>

      {notice ? (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Entries</CardTitle>
          <CardDescription>
            {entries.length === 0 ? "No entries yet." : `${entries.length} entries`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {entries.length === 0 ? null : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entry</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map((entry) => {
                  const summary = entrySummary(entry, contentType);
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="font-medium">{summary}</TableCell>
                      <TableCell className="text-muted-foreground">
                        <time dateTime={entry.updatedAt}>{entry.updatedAt.slice(0, 10)}</time>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link
                              href={`/content/${encodeURIComponent(slug)}/${encodeURIComponent(entry.id)}`}
                            >
                              Edit
                            </Link>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            aria-label={`Delete entry ${summary}`}
                            onClick={() => {
                              setNotice(undefined);
                              setDeleting(entry);
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {deleting ? (
        <DeleteContentEntryDialog
          key={deleting.id}
          slug={slug}
          entry={deleting}
          label={entrySummary(deleting, contentType)}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => {
            const summary = entrySummary(deleting, contentType);
            setEntries((current) => current.filter((entry) => entry.id !== deleting.id));
            setDeleting(undefined);
            setNotice(`Deleted entry "${summary}".`);
          }}
        />
      ) : null}
    </div>
  );
}
