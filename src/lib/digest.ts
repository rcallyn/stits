import { formatEventTime, ScheduleEvent } from "@/lib/schedule";
import { isOverdue, Todo } from "@/lib/todos";

export const DIGEST_MAX_EVENTS = 10;
export const DIGEST_MAX_TODOS = 8;

/**
 * Builds the body of the morning push notification: a quote, today's events
 * (already sorted) and the todos due today or overdue (already sorted).
 */
export function formatDigest(
  quote: { text: string; author: string },
  todayEvents: Pick<ScheduleEvent, "time" | "title">[],
  dueTodos: Pick<Todo, "title" | "dueDate" | "done">[]
): string {
  const lines: string[] = [`"${quote.text}" — ${quote.author}`, ""];
  if (todayEvents.length === 0) {
    lines.push("No events today.");
  } else {
    for (const event of todayEvents.slice(0, DIGEST_MAX_EVENTS)) {
      lines.push(event.time ? `${formatEventTime(event.time)} ${event.title}` : `All day: ${event.title}`);
    }
    if (todayEvents.length > DIGEST_MAX_EVENTS) lines.push(`+${todayEvents.length - DIGEST_MAX_EVENTS} more`);
  }

  if (dueTodos.length > 0) {
    lines.push("");
    lines.push("Todos:");
    for (const todo of dueTodos.slice(0, DIGEST_MAX_TODOS)) {
      const overdue = isOverdue(todo);
      lines.push(`${overdue ? "⚠ " : ""}${todo.title}${overdue ? " (overdue)" : ""}`);
    }
    if (dueTodos.length > DIGEST_MAX_TODOS) lines.push(`+${dueTodos.length - DIGEST_MAX_TODOS} more`);
  }

  return lines.join("\n");
}
