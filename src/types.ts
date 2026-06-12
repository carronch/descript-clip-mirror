/**
 * Core data model.
 *
 * Everything in this tool reduces to two ideas:
 *  - A `Clip` is a range of the master recording's timeline (in seconds) that
 *    you decided is worth keeping — a "good moment".
 *  - A `Word` is one spoken word with a start/end time. A list of words
 *    (`WordTimeline`) is the transcript with timing, and it is the bridge that
 *    lets us move a clip from the audio project onto the video project even
 *    when their timelines don't line up.
 */

export interface Clip {
  /** Stable id (e.g. "clip-1"). Used to correlate inputs/outputs. */
  id: string;
  /** Human label for the clip, if the source provided one. */
  label?: string;
  /** Clip in-point, in seconds, on the source (audio) master timeline. */
  start: number;
  /** Clip out-point, in seconds, on the source (audio) master timeline. */
  end: number;
  /** Transcript text covered by the clip, when known. Used for alignment + labels. */
  text?: string;
}

export interface Word {
  text: string;
  /** Word start, in seconds. */
  start: number;
  /** Word end, in seconds. */
  end: number;
}

export type WordTimeline = Word[];

/**
 * How a clip is moved from the audio timeline onto the video timeline.
 *  - "identity": the two recordings share one timeline (the audio is the
 *     extracted audio of the video). Timecodes are copied 1:1.
 *  - "align": the recordings are separate captures. We locate the clip's words
 *     in the video transcript and read off the matching video timecodes.
 */
export type MirrorMode = "identity" | "align";

export interface MirrorOptions {
  mode?: MirrorMode;
  /** Audio transcript (word timings). Required for "align" mode. */
  audioWords?: WordTimeline;
  /** Video transcript (word timings). Required for "align" mode. */
  videoWords?: WordTimeline;
  /** Pad each mirrored clip by this many seconds on both ends (default 0). */
  pad?: number;
}

export interface MirroredClip extends Clip {
  /** id of the audio clip this was mirrored from. */
  sourceId: string;
  /** True when alignment could not place this clip and audio times were reused. */
  fallback?: boolean;
}

export interface MirrorResult {
  mode: MirrorMode;
  clips: MirroredClip[];
  warnings: string[];
}
