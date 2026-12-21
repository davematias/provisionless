import { isRecord } from "../guards.ts";
import { isValidCalendarDate } from "./date.ts";

/** Start and end ISO calendar dates (`YYYY-MM-DD`) stored by a `date-interval` field. */
export interface DateIntervalValue {
  start: string;
  end: string;
}

/** Validates a `date-interval` value with `start` and `end` dates in order. */
export function validateDateIntervalValue(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return "Expected a date interval with start and end dates";
  }
  const keys = Object.keys(value);
  if (keys.some((key) => key !== "start" && key !== "end")) {
    return "Date interval may only contain start and end";
  }
  const { start, end } = value;
  if (typeof start !== "string" || !isValidCalendarDate(start)) {
    return "Date interval start must be a valid date in YYYY-MM-DD format";
  }
  if (typeof end !== "string" || !isValidCalendarDate(end)) {
    return "Date interval end must be a valid date in YYYY-MM-DD format";
  }
  if (end < start) {
    return "Date interval end must be on or after the start date";
  }
  return undefined;
}
