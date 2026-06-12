import type { Clip, MirroredClip } from "../types.js";

/**
 * Identity mapping: the audio is the extracted audio of the video, so the two
 * timelines are the same. Copy each clip's timecodes 1:1.
 */
export function mapIdentity(clips: Clip[], pad = 0): MirroredClip[] {
  return clips.map((c) => ({
    ...c,
    start: Math.max(0, c.start - pad),
    end: c.end + pad,
    sourceId: c.id,
  }));
}
