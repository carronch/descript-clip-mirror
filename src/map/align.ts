import type { Clip, MirroredClip, WordTimeline } from "../types.js";
import { bestAnchorIndex, normalizeTimeline, normalizeToken, wordsInRange } from "./text.js";

export interface AlignResult {
  clips: MirroredClip[];
  warnings: string[];
}

/**
 * Alignment mapping: the audio and video are separate recordings of the same
 * episode, so timecodes differ but the spoken words match. For each audio clip
 * we take the words it covers, locate them in the video transcript, and read
 * off the matching video timecodes.
 *
 * Needs the audio transcript (to know which words a clip covers) and the video
 * transcript (to place them). If a clip's words can't be found, we fall back to
 * the audio timecodes and flag it.
 */
export function mapAlign(
  clips: Clip[],
  audioWords: WordTimeline,
  videoWords: WordTimeline,
  pad = 0,
): AlignResult {
  if (videoWords.length === 0) throw new Error("Align mode needs a video transcript (--video-transcript).");
  // The audio transcript is optional: if clips already carry their text we can
  // align from that alone. Without either, a clip falls back to audio timecodes.

  const videoNorm = normalizeTimeline(videoWords);
  const warnings: string[] = [];
  const out: MirroredClip[] = [];

  for (const clip of clips) {
    // Prefer the clip's own text if the source supplied it; otherwise derive
    // the covered words from the audio transcript.
    let covered = wordsInRange(audioWords, clip.start, clip.end);
    let anchorTokens: string[];
    let expectedStart: number;
    let expectedEnd: number;

    if (covered.length === 0 && clip.text) {
      anchorTokens = clip.text.split(/\s+/).map(normalizeToken).filter(Boolean);
      const frac = clipPositionFraction(clip, audioWords);
      expectedStart = Math.round(frac * videoWords.length);
      expectedEnd = expectedStart + anchorTokens.length;
    } else if (covered.length > 0) {
      anchorTokens = covered.map((i) => normalizeToken(audioWords[i]!.text)).filter(Boolean);
      const audioLen = audioWords.length;
      expectedStart = Math.round((covered[0]! / audioLen) * videoWords.length);
      expectedEnd = Math.round((covered[covered.length - 1]! / audioLen) * videoWords.length);
    } else {
      warnings.push(`${clip.id}: no words cover this range and no clip text — kept audio timecodes.`);
      out.push(fallback(clip, pad));
      continue;
    }

    const startIdx = bestAnchorIndex(videoNorm, anchorTokens, expectedStart, "start");
    const endIdx = bestAnchorIndex(videoNorm, anchorTokens, expectedEnd, "end");

    if (startIdx == null || endIdx == null || endIdx < startIdx) {
      warnings.push(`${clip.id}: couldn't locate the clip's words in the video transcript — kept audio timecodes.`);
      out.push(fallback(clip, pad));
      continue;
    }

    const start = Math.max(0, videoWords[startIdx]!.start - pad);
    const end = videoWords[endIdx]!.end + pad;
    out.push({ ...clip, start, end, sourceId: clip.id });
  }

  return { clips: out, warnings };
}

function clipPositionFraction(clip: Clip, audioWords: WordTimeline): number {
  const last = audioWords[audioWords.length - 1];
  const total = last?.end || 1;
  return Math.min(1, Math.max(0, clip.start / total));
}

function fallback(clip: Clip, pad: number): MirroredClip {
  return {
    ...clip,
    start: Math.max(0, clip.start - pad),
    end: clip.end + pad,
    sourceId: clip.id,
    fallback: true,
  };
}
