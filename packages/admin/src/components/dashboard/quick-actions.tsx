"use client";

import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@provisionless/design-system";
import Link from "next/link";
import { useState } from "react";

import type { ContentType } from "../../lib/content.ts";

interface QuickActionsProps {
  contentTypes: ContentType[];
}

export default function QuickActions({ contentTypes }: QuickActionsProps) {
  const [dialog, setDialog] = useState<"choose" | "empty" | undefined>();
  const singleType = contentTypes.length === 1 ? contentTypes[0] : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick actions</CardTitle>
        <CardDescription>Start writing or define a new content type.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/content-types/new">New content type</Link>
        </Button>
        {singleType ? (
          <Button asChild variant="outline">
            <Link href={`/content/${encodeURIComponent(singleType.slug)}/new`}>
              New content entry
            </Link>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => setDialog(contentTypes.length === 0 ? "empty" : "choose")}
          >
            New content entry
          </Button>
        )}
      </CardContent>

      <Dialog
        open={dialog !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setDialog(undefined);
          }
        }}
      >
        {dialog === "empty" ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create a content type first</DialogTitle>
              <DialogDescription>
                Content entries belong to a content type. Create one before adding an entry.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(undefined)}>
                Cancel
              </Button>
              <Button asChild>
                <Link href="/content-types/new">New content type</Link>
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : dialog === "choose" ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New content entry</DialogTitle>
              <DialogDescription>Choose a content type for the new entry.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-2">
              {contentTypes.map((contentType) => (
                <Button key={contentType.slug} asChild variant="outline" className="justify-start">
                  <Link href={`/content/${encodeURIComponent(contentType.slug)}/new`}>
                    {contentType.name}
                  </Link>
                </Button>
              ))}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(undefined)}>
                Cancel
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </Card>
  );
}
