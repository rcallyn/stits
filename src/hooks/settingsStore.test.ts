import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_SETTINGS,
  getSettingsHydratedSnapshot,
  getSettingsSnapshot,
  patchSettings,
  primeSettings,
  subscribeSettings,
} from "@/hooks/settingsStore";
import { getToasts } from "@/lib/toast";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  primeSettings(EMPTY_SETTINGS);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("primeSettings", () => {
  it("fills the cache and marks it hydrated without a request", () => {
    primeSettings({ ...EMPTY_SETTINGS, canvasFeedUrl: "https://example.com/feed.ics" });
    expect(getSettingsSnapshot().canvasFeedUrl).toBe("https://example.com/feed.ics");
    expect(getSettingsHydratedSnapshot()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("subscribeSettings", () => {
  it("notifies listeners on change and stops after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSettings(listener);
    primeSettings(EMPTY_SETTINGS);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    primeSettings(EMPTY_SETTINGS);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("patchSettings", () => {
  it("applies the change optimistically, PATCHes it, then adopts the server's copy", async () => {
    const server = { ...EMPTY_SETTINGS, canvasFeedUrl: "https://example.com/a.ics" };
    fetchMock
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ json: async () => server });

    const pending = patchSettings({ canvasFeedUrl: "https://example.com/a.ics" });
    expect(getSettingsSnapshot().canvasFeedUrl).toBe("https://example.com/a.ics");
    await pending;

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/settings");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ canvasFeedUrl: "https://example.com/a.ics" });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/settings");
    expect(getSettingsSnapshot()).toEqual(server);
  });

  it("undoes the change and shows a toast when the server rejects it", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 400 })
      .mockResolvedValueOnce({ json: async () => EMPTY_SETTINGS });
    const before = getToasts().length;

    await patchSettings({ canvasFeedUrl: "nope" });

    expect(getSettingsSnapshot().canvasFeedUrl).toBe("");
    expect(getToasts().length).toBe(before + 1);
    expect(getToasts().at(-1)?.message).toMatch(/undone/);
  });

  it("keeps the optimistic value if both the save and the refetch fail on the network", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    await patchSettings({ categoryOrder: ["school"] as never });
    expect(getSettingsSnapshot().categoryOrder).toEqual(["school"]);
  });
});
