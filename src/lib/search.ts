import { formatEventDate, type ScheduleEvent } from "@/lib/schedule";
import type { Todo } from "@/lib/todos";

export type SearchResult = {
  kind: "todo" | "event";
  id: string;
  title: string;
  sub?: string;
  date?: string;
};

export const MAX_RESULTS_PER_KIND = 6;

/**
 * Case-insensitive substring search over todo and event titles. Returns up to
 * MAX_RESULTS_PER_KIND todos followed by up to MAX_RESULTS_PER_KIND events, in
 * input order. A blank query matches nothing.
 */
export function searchItems(
  todos: Pick<Todo, "id" | "title" | "dueDate">[],
  events: Pick<ScheduleEvent, "id" | "title" | "date">[],
  query: string
): SearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const todoResults: SearchResult[] = todos
    .filter((t) => t.title.toLowerCase().includes(q))
    .slice(0, MAX_RESULTS_PER_KIND)
    .map((t) => ({
      kind: "todo",
      id: t.id,
      title: t.title,
      sub: t.dueDate ? `Due ${formatEventDate(t.dueDate)}` : undefined,
    }));
  const eventResults: SearchResult[] = events
    .filter((e) => e.title.toLowerCase().includes(q))
    .slice(0, MAX_RESULTS_PER_KIND)
    .map((e) => ({ kind: "event", id: e.id, title: e.title, sub: formatEventDate(e.date), date: e.date }));

  return [...todoResults, ...eventResults];
}
