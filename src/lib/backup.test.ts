import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyBackup,
  buildLocalStorageBackup,
  buildServerBackup,
  downloadBackup,
  importLocalStorageBackup,
  isBackupData,
  type BackupData,
} from "@/lib/backup";
import { REPLACE_CONFIRMATION } from "@/lib/schemas";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubStorage(items: Record<string, string>) {
  vi.stubGlobal("window", {
    localStorage: { getItem: (key: string) => items[key] ?? null },
    location: { reload: vi.fn() },
  });
}

describe("isBackupData", () => {
  it("accepts objects with todos and scheduleEvents arrays", () => {
    expect(isBackupData({ todos: [], scheduleEvents: [] })).toBe(true);
  });

  it("rejects non-objects and missing or non-array fields", () => {
    expect(isBackupData(null)).toBe(false);
    expect(isBackupData("backup")).toBe(false);
    expect(isBackupData({ todos: [] })).toBe(false);
    expect(isBackupData({ todos: {}, scheduleEvents: [] })).toBe(false);
  });
});

describe("buildLocalStorageBackup", () => {
  it("reads each localStorage key", () => {
    stubStorage({
      "stits:todos": JSON.stringify([{ id: "t1" }]),
      "stits:category-order": JSON.stringify(["a", "b"]),
    });
    const backup = buildLocalStorageBackup();
    expect(backup.version).toBe(1);
    expect(backup.todos).toEqual([{ id: "t1" }]);
    expect(backup.categoryOrder).toEqual(["a", "b"]);
  });

  it("falls back to empty values for missing keys", () => {
    stubStorage({});
    const backup = buildLocalStorageBackup();
    expect(backup.todos).toEqual([]);
    expect(backup.scheduleEvents).toEqual([]);
    expect(backup.categoryColors).toEqual({});
    expect(backup.categoryLabels).toEqual({});
  });

  it("falls back when a value is not valid JSON", () => {
    stubStorage({ "stits:todos": "{not json" });
    expect(buildLocalStorageBackup().todos).toEqual([]);
  });
});

describe("applyBackup", () => {
  const data: BackupData = {
    version: 1,
    exportedAt: "2026-01-01T00:00:00.000Z",
    todos: [],
    scheduleEvents: [],
    categoryColors: {},
    categoryLabels: {},
    categoryOrder: [],
  };

  it("posts a replace request with the confirmation string, then reloads", async () => {
    stubStorage({});
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    await applyBackup(data);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/migrate");
    expect(JSON.parse(init.body)).toMatchObject({ replace: true, confirm: REPLACE_CONFIRMATION });
    expect(window.location.reload).toHaveBeenCalled();
  });

  it("throws the server's error message and does not reload", async () => {
    stubStorage({});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "Nope" }) }),
    );
    await expect(applyBackup(data)).rejects.toThrow("Nope");
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it("uses a generic message when the error body is not JSON", async () => {
    stubStorage({});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => {
          throw new Error("bad json");
        },
      }),
    );
    await expect(applyBackup(data)).rejects.toThrow("Import failed.");
  });
});

describe("buildServerBackup", () => {
  function stubFetch(responses: Record<string, unknown>) {
    const fetchMock = vi.fn(async (url: string) => ({ json: async () => responses[url] }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("collects todos, events and settings from the API", async () => {
    const fetchMock = stubFetch({
      "/api/todos": { todos: [{ id: "t1" }] },
      "/api/events": { events: [{ id: "e1" }] },
      "/api/settings": {
        categoryColors: { school: "blue" },
        categoryLabels: { school: "Uni" },
        categoryOrder: ["school"],
      },
    });
    const backup = await buildServerBackup();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(backup.version).toBe(1);
    expect(Number.isNaN(Date.parse(backup.exportedAt))).toBe(false);
    expect(backup.todos).toEqual([{ id: "t1" }]);
    expect(backup.scheduleEvents).toEqual([{ id: "e1" }]);
    expect(backup.categoryColors).toEqual({ school: "blue" });
    expect(backup.categoryLabels).toEqual({ school: "Uni" });
    expect(backup.categoryOrder).toEqual(["school"]);
  });

  it("falls back to empty values when fields are missing", async () => {
    stubFetch({ "/api/todos": {}, "/api/events": {}, "/api/settings": {} });
    const backup = await buildServerBackup();
    expect(backup.todos).toEqual([]);
    expect(backup.scheduleEvents).toEqual([]);
    expect(backup.categoryColors).toEqual({});
    expect(backup.categoryLabels).toEqual({});
    expect(backup.categoryOrder).toEqual([]);
  });
});

describe("downloadBackup", () => {
  it("saves the server data as a dated, pretty-printed JSON file", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-04T12:00:00Z"));
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => ({
          json: async () => (url === "/api/todos" ? { todos: [{ id: "t1" }] } : {}),
        })),
      );
      const anchor = { href: "", download: "", click: vi.fn() };
      vi.stubGlobal("document", { createElement: vi.fn(() => anchor) });
      let blob: Blob | undefined;
      const createObjectURL = vi.fn((b: Blob) => {
        blob = b;
        return "blob:backup";
      });
      const revokeObjectURL = vi.fn();
      vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });

      await downloadBackup();

      expect(anchor.download).toBe("stits-backup-2026-03-04.json");
      expect(anchor.href).toBe("blob:backup");
      expect(anchor.click).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:backup");
      expect(blob?.type).toBe("application/json");
      const text = await blob!.text();
      expect(text).toContain("\n  ");
      expect(JSON.parse(text).todos).toEqual([{ id: "t1" }]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("importLocalStorageBackup", () => {
  it("posts the browser's data without replace or a confirmation, then reloads", async () => {
    stubStorage({ "stits:todos": JSON.stringify([{ id: "t1" }]) });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    await importLocalStorageBackup();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/migrate");
    const body = JSON.parse(init.body);
    expect(body.replace).toBe(false);
    expect(body).not.toHaveProperty("confirm");
    expect(body.todos).toEqual([{ id: "t1" }]);
    expect(window.location.reload).toHaveBeenCalled();
  });
});
