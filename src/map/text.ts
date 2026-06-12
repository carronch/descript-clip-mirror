import type { WordTimeline } from "../types.js";

/** Normalize a token for matching: lowercase, drop punctuation, collapse. */
export function normalizeToken(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function normalizeTimeline(words: WordTimeline): string[] {
  return words.map((w) => normalizeToken(w.text));
}

/** Indices of words that overlap the [start, end] time range. */
export function wordsInRange(words: WordTimeline, start: number, end: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w.end > start && w.start < end) out.push(i);
  }
  return out;
}

/** All start indices where `needle` appears contiguously in `haystack`. */
export function findOccurrences(haystack: string[], needle: string[]): number[] {
  const out: number[] = [];
  if (needle.length === 0 || needle.length > haystack.length) return out;
  for (let i = 0; i + needle.length <= haystack.length; i++) {
    let ok = true;
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        ok = false;
        break;
      }
    }
    if (ok) out.push(i);
  }
  return out;
}

const MAX_ANCHOR = 6;

/**
 * Find the best video word index for an anchor (the run of tokens at the start
 * or end of a clip). We shrink the anchor from MAX_ANCHOR down to 1 token until
 * we get a hit, then pick the occurrence closest to where we'd expect it
 * proportionally — this disambiguates repeated phrases.
 */
export function bestAnchorIndex(
  videoNorm: string[],
  anchorTokens: string[],
  expectedIndex: number,
  which: "start" | "end",
): number | null {
  const maxK = Math.min(anchorTokens.length, MAX_ANCHOR);
  for (let k = maxK; k >= 1; k--) {
    const sub = which === "start" ? anchorTokens.slice(0, k) : anchorTokens.slice(anchorTokens.length - k);
    if (sub.some((t) => t === "")) continue;
    const occ = findOccurrences(videoNorm, sub);
    if (occ.length === 0) continue;
    // Map an occurrence to the word index we care about (first word for a
    // start anchor, last word for an end anchor).
    const indices = occ.map((o) => (which === "start" ? o : o + k - 1));
    indices.sort((a, b) => Math.abs(a - expectedIndex) - Math.abs(b - expectedIndex));
    return indices[0]!;
  }
  return null;
}
