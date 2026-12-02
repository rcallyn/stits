import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  baseEventId,
  eventDurationMinutes,
  expandRecurringEvents,
  formatEventDate,
  formatEventTime,
  isEventOnDate,
  isRecurringClassEvent,
  layoutDayEvents,
  minutesToTime,
  ScheduleEvent,
  scheduleEventKind,
  shiftISODate,
  sortEvents,
  timeToMinutes,
  todayISODate,
  truncateForTitle,
  formatHour,
} from "@/lib/schedule";

function ev(partial: Partial<ScheduleEvent> & { id: string; date: string }): ScheduleEvent {
  return { title: "x", time: "", ...partial };
}

describe("shiftISODate", () => {
  it("adds and subtracts days across month boundaries", () => {
    expect(shiftISODate("2026-01-31", 1)).toBe("2026-02-01");
    expect(shiftISODate("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftISODate("2024-03-01", -1)).toBe("2024-02-29"); // leap year
  });

  it("is a no-op for zero", () => {
    expect(shiftISODate("2026-09-02", 0)).toBe("2026-09-02");
  });
});

describe("isEventOnDate", () => {
  it("matches a single-day event only on its date", () => {
    expect(isEventOnDate({ date: "2026-09-02" }, "2026-09-02")).toBe(true);
    expect(isEventOnDate({ date: "2026-09-02" }, "2026-09-03")).toBe(false);
  });

  it("matches any day inside a multi-day span, inclusive", () => {
    const span = { date: "2026-09-02", endDate: "2026-09-05" };
    expect(isEventOnDate(span, "2026-09-02")).toBe(true);
    expect(isEventOnDate(span, "2026-09-04")).toBe(true);
    expect(isEventOnDate(span, "2026-09-05")).toBe(true);
    expect(isEventOnDate(span, "2026-09-06")).toBe(false);
  });

  it("ignores an endDate that precedes the start", () => {
    expect(isEventOnDate({ date: "2026-09-02", endDate: "2026-08-01" }, "2026-09-02")).toBe(true);
  });
});

describe("baseEventId", () => {
  it("strips a virtual occurrence suffix", () => {
    expect(baseEventId("abc::2026-09-02")).toBe("abc");
  });
  it("passes a plain id through", () => {
    expect(baseEventId("abc")).toBe("abc");
  });
});

describe("time helpers", () => {
  it("round-trips minutes and HH:MM", () => {
    expect(timeToMinutes("09:30")).toBe(570);
    expect(minutesToTime(570)).toBe("09:30");
    expect(minutesToTime(-5)).toBe("00:00");
    expect(minutesToTime(24 * 60)).toBe("23:59");
  });

  it("handles midnight, rounds fractional minutes and zero-pads", () => {
    expect(timeToMinutes("00:00")).toBe(0);
    expect(timeToMinutes("23:59")).toBe(1439);
    expect(minutesToTime(0)).toBe("00:00");
    expect(minutesToTime(65.4)).toBe("01:05");
    expect(minutesToTime(65.6)).toBe("01:06");
    expect(minutesToTime(timeToMinutes("07:05"))).toBe("07:05");
  });

  it("floors the duration when the end time is before the start", () => {
    expect(
      eventDurationMinutes(ev({ id: "a", date: "2026-09-02", time: "10:00", endTime: "09:00" }))
    ).toBe(15);
  });

  it("computes duration with a default and a floor", () => {
    expect(eventDurationMinutes(ev({ id: "a", date: "2026-09-02", time: "" }))).toBe(0);
    expect(eventDurationMinutes(ev({ id: "a", date: "2026-09-02", time: "09:00" }))).toBe(15);
    expect(
      eventDurationMinutes(ev({ id: "a", date: "2026-09-02", time: "09:00", endTime: "10:30" }))
    ).toBe(90);
    expect(
      eventDurationMinutes(ev({ id: "a", date: "2026-09-02", time: "09:00", endTime: "09:00" }))
    ).toBe(15); // clamped up to MIN_DURATION_MINUTES
  });
});

describe("sortEvents", () => {
  it("orders by date then time, all-day first", () => {
    const sorted = sortEvents([
      ev({ id: "b", date: "2026-09-03", time: "08:00" }),
      ev({ id: "a", date: "2026-09-02", time: "12:00" }),
      ev({ id: "c", date: "2026-09-02", time: "" }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["c", "a", "b"]);
  });

  it("does not mutate its input", () => {
    const input = [ev({ id: "b", date: "2026-09-03" }), ev({ id: "a", date: "2026-09-02" })];
    sortEvents(input);
    expect(input.map((e) => e.id)).toEqual(["b", "a"]);
  });
});

describe("truncateForTitle", () => {
  it("trims whitespace and leaves short strings alone", () => {
    expect(truncateForTitle("  hello  ")).toBe("hello");
  });
  it("adds an ellipsis past the max length", () => {
    const out = truncateForTitle("x".repeat(80));
    expect(out).toHaveLength(60);
    expect(out.endsWith("…")).toBe(true);
  });
});

describe("layoutDayEvents", () => {
  it("keeps non-overlapping events in one column", () => {
    const positioned = layoutDayEvents([
      ev({ id: "a", date: "2026-09-02", time: "09:00", endTime: "10:00" }),
      ev({ id: "b", date: "2026-09-02", time: "10:00", endTime: "11:00" }),
    ]);
    expect(positioned.every((p) => p.columns === 1 && p.column === 0)).toBe(true);
  });

  it("splits overlapping events into side-by-side columns", () => {
    const positioned = layoutDayEvents([
      ev({ id: "a", date: "2026-09-02", time: "09:00", endTime: "10:30" }),
      ev({ id: "b", date: "2026-09-02", time: "10:00", endTime: "11:00" }),
    ]);
    const byId = Object.fromEntries(positioned.map((p) => [p.event.id, p]));
    expect(byId.a.columns).toBe(2);
    expect(byId.b.columns).toBe(2);
    expect(byId.a.column).not.toBe(byId.b.column);
  });

  it("returns nothing for no events", () => {
    expect(layoutDayEvents([])).toEqual([]);
  });

  it("lays out unsorted input by start time", () => {
    const positioned = layoutDayEvents([
      ev({ id: "late", date: "2026-09-02", time: "11:00", endTime: "12:00" }),
      ev({ id: "early", date: "2026-09-02", time: "09:00", endTime: "10:00" }),
    ]);
    expect(positioned.map((p) => p.event.id)).toEqual(["early", "late"]);
    expect(positioned.every((p) => p.columns === 1 && p.column === 0)).toBe(true);
  });

  it("reuses a freed column within one overlap cluster", () => {
    // a overlaps b and c, but b has ended by the time c starts.
    const positioned = layoutDayEvents([
      ev({ id: "a", date: "2026-09-02", time: "09:00", endTime: "12:00" }),
      ev({ id: "b", date: "2026-09-02", time: "09:30", endTime: "10:00" }),
      ev({ id: "c", date: "2026-09-02", time: "10:00", endTime: "11:00" }),
    ]);
    const byId = Object.fromEntries(positioned.map((p) => [p.event.id, p]));
    expect(byId.a.column).toBe(0);
    expect(byId.b.column).toBe(1);
    expect(byId.c.column).toBe(1);
    expect(positioned.every((p) => p.columns === 2)).toBe(true);
  });

  it("sizes each overlap cluster independently", () => {
    const positioned = layoutDayEvents([
      ev({ id: "a", date: "2026-09-02", time: "09:00", endTime: "10:00" }),
      ev({ id: "b", date: "2026-09-02", time: "09:00", endTime: "10:00" }),
      ev({ id: "c", date: "2026-09-02", time: "13:00", endTime: "14:00" }),
    ]);
    const byId = Object.fromEntries(positioned.map((p) => [p.event.id, p]));
    expect(byId.a.columns).toBe(2);
    expect(byId.b.columns).toBe(2);
    expect(byId.c.columns).toBe(1);
  });

  it("treats an event without an end time as 15 minutes long", () => {
    const positioned = layoutDayEvents([
      ev({ id: "a", date: "2026-09-02", time: "09:00" }),
      ev({ id: "b", date: "2026-09-02", time: "09:10", endTime: "09:30" }),
      ev({ id: "c", date: "2026-09-02", time: "09:15", endTime: "09:30" }),
    ]);
    const byId = Object.fromEntries(positioned.map((p) => [p.event.id, p]));
    // c starts exactly when a's default 15 minutes end, so it takes a's column.
    expect(byId.c.column).toBe(byId.a.column);
    expect(byId.b.column).not.toBe(byId.a.column);
  });
});

describe("expandRecurringEvents", () => {
  it("passes non-recurring events through untouched", () => {
    const events = [ev({ id: "a", date: "2026-09-02" })];
    expect(expandRecurringEvents(events, "2026-09-01", "2026-09-30")).toEqual(events);
  });

  it("expands a weekly series within the range", () => {
    const events = [
      ev({ id: "a", date: "2026-09-01", recurrence: { freq: "weekly", interval: 1 } }),
    ];
    const out = expandRecurringEvents(events, "2026-09-01", "2026-09-30");
    expect(out.map((e) => e.date)).toEqual([
      "2026-09-01",
      "2026-09-08",
      "2026-09-15",
      "2026-09-22",
      "2026-09-29",
    ]);
    expect(out.every((e) => e.isRecurringInstance)).toBe(true);
    expect(out[0].id).toBe("a::2026-09-01");
  });

  it("honours interval, until, and exceptions", () => {
    const events = [
      ev({
        id: "a",
        date: "2026-09-01",
        recurrence: {
          freq: "daily",
          interval: 2,
          until: "2026-09-09",
          exceptions: ["2026-09-05"],
        },
      }),
    ];
    const out = expandRecurringEvents(events, "2026-09-01", "2026-09-30");
    expect(out.map((e) => e.date)).toEqual(["2026-09-01", "2026-09-03", "2026-09-07", "2026-09-09"]);
  });

  it("expands a monthly series and clamps to the range end", () => {
    const events = [
      ev({ id: "a", date: "2026-01-15", recurrence: { freq: "monthly", interval: 1 } }),
    ];
    const out = expandRecurringEvents(events, "2026-01-01", "2026-04-30");
    expect(out.map((e) => e.date)).toEqual([
      "2026-01-15",
      "2026-02-15",
      "2026-03-15",
      "2026-04-15",
    ]);
  });

  it("keeps a monthly series on the 31st, clamping short months without drifting", () => {
    const events = [
      ev({ id: "a", date: "2026-01-31", recurrence: { freq: "monthly", interval: 1 } }),
    ];
    const out = expandRecurringEvents(events, "2026-01-01", "2026-05-31");
    expect(out.map((e) => e.date)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
  });

  it("reaches a range far in the future without hitting the iteration guard", () => {
    const events = [
      ev({ id: "a", date: "2020-01-01", recurrence: { freq: "daily", interval: 1 } }),
    ];
    const out = expandRecurringEvents(events, "2026-09-01", "2026-09-03");
    expect(out.map((e) => e.date)).toEqual(["2026-09-01", "2026-09-02", "2026-09-03"]);
  });

  it("keeps interval alignment when fast-forwarding to a later range", () => {
    // Every 3 days from Jan 1 (Sep 1 is day 243, a multiple of 3).
    const daily = [ev({ id: "a", date: "2026-01-01", recurrence: { freq: "daily", interval: 3 } })];
    const outDaily = expandRecurringEvents(daily, "2026-09-01", "2026-09-10");
    expect(outDaily.map((e) => e.date)).toEqual(["2026-09-01", "2026-09-04", "2026-09-07", "2026-09-10"]);

    // Every 2 weeks from a Tuesday stays on that weekday and cadence.
    const weekly = [ev({ id: "b", date: "2026-01-06", recurrence: { freq: "weekly", interval: 2 } })];
    const outWeekly = expandRecurringEvents(weekly, "2026-09-01", "2026-09-30");
    expect(outWeekly.map((e) => e.date)).toEqual(["2026-09-01", "2026-09-15", "2026-09-29"]);
  });

  it("emits nothing for a series that starts after the range or ended before it", () => {
    const later = [ev({ id: "a", date: "2026-10-01", recurrence: { freq: "weekly", interval: 1 } })];
    expect(expandRecurringEvents(later, "2026-09-01", "2026-09-30")).toEqual([]);

    const ended = [
      ev({
        id: "b",
        date: "2026-01-01",
        recurrence: { freq: "daily", interval: 1, until: "2026-02-01" },
      }),
    ];
    expect(expandRecurringEvents(ended, "2026-09-01", "2026-09-30")).toEqual([]);
  });

  it("supports a monthly interval greater than one", () => {
    const events = [
      ev({ id: "a", date: "2026-01-15", recurrence: { freq: "monthly", interval: 2 } }),
    ];
    const out = expandRecurringEvents(events, "2026-01-01", "2026-12-31");
    expect(out.map((e) => e.date)).toEqual([
      "2026-01-15",
      "2026-03-15",
      "2026-05-15",
      "2026-07-15",
      "2026-09-15",
      "2026-11-15",
    ]);
  });

  it("treats a zero interval as one and ignores endDate on recurring events", () => {
    const events = [
      ev({
        id: "a",
        date: "2026-09-01",
        endDate: "2026-09-03",
        recurrence: { freq: "daily", interval: 0 },
      }),
    ];
    const out = expandRecurringEvents(events, "2026-09-01", "2026-09-03");
    expect(out.map((e) => e.date)).toEqual(["2026-09-01", "2026-09-02", "2026-09-03"]);
  });
});

describe("todayISODate", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("formats the local date as YYYY-MM-DD", () => {
    vi.setSystemTime(new Date(2026, 8, 2, 13, 0, 0));
    expect(todayISODate()).toBe("2026-09-02");
  });
});

describe("scheduleEventKind", () => {
  it("classifies todo-linked, note, and plain events, with todoId taking precedence", () => {
    expect(scheduleEventKind({ todoId: "t1", isNoteEvent: true })).toBe("todo");
    expect(scheduleEventKind({ isNoteEvent: true })).toBe("note");
    expect(scheduleEventKind({})).toBe("event");
  });
});

describe("isRecurringClassEvent", () => {
  it("is true only for recurring events in the school category", () => {
    const recurrence = { freq: "weekly" as const, interval: 1 };
    expect(isRecurringClassEvent({ category: "school", recurrence })).toBe(true);
    expect(isRecurringClassEvent({ category: "school" })).toBe(false);
    expect(isRecurringClassEvent({ category: "house", recurrence })).toBe(false);
  });
});

describe("formatEventDate", () => {
  it("formats a YYYY-MM-DD string as the same calendar day, ignoring the timezone", () => {
    const out = formatEventDate("2026-03-05");
    expect(out).toBe(
      new Date(2026, 2, 5).toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
    );
    expect(out).toContain("5");
  });
});

describe("formatEventTime", () => {
  it("formats an HH:MM string as a locale time without the date", () => {
    const out = formatEventTime("14:05");
    expect(out).toBe(
      new Date(2000, 0, 1, 14, 5).toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      }),
    );
    expect(out).toContain("05");
  });
});

describe("formatHour", () => {
  it("labels midnight and noon as 12", () => {
    expect(formatHour(0)).toBe("12 AM");
    expect(formatHour(12)).toBe("12 PM");
  });

  it("uses AM before noon and PM from noon", () => {
    expect(formatHour(1)).toBe("1 AM");
    expect(formatHour(11)).toBe("11 AM");
    expect(formatHour(13)).toBe("1 PM");
    expect(formatHour(23)).toBe("11 PM");
  });
});
