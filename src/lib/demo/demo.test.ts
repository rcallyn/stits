import { describe, expect, it } from "vitest";
import { buildDemoData, DEMO_CATEGORY_LABELS, DEMO_SETTINGS } from "@/lib/demo/demoData";
import { handleDemoRequest } from "@/lib/demo/demoApi";
import { parseQuickAddOffline } from "@/lib/demo/demoQuickAdd";
import { expandRecurringEvents } from "@/lib/schedule";
import { weekDates } from "@/lib/monthGrid";
import { CATEGORY_LIST } from "@/lib/categories";
import { dateSchema, timeSchema } from "@/lib/schemas";

// 2026-10-21 is a Wednesday.
const TODAY = "2026-10-21";

describe("buildDemoData", () => {
  const data = buildDemoData(TODAY);

  it("fills the current week with classes and extracurriculars", () => {
    const week = weekDates(TODAY);
    const occurrences = expandRecurringEvents(data.events, week[0], week[6]);
    const titles = new Set(occurrences.map((e) => e.title));
    expect(titles).toContain("CS 121 Lecture");
    expect(titles).toContain("Club soccer practice");
    expect(titles).toContain("Library front desk shift");
    expect(occurrences.filter((e) => e.title === "CS 121 Lecture")).toHaveLength(3);
  });

  it("links every event's todoId to a todo", () => {
    const ids = new Set(data.todos.map((t) => t.id));
    for (const event of data.events) {
      if (event.todoId) expect(ids).toContain(event.todoId);
    }
  });

  it("gives every todo and event a unique id", () => {
    const ids = [...data.todos, ...data.events].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("uses valid dates and times that the real schemas accept", () => {
    for (const event of data.events) {
      expect(dateSchema.safeParse(event.date).success).toBe(true);
      expect(timeSchema.safeParse(event.time).success).toBe(true);
      if (event.endTime) expect(timeSchema.safeParse(event.endTime).success).toBe(true);
      if (event.endTime && event.time) expect(event.endTime > event.time).toBe(true);
    }
  });

  it("orders and labels exactly the app's categories", () => {
    const keys = CATEGORY_LIST.map(([key]) => key).sort();
    expect([...DEMO_SETTINGS.categoryOrder].sort()).toEqual(keys);
    expect(Object.keys(DEMO_CATEGORY_LABELS).sort()).toEqual(keys);
  });

  it("labels every category with an everyday name", () => {
    const labels = Object.values(data.settings.categoryLabels);
    expect(labels).toEqual(Object.values(DEMO_CATEGORY_LABELS));
    for (const hidden of ["Rush", "Lloyd", "House Management"]) expect(labels).not.toContain(hidden);
  });
});

describe("handleDemoRequest", () => {
  it("creates, patches, and deletes todos, cascading to linked events", () => {
    const state = buildDemoData(TODAY);
    const created = handleDemoRequest(state, "POST", "/api/todos", { title: "Buy stamps", category: "house" });
    const { todo } = created.body as { todo: { id: string } };
    expect(state.todos.find((t) => t.id === todo.id)).toMatchObject({ title: "Buy stamps", done: false });

    handleDemoRequest(state, "POST", "/api/events", { title: "Buy stamps", date: TODAY, todoId: todo.id });
    expect(state.events.some((e) => e.todoId === todo.id)).toBe(true);

    handleDemoRequest(state, "PATCH", `/api/todos/${todo.id}`, { done: true, priority: null });
    expect(state.todos.find((t) => t.id === todo.id)).toMatchObject({ done: true });

    handleDemoRequest(state, "DELETE", `/api/todos/${todo.id}`, undefined);
    expect(state.todos.some((t) => t.id === todo.id)).toBe(false);
    expect(state.events.some((e) => e.todoId === todo.id)).toBe(false);
  });

  it("resolves a recurring occurrence id to its series", () => {
    const state = buildDemoData(TODAY);
    const series = state.events.find((e) => e.recurrence)!;
    handleDemoRequest(state, "PATCH", `/api/events/${series.id}::${TODAY}`, { title: "Renamed" });
    expect(state.events.find((e) => e.id === series.id)?.title).toBe("Renamed");
  });

  it("rejects invalid bodies with the real schemas", () => {
    const state = buildDemoData(TODAY);
    expect(handleDemoRequest(state, "POST", "/api/todos", { title: "" }).status).toBe(400);
    expect(handleDemoRequest(state, "POST", "/api/todos", { title: "x", category: "nope" }).status).toBe(400);
  });

  it("keeps account, Canvas, and admin changes off", () => {
    const state = buildDemoData(TODAY);
    expect(handleDemoRequest(state, "POST", "/api/canvas-sync", { feedUrl: "x" }).status).toBe(403);
    expect(handleDemoRequest(state, "POST", "/api/account/password", {}).status).toBe(403);
    expect(handleDemoRequest(state, "GET", "/api/admin/users", undefined).status).toBe(403);
  });
});

describe("parseQuickAddOffline", () => {
  it("makes an event when there's a time", () => {
    expect(parseQuickAddOffline("Dentist tomorrow at 3pm", TODAY)).toEqual({
      kind: "event",
      title: "Dentist",
      date: "2026-10-22",
      time: "15:00",
    });
  });

  it("reads a time range", () => {
    expect(parseQuickAddOffline("coffee with Sam friday 10-11am", TODAY)).toEqual({
      kind: "event",
      title: "Coffee with Sam",
      date: "2026-10-23",
      time: "10:00",
      endTime: "11:00",
    });
  });

  it("makes a todo with a due date when there's no time", () => {
    expect(parseQuickAddOffline("lab report due Friday", TODAY)).toEqual({
      kind: "todo",
      title: "Lab report",
      dueDate: "2026-10-23",
    });
    expect(parseQuickAddOffline("essay due next wednesday", TODAY)).toMatchObject({ dueDate: "2026-10-28" });
    expect(parseQuickAddOffline("call grandma", TODAY)).toEqual({ kind: "todo", title: "Call grandma" });
  });

  it("returns null for text with nothing left to title", () => {
    expect(parseQuickAddOffline("tomorrow", TODAY)).toBeNull();
  });

  it("reads relative offsets and numeric dates", () => {
    expect(parseQuickAddOffline("project in 2 weeks", TODAY)).toEqual({ kind: "todo", title: "Project", dueDate: "2026-11-04" });
    expect(parseQuickAddOffline("pay rent 10/31", TODAY)).toMatchObject({ dueDate: "2026-10-31" });
    expect(parseQuickAddOffline("renew passport 1/5", TODAY)).toMatchObject({ dueDate: "2027-01-05" });
  });

  it("handles noon, 12am/12pm and 24-hour times", () => {
    expect(parseQuickAddOffline("lunch at noon", TODAY)).toMatchObject({ kind: "event", date: TODAY, time: "12:00" });
    expect(parseQuickAddOffline("call at 12am", TODAY)).toMatchObject({ time: "00:00" });
    expect(parseQuickAddOffline("call at 12pm", TODAY)).toMatchObject({ time: "12:00" });
    expect(parseQuickAddOffline("standup at 14:30", TODAY)).toMatchObject({ time: "14:30" });
  });

  it("treats today's weekday name as next week and reads today/tonight", () => {
    expect(parseQuickAddOffline("quiz wednesday", TODAY)).toMatchObject({ dueDate: "2026-10-28" });
    expect(parseQuickAddOffline("quiz next friday", TODAY)).toMatchObject({ dueDate: "2026-10-30" });
    expect(parseQuickAddOffline("finish essay today", TODAY)).toEqual({ kind: "todo", title: "Finish essay", dueDate: TODAY });
    expect(parseQuickAddOffline("movie tonight at 8pm", TODAY)).toMatchObject({ kind: "event", date: TODAY, time: "20:00" });
  });

  it("uses the end meridiem for a range without one on the start, and rolls past dates to next year", () => {
    expect(parseQuickAddOffline("study 10-11am", TODAY)).toMatchObject({ time: "10:00", endTime: "11:00" });
    expect(parseQuickAddOffline("dinner 11pm-1am", TODAY)).toMatchObject({ time: "23:00", endTime: "01:00" });
    expect(parseQuickAddOffline("party 10/20", TODAY)).toMatchObject({ dueDate: "2027-10-20" });
  });

  it("ignores an impossible 24-hour time", () => {
    expect(parseQuickAddOffline("thing at 25:00", TODAY)).toMatchObject({ kind: "todo" });
  });
});
