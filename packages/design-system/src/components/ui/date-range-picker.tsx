"use client";

import { useId } from "react";

import { compareIsoDates } from "../../lib/date.ts";
import { cn } from "../../lib/utils.ts";
import { DatePicker } from "./date-picker.tsx";
import { Label } from "./label.tsx";

/** Controlled date range with ISO `YYYY-MM-DD` values; either side may be empty while editing. */
export interface DateRange {
  start: string;
  end: string;
}

export interface DateRangePickerProps {
  /** Optional base id for the start and end inputs. */
  id?: string;
  /** Controlled range value; defaults to two empty strings. */
  value?: DateRange;
  /** Called whenever either bound changes. */
  onChange?: (value: DateRange) => void;
  /** Label for the start date field. Defaults to `Start date`. */
  startLabel?: string;
  /** Label for the end date field. Defaults to `End date`. */
  endLabel?: string;
  /** Accessible name for the group. Defaults to `Date range`. */
  groupLabel?: string;
  /** Disables both date fields. */
  disabled?: boolean;
  /** Marks both fields as required. */
  required?: boolean;
  /** Shows the invalid state on both fields. */
  invalid?: boolean;
  /** Classes applied to the wrapper around both fields. */
  className?: string;
}

const EMPTY_RANGE: DateRange = { start: "", end: "" };

/**
 * Accessible date-range picker built from two calendar date inputs. The end calendar disables
 * dates before the start, choosing a start after the end clears the end, and an end typed before
 * the start is flagged with an invalid state and an error message.
 */
export function DateRangePicker({
  id,
  value,
  onChange,
  startLabel = "Start date",
  endLabel = "End date",
  groupLabel = "Date range",
  disabled = false,
  required = false,
  invalid = false,
  className,
}: DateRangePickerProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const startId = `${baseId}-start`;
  const endId = `${baseId}-end`;
  const errorId = `${baseId}-error`;

  const range = value ?? EMPTY_RANGE;
  const start = range.start ?? "";
  const end = range.end ?? "";
  const rangeInvalid = start !== "" && end !== "" && compareIsoDates(end, start) < 0;

  function handleStartChange(nextStart: string) {
    const nextEnd =
      end !== "" && nextStart !== "" && compareIsoDates(end, nextStart) < 0 ? "" : end;
    onChange?.({ start: nextStart, end: nextEnd });
  }

  function handleEndChange(nextEnd: string) {
    onChange?.({ start, end: nextEnd });
  }

  return (
    <div
      role="group"
      aria-label={groupLabel}
      data-slot="date-range-picker"
      className={cn("grid gap-4 sm:grid-cols-2", className)}
    >
      <div className="space-y-2">
        <Label htmlFor={startId}>
          {startLabel}
          {required ? " *" : ""}
        </Label>
        <DatePicker
          id={startId}
          value={start}
          onChange={handleStartChange}
          disabled={disabled}
          required={required}
          invalid={invalid || rangeInvalid}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={endId}>
          {endLabel}
          {required ? " *" : ""}
        </Label>
        <DatePicker
          id={endId}
          value={end}
          onChange={handleEndChange}
          disabled={disabled}
          required={required}
          invalid={invalid || rangeInvalid}
          min={start === "" ? undefined : start}
          aria-describedby={rangeInvalid ? errorId : undefined}
        />
      </div>
      {rangeInvalid ? (
        <p id={errorId} role="alert" className="text-sm text-destructive sm:col-span-2">
          End date must be on or after the start date.
        </p>
      ) : null}
    </div>
  );
}
