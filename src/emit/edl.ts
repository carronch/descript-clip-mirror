import type { MirroredClip } from "../types.js";
import { secondsToTimecode } from "../parse/edl.js";

export interface EmitEdlOptions {
  title?: string;
  fps?: number;
  /** Reel name for source clips (default "AX"). */
  reel?: string;
}

/**
 * Emit a CMX3600 EDL of the mirrored clips, laid end-to-end on the record
 * timeline. Importable into Premiere, Resolve, Final Cut, Pro Tools, etc.
 */
export function emitEdl(clips: MirroredClip[], opts: EmitEdlOptions = {}): string {
  const fps = opts.fps ?? 30;
  const reel = opts.reel ?? "AX";
  const lines: string[] = [];
  lines.push(`TITLE: ${opts.title ?? "Mirrored Clips"}`);
  lines.push("FCM: NON-DROP FRAME");
  lines.push("");

  let recordCursor = 0;
  clips.forEach((c, i) => {
    const srcIn = secondsToTimecode(c.start, fps);
    const srcOut = secondsToTimecode(c.end, fps);
    const recIn = secondsToTimecode(recordCursor, fps);
    const dur = c.end - c.start;
    recordCursor += dur;
    const recOut = secondsToTimecode(recordCursor, fps);
    const event = String(i + 1).padStart(3, "0");
    lines.push(`${event}  ${reel.padEnd(8)} AA/V  C        ${srcIn} ${srcOut} ${recIn} ${recOut}`);
    if (c.label) lines.push(`* FROM CLIP NAME: ${c.label}`);
  });

  return lines.join("\n") + "\n";
}
