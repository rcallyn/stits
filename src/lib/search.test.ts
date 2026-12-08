import { describe, expect, it } from "vitest";
import { formatEventDate } from "@/lib/schedule";
import { MAX_RESULTS_PER_KIND, searchItems } from "@/lib/search";

const todos = [
  { id: "t1", title: "Buy Milk", dueDate: "2026-03-05" },
  { id: "t2", title: "Call mom" },
  { id: "t3", title: "milkshake recipe" },
];
const events = [
  { id: "e1", title: "Dentist", date: "2026-03-06" },
  { id: "e2", title: "Milk delivery", date: "2026-03-07" },
];

describe("searchItems", () => {
  it("returns nothing for a blank or whitespace query", () => {
    expect(searchItems(todos, events, "")).toEqual([]);
    expect(searchItems(todos, events, "   ")).toEqual([]);
  });

  it("matches case-insensitively and trims the query", () => {
    const results = searchItems(todos, events, "  MILK ");
    expect(results.map((r) => r.id)).toEqual(["t1", "t3", "e2"]);
  });

  it("lists todos before events and sets sub/date fields", () => {
    const [todo, , event] = searchItems(todos, events, "milk");
    expect(todo).toEqual({
      kind: "todo",
      id: "t1",
      title: "Buy Milk",
      sub: `Due ${formatEventDate("2026-03-05")}`,
    });
    expect(event).toEqual({
      kind: "event",
      id: "e2",
      title: "Milk delivery",
      sub: formatEventDate("2026-03-07"),
      date: "2026-03-07",
    });
  });

  it("leaves sub undefined for undated todos", () => {
    expect(searchItems(todos, [], "mom")[0].sub).toBeUndefined();
  });

  it("caps each kind separately", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, title: `item ${i}`, date: "2026-03-01" }));
    const manyTodos = many.map(({ id, title }) => ({ id, title }));
    const results = searchItems(manyTodos, many, "item");
    expect(results.filter((r) => r.kind === "todo")).toHaveLength(MAX_RESULTS_PER_KIND);
    expect(results.filter((r) => r.kind === "event")).toHaveLength(MAX_RESULTS_PER_KIND);
  });

  it("returns nothing when no title matches", () => {
    expect(searchItems(todos, events, "zzz")).toEqual([]);
  });
});
