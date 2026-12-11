import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DIGEST_MAX_EVENTS, DIGEST_MAX_TODOS, easternHourAndDate, formatDigest } from "@/lib/digest";
import { formatEventTime } from "@/lib/schedule";

const quote = { text: "Keep going", author: "Someone" };

describe("formatDigest", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 2));
  });
  afterEach(() => vi.useRealTimers());

  it("shows the quote and a placeholder when nothing is scheduled", () => {
    expect(formatDigest(quote, [], [])).toBe('"Keep going" — Someone\n\nNo events today.');
  });

  it("lists timed events with a time and all-day events with a prefix", () => {
    const out = formatDigest(quote, [{ title: "Class", time: "09:30" }, { title: "Birthday", time: "" }], []);
    expect(out).toContain(`${formatEventTime("09:30")} Class`);
    expect(out).toContain("All day: Birthday");
    expect(out).not.toContain("Todos:");
  });

  it("caps events and reports how many were left out", () => {
    const events = Array.from({ length: DIGEST_MAX_EVENTS + 3 }, (_, i) => ({ title: `E${i}`, time: "" }));
    const out = formatDigest(quote, events, []);
    expect(out).toContain(`E${DIGEST_MAX_EVENTS - 1}`);
    expect(out).not.toContain(`E${DIGEST_MAX_EVENTS}`);
    expect(out).toContain("+3 more");
  });

  it("marks overdue todos but not ones due today", () => {
    const out = formatDigest(
      quote,
      [],
      [
        { title: "Late", dueDate: "2026-09-01", done: false },
        { title: "Today", dueDate: "2026-09-02", done: false },
      ]
    );
    expect(out).toContain("Todos:\n⚠ Late (overdue)\nToday");
  });

  it("caps todos and reports how many were left out", () => {
    const todos = Array.from({ length: DIGEST_MAX_TODOS + 2 }, (_, i) => ({
      title: `T${i}`,
      dueDate: "2026-09-02",
      done: false,
    }));
    const out = formatDigest(quote, [], todos);
    expect(out).toContain(`T${DIGEST_MAX_TODOS - 1}`);
    expect(out).not.toContain(`T${DIGEST_MAX_TODOS}`);
    expect(out.endsWith("+2 more")).toBe(true);
  });
});

describe("easternHourAndDate", () => {
  it("returns 7am EDT in summer (UTC-4)", () => {
    expect(easternHourAndDate(new Date("2026-07-15T11:00:00Z"))).toEqual({
      hour: 7,
      isoDate: "2026-07-15",
    });
  });

  it("returns 7am EST in winter (UTC-5)", () => {
    expect(easternHourAndDate(new Date("2026-12-11T12:00:00Z"))).toEqual({
      hour: 7,
      isoDate: "2026-12-11",
    });
  });

  it("uses the Eastern date, not the UTC date, late in the evening", () => {
    expect(easternHourAndDate(new Date("2026-12-12T03:30:00Z"))).toEqual({
      hour: 22,
      isoDate: "2026-12-11",
    });
  });

  it("reports midnight as hour 0, not 24", () => {
    expect(easternHourAndDate(new Date("2026-12-11T05:00:00Z"))).toEqual({
      hour: 0,
      isoDate: "2026-12-11",
    });
  });

  it("switches offset across the spring-forward boundary", () => {
    expect(easternHourAndDate(new Date("2026-03-08T06:59:00Z")).hour).toBe(1);
    expect(easternHourAndDate(new Date("2026-03-08T07:00:00Z")).hour).toBe(3);
  });
});
