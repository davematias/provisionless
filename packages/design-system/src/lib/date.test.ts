import { describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  buildCalendarWeeks,
  compareIsoDates,
  daysInMonth,
  formatIsoDate,
  parseIsoDate,
} from "./date.ts";

describe("calendar date helpers", () => {
  it("parses strict ISO dates and rejects malformed or impossible dates", () => {
    expect(parseIsoDate("2026-12-21")).toEqual({ year: 2026, month: 12, day: 21 });
    expect(parseIsoDate("2028-02-29")).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseIsoDate("2026-02-29")).toBeUndefined();
    expect(parseIsoDate("2026-02-30")).toBeUndefined();
    expect(parseIsoDate("2026-13-01")).toBeUndefined();
    expect(parseIsoDate("2026-1-01")).toBeUndefined();
    expect(formatIsoDate({ year: 2026, month: 2, day: 3 })).toBe("2026-02-03");
  });

  it("handles leap years and month lengths", () => {
    expect(daysInMonth(2026, 1)).toBe(31);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
  });

  it("adds days and months and compares dates", () => {
    expect(addDays({ year: 2026, month: 12, day: 31 }, 1)).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
    expect(addMonths({ year: 2026, month: 1, day: 31 }, 1)).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
    expect(compareIsoDates("2026-12-10", "2026-12-11")).toBeLessThan(0);
    expect(compareIsoDates("2026-12-11", "2026-12-11")).toBe(0);
    expect(compareIsoDates("2027-01-01", "2026-12-31")).toBeGreaterThan(0);
  });

  it("builds padded calendar weeks beginning on Sunday", () => {
    const weeks = buildCalendarWeeks(2026, 12);
    expect(weeks[0]).toHaveLength(7);
    expect(weeks[0]?.[0]).toBeUndefined();
    expect(weeks[0]?.[1]).toBeUndefined();
    expect(weeks[0]?.[2]).toEqual({ year: 2026, month: 12, day: 1 });
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
  });
});
