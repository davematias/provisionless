"use client";

import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import {
  WEEKDAY_LABELS,
  addDays,
  addMonths,
  buildCalendarWeeks,
  compareCalendarDates,
  formatDayLabel,
  formatIsoDate,
  formatMonthLabel,
  parseIsoDate,
  startOfWeek,
  todayCalendarDate,
  type CalendarDate,
} from "../../lib/date.ts";
import { cn } from "../../lib/utils.ts";
import { Button, buttonVariants } from "./button.tsx";
import { Input } from "./input.tsx";

export interface DatePickerProps {
  /** Id applied to the text input so an external label can reference it. */
  id?: string;
  /** Form field name for the text input. */
  name?: string;
  /** Controlled ISO calendar date (`YYYY-MM-DD`) or an empty string when no date is set. */
  value?: string;
  /** Called with a valid ISO date or an empty string when the value is cleared. */
  onChange?: (value: string) => void;
  /** Placeholder shown when no date is set. Defaults to `YYYY-MM-DD`. */
  placeholder?: string;
  /** Disables the input, calendar trigger, and clear control. */
  disabled?: boolean;
  /** Marks the input as required. */
  required?: boolean;
  /** Shows the invalid state independently of the typed text validation. */
  invalid?: boolean;
  /** Earliest selectable ISO date. */
  min?: string;
  /** Latest selectable ISO date. */
  max?: string;
  /** Classes applied to the wrapper around the input and controls. */
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}

function isWithinBounds(date: CalendarDate, minDate?: CalendarDate, maxDate?: CalendarDate) {
  if (minDate && compareCalendarDates(date, minDate) < 0) {
    return false;
  }
  if (maxDate && compareCalendarDates(date, maxDate) > 0) {
    return false;
  }
  return true;
}

/**
 * Accessible calendar date input: type a `YYYY-MM-DD` date directly or pick one from an
 * interactive calendar with full keyboard navigation. Supports clearing, disabled dates, bounds,
 * and invalid styling using the design system's tokens and dark mode.
 */
export function DatePicker({
  id,
  name,
  value,
  onChange,
  placeholder = "YYYY-MM-DD",
  disabled = false,
  required = false,
  invalid = false,
  min,
  max,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
}: DatePickerProps) {
  const currentValue = value ?? "";
  const [text, setText] = useState(currentValue);
  const [open, setOpen] = useState(false);
  const [focusedIso, setFocusedIso] = useState("");
  const [focusTarget, setFocusTarget] = useState<{ iso: string } | null>(null);

  const selectedDate = parseIsoDate(currentValue);
  const today = useMemo(() => todayCalendarDate(), []);
  const todayIso = formatIsoDate(today);
  const minDate = min ? parseIsoDate(min) : undefined;
  const maxDate = max ? parseIsoDate(max) : undefined;

  const [view, setView] = useState<{ year: number; month: number }>(() => ({
    year: (selectedDate ?? today).year,
    month: (selectedDate ?? today).month,
  }));

  const dayButtons = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    setText(currentValue);
  }, [currentValue]);

  useEffect(() => {
    if (!open || !focusTarget) {
      return;
    }
    dayButtons.current.get(focusTarget.iso)?.focus();
  }, [focusTarget, open]);

  const trimmedText = text.trim();
  const parsedText = trimmedText === "" ? undefined : parseIsoDate(trimmedText);
  const internalInvalid =
    trimmedText !== "" && (!parsedText || !isWithinBounds(parsedText, minDate, maxDate));
  const isInvalid = invalid || internalInvalid;

  const monthLabel = formatMonthLabel(view.year, view.month);
  const weeks = useMemo(() => buildCalendarWeeks(view.year, view.month), [view.month, view.year]);
  const focusedDate = parseIsoDate(focusedIso);
  const focusedInView =
    focusedDate !== undefined && focusedDate.year === view.year && focusedDate.month === view.month;
  const tabbableIso = focusedInView
    ? focusedIso
    : selectedDate && selectedDate.year === view.year && selectedDate.month === view.month
      ? currentValue
      : formatIsoDate({ year: view.year, month: view.month, day: 1 });

  function isDisabledDate(date: CalendarDate): boolean {
    return disabled || !isWithinBounds(date, minDate, maxDate);
  }

  function openCalendar() {
    const initialBase = selectedDate ?? today;
    let initial = initialBase;
    if (minDate && compareCalendarDates(initial, minDate) < 0) {
      initial = minDate;
    } else if (maxDate && compareCalendarDates(initial, maxDate) > 0) {
      initial = maxDate;
    }
    const iso = formatIsoDate(initial);
    setView({ year: initial.year, month: initial.month });
    setFocusedIso(iso);
    setOpen(true);
    setFocusTarget({ iso });
  }

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      openCalendar();
    } else {
      setOpen(false);
    }
  }

  function chooseDate(date: CalendarDate) {
    if (isDisabledDate(date)) {
      return;
    }
    const iso = formatIsoDate(date);
    setText(iso);
    onChange?.(iso);
    setOpen(false);
  }

  function shiftViewMonth(delta: number) {
    const base = parseIsoDate(focusedIso) ?? selectedDate ?? today;
    const next = addMonths(base, delta);
    setView({ year: next.year, month: next.month });
    setFocusedIso(formatIsoDate(next));
  }

  function moveFocus(next: CalendarDate) {
    if (isDisabledDate(next)) {
      return;
    }
    const iso = formatIsoDate(next);
    setView({ year: next.year, month: next.month });
    setFocusedIso(iso);
    setFocusTarget({ iso });
  }

  function handleGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = parseIsoDate(focusedIso) ?? selectedDate ?? today;
    let next: CalendarDate | undefined;
    switch (event.key) {
      case "ArrowLeft":
        next = addDays(current, -1);
        break;
      case "ArrowRight":
        next = addDays(current, 1);
        break;
      case "ArrowUp":
        next = addDays(current, -7);
        break;
      case "ArrowDown":
        next = addDays(current, 7);
        break;
      case "Home":
        next = startOfWeek(current);
        break;
      case "End":
        next = addDays(startOfWeek(current), 6);
        break;
      case "PageUp":
        next = addMonths(current, event.shiftKey ? -12 : -1);
        break;
      case "PageDown":
        next = addMonths(current, event.shiftKey ? 12 : 1);
        break;
      default:
        return;
    }
    event.preventDefault();
    if (next) {
      moveFocus(next);
    }
  }

  function handleTypedChange(next: string) {
    setText(next);
    const trimmed = next.trim();
    if (trimmed === "") {
      onChange?.("");
      return;
    }
    const parsed = parseIsoDate(trimmed);
    if (parsed) {
      onChange?.(trimmed);
      setView({ year: parsed.year, month: parsed.month });
    }
  }

  function clear() {
    setText("");
    onChange?.("");
  }

  const hasText = text !== "" || currentValue !== "";

  return (
    <div data-slot="date-picker" className={cn("relative", className)}>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          onChange={(event) => handleTypedChange(event.target.value)}
          disabled={disabled}
          required={required}
          aria-invalid={isInvalid || undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
          className="pr-16"
        />
        <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
          {hasText ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Clear date"
              disabled={disabled}
              onClick={clear}
            >
              <X aria-hidden="true" />
            </Button>
          ) : null}
          <Popover.Root open={open} onOpenChange={handleOpenChange}>
            <Popover.Trigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Choose date"
                aria-haspopup="dialog"
                disabled={disabled}
              >
                <CalendarDays aria-hidden="true" />
              </Button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                align="start"
                sideOffset={4}
                aria-label="Calendar"
                onOpenAutoFocus={(event) => {
                  event.preventDefault();
                  if (focusedIso) {
                    dayButtons.current.get(focusedIso)?.focus();
                  }
                }}
                className="z-50 w-auto rounded-md border bg-popover p-3 text-popover-foreground shadow-md outline-hidden data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
              >
                <div className="mb-2 flex items-center justify-between gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Previous month"
                    onClick={() => shiftViewMonth(-1)}
                  >
                    <ChevronLeft aria-hidden="true" />
                  </Button>
                  <div aria-live="polite" className="text-sm font-medium">
                    {monthLabel}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Next month"
                    onClick={() => shiftViewMonth(1)}
                  >
                    <ChevronRight aria-hidden="true" />
                  </Button>
                </div>
                <div role="grid" aria-label={monthLabel} onKeyDown={handleGridKeyDown}>
                  <div role="row" className="grid grid-cols-7">
                    {WEEKDAY_LABELS.map((weekday) => (
                      <span
                        key={weekday.short}
                        role="columnheader"
                        aria-label={weekday.long}
                        className="flex size-8 items-center justify-center text-xs font-medium text-muted-foreground"
                      >
                        {weekday.short}
                      </span>
                    ))}
                  </div>
                  {weeks.map((week, weekIndex) => (
                    <div key={weekIndex} role="row" className="grid grid-cols-7">
                      {week.map((date, dayIndex) => {
                        if (!date) {
                          return (
                            <span
                              key={`empty-${dayIndex}`}
                              role="gridcell"
                              aria-hidden="true"
                              className="size-8"
                            />
                          );
                        }
                        const iso = formatIsoDate(date);
                        const selected = iso === currentValue;
                        const isToday = iso === todayIso;
                        const dateDisabled = isDisabledDate(date);
                        return (
                          <span key={iso} role="gridcell" className="flex justify-center">
                            <button
                              ref={(node) => {
                                if (node) {
                                  dayButtons.current.set(iso, node);
                                } else {
                                  dayButtons.current.delete(iso);
                                }
                              }}
                              type="button"
                              data-slot="date-picker-day"
                              data-selected={selected ? "true" : undefined}
                              aria-label={formatDayLabel(date)}
                              aria-pressed={selected}
                              aria-current={isToday ? "date" : undefined}
                              disabled={dateDisabled}
                              tabIndex={iso === tabbableIso ? 0 : -1}
                              onClick={() => chooseDate(date)}
                              className={cn(
                                buttonVariants({ variant: "ghost", size: "icon-sm" }),
                                "size-8 p-0 text-sm font-normal tabular-nums",
                                selected &&
                                  "bg-primary text-primary-foreground hover:bg-primary/90",
                                !selected && isToday && "border border-border",
                                dateDisabled && "opacity-50",
                              )}
                            >
                              {date.day}
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </div>
      </div>
    </div>
  );
}
