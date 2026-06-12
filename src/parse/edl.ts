import type { Clip } from "../types.js";

/**
 * Extract clips from a CMX3600 EDL.
 *
 * Each event line carries source in/out timecodes (HH:MM:SS:FF). EDLs do not
 * record their own frame rate, so the caller supplies `fps` (default 30) to
 * convert timecodes to seconds. A "* FROM CLIP NAME:" comment becomes the label.
 */
export function parseEdlClips(edl: string, fps = 30): Clip[] {
  const lines = edl.replace(/\r/g, "").split("\n");
  const clips: Clip[] = [];

  for (const line of lines) {
    // In CMX3600 the "* FROM CLIP NAME:" comment follows the event it names.
    const nameMatch = line.match(/^\*\s*FROM CLIP NAME:\s*(.+)$/i);
    if (nameMatch) {
      const last = clips[clips.length - 1];
      if (last && last.label === undefined) last.label = nameMatch[1]!.trim();
      continue;
    }
    // event: NNN  REEL  CHANNELS  TRANSITION  srcIn srcOut recIn recOut
    const tcs = line.match(/(\d{2}:\d{2}:\d{2}[:;]\d{2})/g);
    const isEvent = /^\d{3,}\s/.test(line.trim());
    if (isEvent && tcs && tcs.length >= 2) {
      const start = timecodeToSeconds(tcs[0]!, fps);
      const end = timecodeToSeconds(tcs[1]!, fps);
      if (end > start) {
        clips.push({ id: `clip-${clips.length + 1}`, start, end });
      }
    }
  }

  if (clips.length === 0) throw new Error("No events found in EDL.");
  return clips.sort((a, b) => a.start - b.start).map((c, i) => ({ ...c, id: `clip-${i + 1}` }));
}

/** "HH:MM:SS:FF" (or ";" for drop-frame) → seconds, given fps. */
export function timecodeToSeconds(tc: string, fps: number): number {
  const m = tc.match(/^(\d{2}):(\d{2}):(\d{2})[:;](\d{2})$/);
  if (!m) throw new Error(`Bad timecode: "${tc}"`);
  const [, hh, mm, ss, ff] = m.map(Number) as [number, number, number, number, number];
  return hh * 3600 + mm * 60 + ss + ff / fps;
}

/** seconds → "HH:MM:SS:FF" at the given fps. */
export function secondsToTimecode(seconds: number, fps: number): string {
  const totalFrames = Math.round(seconds * fps);
  const ff = totalFrames % fps;
  const totalSeconds = Math.floor(totalFrames / fps);
  const ss = totalSeconds % 60;
  const mm = Math.floor(totalSeconds / 60) % 60;
  const hh = Math.floor(totalSeconds / 3600);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(hh)}:${p(mm)}:${p(ss)}:${p(ff)}`;
}
