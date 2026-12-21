const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

/** Reports whether a string is a real ISO calendar date in `YYYY-MM-DD` form. */
export function isValidCalendarDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  const maxDay = month === 2 && isLeapYear(year) ? 29 : (MONTH_DAYS[month - 1] ?? 0);
  return day <= maxDay;
}

/** Validates a `date` field value as a strict `YYYY-MM-DD` calendar date. */
export function validateDateValue(value: unknown): string | undefined {
  if (typeof value === "string" && isValidCalendarDate(value)) {
    return undefined;
  }
  return "Expected a valid date in YYYY-MM-DD format";
}
