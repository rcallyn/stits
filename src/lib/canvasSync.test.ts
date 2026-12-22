import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CanvasAssignment,
  CanvasSyncError,
  checkFeedUrl,
  fetchFeedText,
  isoToDateInZone,
  LinkedEvent,
  planCanvasSync,
  shortenCourseTag,
  SyncedTodo,
  todayInZone,
} from "@/lib/canvasSync";

const TODAY = "2026-10-11";

function plan(overrides: {
  assignments?: CanvasAssignment[];
  todos?: SyncedTodo[];
  events?: LinkedEvent[];
  dismissedTodos?: string[];
  dismissedEvents?: string[];
}) {
  return planCanvasSync({
    assignments: overrides.assignments ?? [],
    todos: overrides.todos ?? [],
    events: overrides.events ?? [],
    dismissedTodos: new Set(overrides.dismissedTodos ?? []),
    dismissedEvents: new Set(overrides.dismissedEvents ?? []),
    today: TODAY,
  });
}

const hw1: CanvasAssignment = { canvasId: "event-assignment-1", title: "HW 1", dueDate: "2026-10-14" };
const hw1Todo: SyncedTodo = { id: "t1", canvasId: hw1.canvasId, title: "HW 1", dueDate: "2026-10-14", done: false };

describe("planCanvasSync", () => {
  it("creates a todo for a new upcoming assignment", () => {
    expect(plan({ assignments: [hw1] }).createTodos).toEqual([hw1]);
  });

  it("skips a new assignment that's already past due", () => {
    const old = { ...hw1, dueDate: "2026-10-10" };
    expect(plan({ assignments: [old] }).createTodos).toEqual([]);
  });

  it("does not re-add an assignment the user deleted", () => {
    expect(plan({ assignments: [hw1], dismissedTodos: [hw1.canvasId] }).createTodos).toEqual([]);
  });

  it("only updates an existing todo when Canvas changed it", () => {
    const events: LinkedEvent[] = [{ id: "e1", todoId: "t1", canvasId: hw1.canvasId, title: "HW 1", date: "2026-10-14" }];
    expect(plan({ assignments: [hw1], todos: [hw1Todo], events }).updateTodos).toEqual([]);

    const moved = { ...hw1, dueDate: "2026-10-16" };
    const result = plan({ assignments: [moved], todos: [hw1Todo], events });
    expect(result.updateTodos).toEqual([{ id: "t1", title: "HW 1", dueDate: "2026-10-16" }]);
    expect(result.updateEvents).toEqual([{ id: "e1", title: "HW 1", date: "2026-10-16" }]);
  });

  it("adds a missing calendar entry unless the user deleted it", () => {
    expect(plan({ assignments: [hw1], todos: [hw1Todo] }).createEvents).toEqual([
      { todoId: "t1", canvasId: hw1.canvasId, title: "HW 1", date: "2026-10-14" },
    ]);
    expect(
      plan({ assignments: [hw1], todos: [hw1Todo], dismissedEvents: [hw1.canvasId] }).createEvents
    ).toEqual([]);
  });

  it("doesn't backfill calendar entries for past-due assignments", () => {
    const past = { ...hw1, dueDate: "2026-10-01" };
    const todo = { ...hw1Todo, dueDate: "2026-10-01" };
    expect(plan({ assignments: [past], todos: [todo] }).createEvents).toEqual([]);
  });

  it("leaves a hand-scheduled calendar entry alone", () => {
    const events: LinkedEvent[] = [{ id: "e9", todoId: "t1", canvasId: null, title: "HW 1", date: "2026-10-12" }];
    const result = plan({ assignments: [{ ...hw1, title: "HW 1 (revised)" }], todos: [hw1Todo], events });
    expect(result.createEvents).toEqual([]);
    expect(result.updateEvents).toEqual([]);
  });

  it("removes open todos that vanished from the feed, but keeps completed ones", () => {
    const done = { ...hw1Todo, id: "t2", canvasId: "event-assignment-2", done: true };
    const result = plan({ assignments: [], todos: [hw1Todo, done] });
    expect(result.deleteTodoIds).toEqual(["t1"]);
  });

  it("doesn't remove todos due outside the sync window", () => {
    const old = { ...hw1Todo, dueDate: "2026-08-01" };
    expect(plan({ assignments: [], todos: [old] }).deleteTodoIds).toEqual([]);
  });

  it("treats the sync window edges as inclusive when removing vanished todos", () => {
    // TODAY is 2026-10-11: window is 14 days back (09-27) to 120 days forward (02-08).
    const atStart = { ...hw1Todo, id: "a", canvasId: "c-a", dueDate: "2026-09-27" };
    const beforeStart = { ...hw1Todo, id: "b", canvasId: "c-b", dueDate: "2026-09-26" };
    const atEnd = { ...hw1Todo, id: "c", canvasId: "c-c", dueDate: "2027-02-08" };
    const afterEnd = { ...hw1Todo, id: "d", canvasId: "c-d", dueDate: "2027-02-09" };
    const result = plan({ assignments: [], todos: [atStart, beforeStart, atEnd, afterEnd] });
    expect(result.deleteTodoIds).toEqual(["a", "c"]);
  });

  it("removes a vanished open todo that has no due date", () => {
    const undated = { ...hw1Todo, dueDate: null };
    expect(plan({ assignments: [], todos: [undated] }).deleteTodoIds).toEqual(["t1"]);
  });

  it("updates a todo whose title alone changed", () => {
    const renamed = { ...hw1, title: "HW 1 (revised)" };
    const events: LinkedEvent[] = [{ id: "e1", todoId: "t1", canvasId: hw1.canvasId, title: "HW 1", date: "2026-10-14" }];
    const result = plan({ assignments: [renamed], todos: [hw1Todo], events });
    expect(result.updateTodos).toEqual([{ id: "t1", title: "HW 1 (revised)", dueDate: "2026-10-14" }]);
    expect(result.updateEvents).toEqual([{ id: "e1", title: "HW 1 (revised)", date: "2026-10-14" }]);
  });
});

describe("isoToDateInZone", () => {
  it("converts a UTC instant to the Eastern date", () => {
    // 11:59pm ET on Oct 14 is 03:59 UTC on Oct 15.
    expect(isoToDateInZone("2026-10-15T03:59:00Z")).toBe("2026-10-14");
    expect(isoToDateInZone("2026-10-14T23:59:00Z")).toBe("2026-10-14");
  });

  it("passes a plain date through", () => {
    expect(isoToDateInZone("2026-10-14")).toBe("2026-10-14");
  });
});

describe("shortenCourseTag", () => {
  it("takes the course from the SIS id, even when cross-listed", () => {
    expect(
      shortenCourseTag(
        "Quiz 04 [MATH/STAT 418, Section 001: Prob and Stoc Proc. FA26 (22681--UP---P-STAT----418-------001-)]"
      )
    ).toBe("Quiz 04 [STAT 418]");
    expect(
      shortenCourseTag("P2 [CMPSC 311 - Fall 2026: Intro Sys Progmg (22681--UP---P-CMPSC---311-------002-)]")
    ).toBe("P2 [CMPSC 311]");
  });

  it("falls back to the first course code in the name", () => {
    expect(shortenCourseTag("hw4 [CMPEN/EE 362: Communication Networks]")).toBe("hw4 [CMPEN 362]");
    expect(shortenCourseTag("HW 5 [Section Merge: EE310_AllSections_Fall2026]")).toBe("HW 5 [EE 310]");
  });

  it("leaves a title alone when there's no recognisable course code", () => {
    expect(shortenCourseTag("Reading [Fall 2026 Seminar]")).toBe("Reading [Fall 2026 Seminar]");
    expect(shortenCourseTag("HW 1")).toBe("HW 1");
  });

  it("uses the user's own spelling for a department", () => {
    const labels = { CMPSC: "CMPSCI" };
    expect(
      shortenCourseTag("P2 [CMPSC 311 - Fall 2026: Intro Sys Progmg (22681--UP---P-CMPSC---311-------002-)]", labels)
    ).toBe("P2 [CMPSCI 311]");
    expect(shortenCourseTag("hw4 [CMPEN/EE 362: Communication Networks]", labels)).toBe("hw4 [CMPEN 362]");
    expect(shortenCourseTag("P2 [CMPSCI 311]", labels)).toBe("P2 [CMPSCI 311]");
  });

  it("is a no-op on an already shortened title", () => {
    expect(shortenCourseTag("HW 5 [EE 310]")).toBe("HW 5 [EE 310]");
  });
});

describe("todayInZone", () => {
  afterEach(() => vi.useRealTimers());

  it("returns the date in the given zone, which can differ from UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-12T02:30:00Z"));
    expect(todayInZone("UTC")).toBe("2026-10-12");
    expect(todayInZone("America/Los_Angeles")).toBe("2026-10-11");
    expect(todayInZone("Pacific/Auckland")).toBe("2026-10-12");
  });
});

describe("checkFeedUrl", () => {
  it("accepts https instructure.com feeds, including subdomains", () => {
    expect(checkFeedUrl("https://school.instructure.com/feeds/calendars/user_x.ics").hostname).toBe(
      "school.instructure.com"
    );
    expect(checkFeedUrl("https://instructure.com/feed.ics").hostname).toBe("instructure.com");
  });

  it("trims whitespace and ignores hostname case", () => {
    expect(checkFeedUrl("  https://School.Instructure.COM/feed.ics \n").hostname).toBe("school.instructure.com");
  });

  it("rejects unparseable input with a 400", () => {
    try {
      checkFeedUrl("not a url");
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(CanvasSyncError);
      expect((e as CanvasSyncError).status).toBe(400);
    }
  });

  it.each([
    "http://school.instructure.com/feed.ics",
    "https://evil.com/feed.ics",
    "https://instructure.com.evil.com/feed.ics",
    "https://notinstructure.com/feed.ics",
    "https://school.instructure.com@evil.com/feed.ics",
    "https://169.254.169.254/latest/meta-data",
    "https://localhost/feed.ics",
    "file:///etc/passwd",
  ])("rejects %s", (raw) => {
    expect(() => checkFeedUrl(raw)).toThrow(CanvasSyncError);
  });
});

describe("fetchFeedText", () => {
  const FEED = "https://school.instructure.com/feeds/calendars/user_x.ics";
  const ICS = "BEGIN:VCALENDAR\nEND:VCALENDAR";

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubFetch(...responses: Response[]) {
    const fetchMock = vi.fn();
    for (const r of responses) fetchMock.mockResolvedValueOnce(r);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  function redirect(location: string) {
    return new Response(null, { status: 302, headers: { location } });
  }

  async function failure(promise: Promise<unknown>) {
    try {
      await promise;
    } catch (e) {
      return e as CanvasSyncError;
    }
    throw new Error("expected a rejection");
  }

  it("returns the calendar text without letting fetch follow redirects itself", async () => {
    const fetchMock = stubFetch(new Response(ICS));
    await expect(fetchFeedText(FEED)).resolves.toBe(ICS);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });

  it("follows a relative redirect within the allowlist", async () => {
    const fetchMock = stubFetch(redirect("/other.ics"), new Response(ICS));
    await expect(fetchFeedText(FEED)).resolves.toBe(ICS);
    expect(String(fetchMock.mock.calls[1][0])).toBe("https://school.instructure.com/other.ics");
  });

  it("rejects a redirect to a host outside the allowlist without fetching it", async () => {
    const fetchMock = stubFetch(redirect("https://evil.com/feed.ics"));
    const err = await failure(fetchFeedText(FEED));
    expect(err).toBeInstanceOf(CanvasSyncError);
    expect(err.status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("gives up after too many redirects", async () => {
    stubFetch(...Array.from({ length: 10 }, () => redirect("/again.ics")));
    const err = await failure(fetchFeedText(FEED));
    expect(err.status).toBe(502);
    expect(err.message).toMatch(/redirected too many times/);
  });

  it("reports an unreachable feed, an error status and a non-calendar body as 502s", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    expect((await failure(fetchFeedText(FEED))).message).toMatch(/Couldn't reach/);

    stubFetch(new Response("nope", { status: 404 }));
    expect((await failure(fetchFeedText(FEED))).message).toMatch(/\(404\)/);

    stubFetch(new Response("<html></html>"));
    const err = await failure(fetchFeedText(FEED));
    expect(err.status).toBe(502);
    expect(err.message).toMatch(/didn't return a calendar/);
  });
});
