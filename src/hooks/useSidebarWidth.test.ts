import { describe, expect, it } from "vitest";
import {
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  clampSidebarWidth,
  parseStoredSidebarWidth,
} from "@/hooks/useSidebarWidth";

describe("clampSidebarWidth", () => {
  it("keeps in-range widths and clamps the rest", () => {
    expect(clampSidebarWidth(300)).toBe(300);
    expect(clampSidebarWidth(MIN_SIDEBAR_WIDTH - 1)).toBe(MIN_SIDEBAR_WIDTH);
    expect(clampSidebarWidth(MAX_SIDEBAR_WIDTH + 1)).toBe(MAX_SIDEBAR_WIDTH);
  });
});

describe("parseStoredSidebarWidth", () => {
  it("returns a clamped width for a valid stored number", () => {
    expect(parseStoredSidebarWidth("300")).toBe(300);
    expect(parseStoredSidebarWidth("9999")).toBe(MAX_SIDEBAR_WIDTH);
    expect(parseStoredSidebarWidth("10")).toBe(MIN_SIDEBAR_WIDTH);
  });

  it("returns null for missing, junk, zero or negative values", () => {
    expect(parseStoredSidebarWidth(null)).toBeNull();
    expect(parseStoredSidebarWidth("")).toBeNull();
    expect(parseStoredSidebarWidth("abc")).toBeNull();
    expect(parseStoredSidebarWidth("0")).toBeNull();
    expect(parseStoredSidebarWidth("-5")).toBeNull();
    expect(parseStoredSidebarWidth("Infinity")).toBeNull();
  });
});
