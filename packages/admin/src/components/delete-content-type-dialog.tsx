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

import { contentErrorMessage, deleteContentType, type ContentType } from "../lib/content.ts";

interface DeleteContentTypeDialogProps {
  contentType: ContentType;
  onClose: () => void;
  onDeleted: (slug: string) => void;
}

export default function DeleteContentTypeDialog({
  contentType,
  onClose,
  onDeleted,
}: DeleteContentTypeDialogProps) {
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
      await deleteContentType(contentType.slug);
      onDeleted(contentType.slug);
    } catch (caught) {
      setError(contentErrorMessage(caught, "Could not delete the content type. Please try again."));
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
          <DialogTitle>Delete content type</DialogTitle>
          <DialogDescription>
            Delete &ldquo;{contentType.name}&rdquo; ({contentType.slug})? This permanently deletes
            all content entries stored in this type as well. This action cannot be undone.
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
            {deleting ? "Deleting…" : "Delete content type"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
