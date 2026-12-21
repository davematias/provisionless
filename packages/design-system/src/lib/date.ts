export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

export interface WeekdayLabel {
  short: string;
  long: string;
}

/** Weekday headings used by the calendar grid, starting on Sunday. */
export const WEEKDAY_LABELS: readonly WeekdayLabel[] = [
  { short: "Su", long: "Sunday" },
  { short: "Mo", long: "Monday" },
  { short: "Tu", long: "Tuesday" },
  { short: "We", long: "Wednesday" },
  { short: "Th", long: "Thursday" },
  { short: "Fr", long: "Friday" },
  { short: "Sa", long: "Saturday" },
];

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

function padNumber(value: number, length: number): string {
  return String(value).padStart(length, "0");
}

function toUtcDate(date: CalendarDate): Date {
  const result = new Date(0);
  result.setUTCHours(0, 0, 0, 0);
  result.setUTCFullYear(date.year, date.month - 1, date.day);
  return result;
}

/** Reports whether a Gregorian year has 366 days. */
export function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Number of days in a month where `month` is 1-based. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2 && isLeapYear(year)) {
    return 29;
  }
  return MONTH_DAYS[month - 1] ?? 0;
}

/**
 * Parses a strict `YYYY-MM-DD` string into calendar parts, returning `undefined` for malformed
 * strings and non-existent dates such as February 30.
 */
export function parseIsoDate(value: string): CalendarDate | undefined {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return undefined;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return undefined;
  }
  return { year, month, day };
}

/** Formats calendar parts as a strict `YYYY-MM-DD` string. */
export function formatIsoDate(date: CalendarDate): string {
  return `${padNumber(date.year, 4)}-${padNumber(date.month, 2)}-${padNumber(date.day, 2)}`;
}

/** Reports whether a string is a valid `YYYY-MM-DD` calendar date. */
export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== undefined;
}

/** Orders two calendar dates chronologically. */
export function compareCalendarDates(left: CalendarDate, right: CalendarDate): number {
  return left.year - right.year || left.month - right.month || left.day - right.day;
}

/** Orders two valid `YYYY-MM-DD` date strings chronologically. */
export function compareIsoDates(left: string, right: string): number {
  const leftDate = parseIsoDate(left);
  const rightDate = parseIsoDate(right);
  if (!leftDate || !rightDate) {
    return left.localeCompare(right);
  }
  return compareCalendarDates(leftDate, rightDate);
}

/** Adds a signed number of days to a calendar date. */
export function addDays(date: CalendarDate, days: number): CalendarDate {
  const result = toUtcDate(date);
  result.setUTCDate(result.getUTCDate() + days);
  return {
    year: result.getUTCFullYear(),
    month: result.getUTCMonth() + 1,
    day: result.getUTCDate(),
  };
}

/** Adds a signed number of months, clamping the day to the target month length. */
export function addMonths(date: CalendarDate, months: number): CalendarDate {
  const monthIndex = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(monthIndex / 12);
  const month = (((monthIndex % 12) + 12) % 12) + 1;
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

function weekdayIndex(date: CalendarDate): number {
  return toUtcDate(date).getUTCDay();
}

/** Returns the Sunday that starts the week containing `date`. */
export function startOfWeek(date: CalendarDate): CalendarDate {
  return addDays(date, -weekdayIndex(date));
}

/**
 * Builds the calendar grid for a month as weeks of seven cells, using `undefined` for leading and
 * trailing padding days.
 */
export function buildCalendarWeeks(
  year: number,
  month: number,
): Array<Array<CalendarDate | undefined>> {
  const cells: Array<CalendarDate | undefined> = [];
  const leading = weekdayIndex({ year, month, day: 1 });
  for (let index = 0; index < leading; index += 1) {
    cells.push(undefined);
  }
  for (let day = 1; day <= daysInMonth(year, month); day += 1) {
    cells.push({ year, month, day });
  }
  while (cells.length % 7 !== 0) {
    cells.push(undefined);
  }
  const weeks: Array<Array<CalendarDate | undefined>> = [];
  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }
  return weeks;
}

/** Current local calendar date. */
export function todayCalendarDate(now: Date = new Date()): CalendarDate {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

/** Human-readable month and year heading, such as `December 2026`. */
export function formatMonthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(toUtcDate({ year, month, day: 1 }));
}

/** Accessible day label such as `Monday, December 21, 2026`. */
export function formatDayLabel(date: CalendarDate): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(toUtcDate(date));
}
