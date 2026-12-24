import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A tagged-template stand-in for postgres.js: every call is recorded with its
// SQL text and values, and returns the next queued result.
const { sqlMock, txMock, queue, parseIcsMock } = vi.hoisted(() => ({
  sqlMock: vi.fn<(text: string, values: unknown[]) => void>(),
  txMock: vi.fn<(text: string, values: unknown[]) => void>(),
  queue: [] as unknown[][],
  parseIcsMock: vi.fn(),
}));

vi.mock("@/lib/db", () => {
  const run = (mock: typeof sqlMock) =>
    (strings: TemplateStringsArray, ...values: unknown[]) => {
      mock(strings.join("?").replace(/\s+/g, " ").trim(), values);
      return Promise.resolve(queue.shift() ?? []);
    };
  const tx = Object.assign(run(txMock), { __tx: true });
  const sql = Object.assign(run(sqlMock), {
    begin: async (cb: (t: typeof tx) => Promise<void>) => cb(tx),
  });
  return { sql };
});
vi.mock("@/lib/ics", () => ({ parseIcs: parseIcsMock }));

import { CanvasSyncError, runCanvasSync, todayInZone } from "@/lib/canvasSync";

const FEED = "https://school.instructure.com/feeds/calendars/user_x.ics";

function stubFeed() {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("BEGIN:VCALENDAR\nEND:VCALENDAR")));
}

beforeEach(() => {
  queue.length = 0;
  sqlMock.mockClear();
  txMock.mockClear();
  parseIcsMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("runCanvasSync", () => {
  it("rejects a non-Canvas feed URL before touching the database", async () => {
    await expect(runCanvasSync("u1", "https://evil.example.com/feed.ics")).rejects.toBeInstanceOf(CanvasSyncError);
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("returns null without fetching when no feed URL is saved", async () => {
    stubFeed();
    queue.push([]); // settings lookup: no row
    expect(await runCanvasSync("u1")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    expect(txMock).not.toHaveBeenCalled();
  });

  it("treats a blank saved URL as not configured", async () => {
    queue.push([{ canvas_feed_url: "   ", canvas_dept_labels: null }]);
    expect(await runCanvasSync("u1")).toBeNull();
  });

  it("saves a given feed URL (trimmed) before reading settings", async () => {
    queue.push([], []); // upsert, settings lookup
    await runCanvasSync("u1", `  ${FEED}  `);
    expect(sqlMock.mock.calls[0][0]).toContain("insert into settings");
    expect(sqlMock.mock.calls[0][1]).toEqual(["u1", FEED]);
  });

  it("creates a todo and linked event for a new upcoming assignment and reports counts", async () => {
    stubFeed();
    const due = "2999-01-02";
    parseIcsMock.mockReturnValue([
      { kind: "todo", canvasId: "a1", title: "HW 1", dueAtISO: due },
      { kind: "event", title: "Lecture" },
    ]);
    queue.push(
      [{ canvas_feed_url: FEED, canvas_dept_labels: null }], // settings
      [], // todos
      [], // events
      [], // dismissed
      [{ id: "new-todo" }] // insert todos returning id
    );

    expect(await runCanvasSync("u1")).toEqual({ added: 1, updated: 0, removed: 0 });

    const statements = txMock.mock.calls.map((c) => c[0] as string);
    expect(statements[0]).toContain("insert into todos");
    expect(txMock.mock.calls[0][1]).toEqual(["u1", "HW 1", due, "a1"]);
    expect(statements[1]).toContain("insert into schedule_events");
    expect(txMock.mock.calls[1][1]).toEqual(["u1", "HW 1", due, "new-todo", "a1"]);
    expect(statements.at(-1)).toContain("canvas_last_synced_at");
  });

  it("skips the calendar entry when the user dismissed it", async () => {
    stubFeed();
    parseIcsMock.mockReturnValue([{ kind: "todo", canvasId: "a1", title: "HW 1", dueAtISO: "2999-01-02" }]);
    queue.push(
      [{ canvas_feed_url: FEED, canvas_dept_labels: null }],
      [],
      [],
      [{ canvas_id: "a1", scope: "event" }],
      [{ id: "new-todo" }]
    );

    expect(await runCanvasSync("u1")).toEqual({ added: 1, updated: 0, removed: 0 });
    expect(txMock.mock.calls.filter((c) => (c[0] as string).includes("insert into schedule_events"))).toHaveLength(0);
  });

  it("removes an open synced todo that vanished from the feed", async () => {
    stubFeed();
    parseIcsMock.mockReturnValue([]);
    const dueDate = todayInZone();
    queue.push(
      [{ canvas_feed_url: FEED, canvas_dept_labels: null }],
      [{ id: "t1", canvasId: "gone", title: "Old", dueDate, done: false }],
      [],
      []
    );

    expect(await runCanvasSync("u1")).toEqual({ added: 0, updated: 0, removed: 1 });
    const del = txMock.mock.calls.find((c) => (c[0] as string).startsWith("delete from todos"));
    expect(del?.[1][0]).toBe("u1");
  });
});
