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
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  ContentApiError,
  contentErrorMessage,
  createContentEntry,
  getFieldModel,
  updateContentEntry,
  type ContentEntry,
  type ContentEntryValue,
  type ContentEntryValues,
  type ContentFieldError,
  type ContentType,
} from "../lib/content.ts";
import { ENTRY_FIELD_COMPONENTS } from "./content-entry-fields/index.ts";

function initialValues(
  contentType: ContentType,
  entry: ContentEntry | undefined,
): ContentEntryValues {
  const initial: ContentEntryValues = {};
  for (const field of contentType.fields) {
    initial[field.name] = getFieldModel(field.type).readValue(entry?.values[field.name]);
  }
  return initial;
}

function valuesForRequest(
  contentType: ContentType,
  values: ContentEntryValues,
): ContentEntryValues {
  const payload: ContentEntryValues = {};
  for (const field of contentType.fields) {
    const value = getFieldModel(field.type).toRequestValue(
      values[field.name],
      field.required ?? false,
    );
    if (value !== undefined) {
      payload[field.name] = value;
    }
  }
  return payload;
}

export default function ContentEntryForm({
  contentType,
  entry,
}: {
  contentType: ContentType;
  entry?: ContentEntry;
}) {
  const router = useRouter();
  const [values, setValues] = useState<ContentEntryValues>(() => initialValues(contentType, entry));
  const [error, setError] = useState<string | undefined>();
  const [fieldErrors, setFieldErrors] = useState<ContentFieldError[]>([]);
  const [pending, setPending] = useState(false);

  function setValue(name: string, value: ContentEntryValue) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }

    setPending(true);
    setError(undefined);
    setFieldErrors([]);
    try {
      const payload = valuesForRequest(contentType, values);
      if (entry) {
        await updateContentEntry(contentType.slug, entry.id, payload);
      } else {
        await createContentEntry(contentType.slug, payload);
      }
      router.push(`/content/${encodeURIComponent(contentType.slug)}`);
      router.refresh();
    } catch (caught) {
      setError(contentErrorMessage(caught, "Could not save the entry. Please try again."));
      if (caught instanceof ContentApiError) {
        setFieldErrors(caught.errors);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>{entry ? "Edit entry" : "New entry"}</CardTitle>
        <CardDescription>{contentType.name}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          {contentType.fields.map((field, index) => {
            const id = `entry-field-${index}`;
            const fieldError = fieldErrors.find((candidate) => candidate.field === field.name);
            const invalid = fieldError !== undefined;
            const errorId = `${id}-error`;
            const describedBy = invalid ? errorId : undefined;
            const FieldComponent = ENTRY_FIELD_COMPONENTS[field.type];

            return (
              <div key={field.name} className="space-y-2">
                <FieldComponent
                  field={field}
                  id={id}
                  value={values[field.name]}
                  onChange={(next) => setValue(field.name, next)}
                  invalid={invalid}
                  describedBy={describedBy}
                />
                {fieldError ? (
                  <p id={errorId} className="text-sm text-destructive">
                    {fieldError.message}
                  </p>
                ) : null}
              </div>
            );
          })}

          {error ? (
            <Alert variant="destructive">
              <AlertDescription>
                <p>{error}</p>
                {fieldErrors.length > 0 ? (
                  <ul className="list-disc pl-4">
                    {fieldErrors.map((fieldError) => (
                      <li key={`${fieldError.field}:${fieldError.message}`}>
                        {fieldError.field}: {fieldError.message}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="flex gap-2">
            <Button type="submit" loading={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button asChild variant="outline">
              <Link href={`/content/${encodeURIComponent(contentType.slug)}`}>Cancel</Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
