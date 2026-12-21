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
  DatePicker,
  DateRangePicker,
  Input,
  Label,
  MarkdownEditor,
} from "@provisionless/design-system";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  ContentApiError,
  contentErrorMessage,
  createContentEntry,
  updateContentEntry,
  type ContentEntry,
  type ContentEntryValue,
  type ContentEntryValues,
  type ContentFieldError,
  type ContentType,
  type DateIntervalValue,
} from "../lib/content.ts";

const EMPTY_DATE_INTERVAL: DateIntervalValue = { start: "", end: "" };

function isDateIntervalValue(value: ContentEntryValue | undefined): value is DateIntervalValue {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof value.start === "string" &&
    typeof value.end === "string"
  );
}

function initialValues(
  contentType: ContentType,
  entry: ContentEntry | undefined,
): ContentEntryValues {
  return Object.fromEntries(
    contentType.fields.map((field) => {
      const current = entry?.values[field.name];
      if (field.type === "boolean") {
        return [field.name, typeof current === "boolean" ? current : false];
      }
      if (field.type === "date-interval") {
        return [
          field.name,
          isDateIntervalValue(current)
            ? { start: current.start, end: current.end }
            : { ...EMPTY_DATE_INTERVAL },
        ];
      }
      return [field.name, typeof current === "string" ? current : ""];
    }),
  );
}

function valuesForRequest(
  contentType: ContentType,
  values: ContentEntryValues,
): ContentEntryValues {
  const payload: ContentEntryValues = {};
  for (const field of contentType.fields) {
    const value = values[field.name];
    if (value === undefined) {
      continue;
    }
    if (!field.required && field.type === "date" && value === "") {
      continue;
    }
    if (
      !field.required &&
      field.type === "date-interval" &&
      isDateIntervalValue(value) &&
      value.start === "" &&
      value.end === ""
    ) {
      continue;
    }
    payload[field.name] = value;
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
            const value = values[field.name];
            const errorMessage = fieldError ? (
              <p id={errorId} className="text-sm text-destructive">
                {fieldError.message}
              </p>
            ) : null;

            if (field.type === "boolean") {
              return (
                <div key={field.name} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <input
                      id={id}
                      type="checkbox"
                      className="size-4 rounded border-input"
                      checked={value === true}
                      onChange={(event) => setValue(field.name, event.target.checked)}
                      aria-invalid={invalid || undefined}
                      aria-describedby={describedBy}
                    />
                    <Label htmlFor={id}>
                      {field.name}
                      {field.required ? " (required)" : ""}
                    </Label>
                  </div>
                  {errorMessage}
                </div>
              );
            }

            if (field.type === "date-interval") {
              const range = isDateIntervalValue(value) ? value : EMPTY_DATE_INTERVAL;
              return (
                <fieldset key={field.name} className="space-y-2">
                  <legend className="text-sm leading-none font-medium">
                    {field.name}
                    {field.required ? " *" : ""}
                  </legend>
                  <DateRangePicker
                    id={id}
                    value={range}
                    onChange={(next) => setValue(field.name, next)}
                    required={field.required}
                    invalid={invalid}
                    groupLabel={field.name}
                  />
                  {errorMessage}
                </fieldset>
              );
            }

            if (field.type === "markdown") {
              return (
                <div key={field.name} className="space-y-2">
                  <Label htmlFor={id}>
                    {field.name}
                    {field.required ? " *" : ""}
                  </Label>
                  <MarkdownEditor
                    id={id}
                    value={typeof value === "string" ? value : ""}
                    onChange={(next) => setValue(field.name, next)}
                    required={field.required}
                    invalid={invalid}
                    aria-describedby={describedBy}
                  />
                  {errorMessage}
                </div>
              );
            }

            if (field.type === "date") {
              return (
                <div key={field.name} className="space-y-2">
                  <Label htmlFor={id}>
                    {field.name}
                    {field.required ? " *" : ""}
                  </Label>
                  <DatePicker
                    id={id}
                    value={typeof value === "string" ? value : ""}
                    onChange={(next) => setValue(field.name, next)}
                    required={field.required}
                    invalid={invalid}
                    aria-describedby={describedBy}
                  />
                  {errorMessage}
                </div>
              );
            }

            return (
              <div key={field.name} className="space-y-2">
                <Label htmlFor={id}>
                  {field.name}
                  {field.required ? " *" : ""}
                </Label>
                <Input
                  id={id}
                  value={typeof value === "string" ? value : ""}
                  onChange={(event) => setValue(field.name, event.target.value)}
                  required={field.required}
                  aria-invalid={invalid || undefined}
                  aria-describedby={describedBy}
                />
                {errorMessage}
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
