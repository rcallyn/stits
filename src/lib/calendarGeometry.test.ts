import { describe, expect, it } from "vitest";
import { HOUR_HEIGHT, PX_PER_MINUTE, SNAP_MINUTES, minutesFromClientY } from "@/lib/calendarGeometry";
import { MIN_DURATION_MINUTES } from "@/lib/schedule";

const START = 7 * 60;
const END = 21 * 60;

describe("minutesFromClientY", () => {
  it("maps the top edge of the grid to the range start", () => {
    expect(minutesFromClientY(100, 100, START, END)).toBe(START);
  });

  it("converts pixel offsets to minutes", () => {
    // Two hours down the grid.
    expect(minutesFromClientY(100 + 2 * HOUR_HEIGHT, 100, START, END)).toBe(START + 120);
  });

  it("snaps to the nearest SNAP_MINUTES increment", () => {
    const px = (minutes: number) => 100 + minutes * PX_PER_MINUTE;
    expect(minutesFromClientY(px(7), 100, START, END)).toBe(START); // rounds down
    expect(minutesFromClientY(px(8), 100, START, END)).toBe(START + SNAP_MINUTES); // rounds up
  });

  it("clamps above the grid to the range start", () => {
    expect(minutesFromClientY(0, 100, START, END)).toBe(START);
  });

  it("clamps below the grid so a minimum-length event still fits", () => {
    expect(minutesFromClientY(100000, 100, START, END)).toBe(END - MIN_DURATION_MINUTES);
  });
});
