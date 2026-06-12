import type { MirroredClip } from "../types.js";
import { secondsToTimecode } from "../parse/edl.js";

/**
 * Emit a markers/clips CSV. Useful as a human-readable shot list or to drop
 * into tools that take a marker import. Includes both seconds and timecode.
 */
export function emitMarkersCsv(clips: MirroredClip[], fps = 30): string {
  const header = ["Name", "Start (s)", "End (s)", "Duration (s)", "Start TC", "End TC"].join(",");
  const rows = clips.map((c, i) => {
    const name = c.label ?? `Clip ${i + 1}`;
    const dur = (c.end - c.start).toFixed(3);
    return [
      csvEscape(name),
      c.start.toFixed(3),
      c.end.toFixed(3),
      dur,
      secondsToTimecode(c.start, fps),
      secondsToTimecode(c.end, fps),
    ].join(",");
  });
  return [header, ...rows].join("\n") + "\n";
}

function csvEscape(s: string): string {
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
