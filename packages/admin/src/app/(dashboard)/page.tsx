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

import ContentTypeCards from "../../components/dashboard/content-type-cards.tsx";
import QuickActions from "../../components/dashboard/quick-actions.tsx";
import RecentEntries from "../../components/dashboard/recent-entries.tsx";
import { contentErrorMessage } from "../../lib/content.ts";
import { loadDashboardOverview, type DashboardOverview } from "../../lib/dashboard.ts";

export default function HomePage() {
  const [overview, setOverview] = useState<DashboardOverview | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setOverview(undefined);
    setError(undefined);
    void loadDashboardOverview()
      .then((data) => {
        if (active) {
          setOverview(data);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(contentErrorMessage(caught, "Could not load the dashboard. Please try again."));
        }
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Provisionless Admin</h1>
        <p className="text-sm text-muted-foreground">
          Overview of your content types and recent entries.
        </p>
      </div>

      {error ? (
        <div className="space-y-3">
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
          <Button type="button" variant="outline" onClick={() => setLoadAttempt((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : overview === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading dashboard…
        </p>
      ) : (
        <>
          <QuickActions contentTypes={overview.types.map(({ contentType }) => contentType)} />
          {overview.types.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>No content types yet</CardTitle>
                <CardDescription>
                  Content types define the fields for your content entries. Create your first
                  content type to get started.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild>
                  <Link href="/content-types/new">Create your first content type</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <section className="space-y-3">
                <h2 className="text-lg font-semibold tracking-tight">Content types</h2>
                <ContentTypeCards types={overview.types} />
              </section>
              <RecentEntries entries={overview.recentEntries} />
            </>
          )}
        </>
      )}
    </div>
  );
}
