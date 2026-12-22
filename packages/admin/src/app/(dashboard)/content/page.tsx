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
import { useEffect, useState } from "react";

import ContentTypeCards from "../../../components/dashboard/content-type-cards.tsx";
import { contentErrorMessage } from "../../../lib/content.ts";
import { loadDashboardOverview, type ContentTypeSummary } from "../../../lib/dashboard.ts";

export default function ContentEntriesIndexPage() {
  const [types, setTypes] = useState<ContentTypeSummary[] | undefined>();
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    void loadDashboardOverview()
      .then((overview) => {
        if (active) {
          setTypes(overview.types);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            contentErrorMessage(caught, "Could not load content entries. Please try again."),
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Content entries</h1>
        <p className="text-sm text-muted-foreground">
          Choose a content type to view its entries or create a new entry.
        </p>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : types === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading content entries…
        </p>
      ) : types.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No content types yet</CardTitle>
            <CardDescription>Create a content type before adding content entries.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/content-types/new">New content type</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <ContentTypeCards types={types} />
      )}
    </div>
  );
}
