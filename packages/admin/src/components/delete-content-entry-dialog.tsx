"use client";

import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@provisionless/design-system";
import { useState } from "react";

import { contentErrorMessage, deleteContentEntry, type ContentEntry } from "../lib/content.ts";

interface DeleteContentEntryDialogProps {
  slug: string;
  entry: ContentEntry;
  label: string;
  onClose: () => void;
  onDeleted: () => void;
}

export default function DeleteContentEntryDialog({
  slug,
  entry,
  label,
  onClose,
  onDeleted,
}: DeleteContentEntryDialogProps) {
  const [error, setError] = useState<string | undefined>();
  const [deleting, setDeleting] = useState(false);

  function close() {
    if (!deleting) {
      onClose();
    }
  }

  async function onConfirm() {
    if (deleting) {
      return;
    }
    setDeleting(true);
    setError(undefined);
    try {
      await deleteContentEntry(slug, entry.id);
      onDeleted();
    } catch (caught) {
      setError(contentErrorMessage(caught, "Could not delete the entry. Please try again."));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete entry</DialogTitle>
          <DialogDescription>
            Delete &ldquo;{label}&rdquo;? This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={deleting}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={deleting}
            onClick={() => void onConfirm()}
          >
            {deleting ? "Deleting…" : "Delete entry"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
