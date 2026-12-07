import { MIN_DURATION_MINUTES } from "@/lib/schedule";

export const HOUR_HEIGHT = 48; // px
export const PX_PER_MINUTE = HOUR_HEIGHT / 60;
export const SNAP_MINUTES = 15;

// Converts a pointer's vertical position on the day grid into a snapped
// minutes-since-midnight value, clamped so an event of the minimum duration
// still fits inside the visible range.
export function minutesFromClientY(
  clientY: number,
  top: number,
  rangeStartMinutes: number,
  rangeEndMinutes: number
): number {
  const offsetY = clientY - top;
  const rawMinutes = rangeStartMinutes + offsetY / PX_PER_MINUTE;
  const snapped = Math.round(rawMinutes / SNAP_MINUTES) * SNAP_MINUTES;
  return Math.max(rangeStartMinutes, Math.min(rangeEndMinutes - MIN_DURATION_MINUTES, snapped));
}
