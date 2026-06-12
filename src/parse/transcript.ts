import { readFileSync } from "node:fs";
import { extname } from "node:path";
import type { Word, WordTimeline } from "../types.js";

/**
 * Parse a transcript into a word-level timeline.
 *
 * Supported inputs:
 *  - `.json`  — word-level JSON. Either an array of {text,start,end} or
 *               Descript-style { words: [{ text|word, start, end }] }.
 *  - `.srt`   — SubRip cues. Cues are split into evenly-timed pseudo-words.
 *  - `.vtt`   — WebVTT cues. Same handling as SRT.
 *
 * Word-level timing (the `.json` path) gives the most accurate alignment;
 * SRT/VTT cue-level timing is a reasonable fallback.
 */
export function loadTranscript(path: string): WordTimeline {
  const ext = extname(path).toLowerCase();
  const raw = readFileSync(path, "utf8");
  switch (ext) {
    case ".json":
      return parseJsonTranscript(raw);
    case ".srt":
      return parseCues(raw, "srt");
    case ".vtt":
      return parseCues(raw, "vtt");
    default:
      throw new Error(`Unsupported transcript format: ${ext} (use .json, .srt or .vtt)`);
  }
}

export function parseJsonTranscript(raw: string): WordTimeline {
  const data = JSON.parse(raw);
  const list: unknown[] = Array.isArray(data)
    ? data
    : Array.isArray(data?.words)
      ? data.words
      : [];
  if (list.length === 0) {
    throw new Error("JSON transcript has no words (expected an array or { words: [...] }).");
  }
  return list.map((w, i) => {
    const o = w as Record<string, unknown>;
    const text = String(o.text ?? o.word ?? "").trim();
    const start = num(o.start);
    const end = num(o.end ?? o.start);
    if (text === "") throw new Error(`Word ${i} has empty text.`);
    return { text, start, end } satisfies Word;
  });
}

function num(v: unknown): number {
  const n = typeof v === "string" ? Number(v) : (v as number);
  if (typeof n !== "number" || Number.isNaN(n)) {
    throw new Error(`Expected a numeric time, got ${JSON.stringify(v)}.`);
  }
  return n;
}

interface Cue {
  start: number;
  end: number;
  text: string;
}

function parseCues(raw: string, kind: "srt" | "vtt"): WordTimeline {
  const body = kind === "vtt" ? raw.replace(/^WEBVTT.*$/m, "") : raw;
  const blocks = body
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    const timeLine = lines.find((l) => l.includes("-->"));
    if (!timeLine) continue;
    const [a, b] = timeLine.split("-->").map((s) => s.trim().split(/\s+/)[0] ?? "");
    const start = parseTimestamp(a ?? "");
    const end = parseTimestamp(b ?? "");
    const textLines = lines.filter((l) => l !== timeLine && !/^\d+$/.test(l.trim()));
    const text = textLines.join(" ").trim();
    if (text) cues.push({ start, end, text });
  }
  if (cues.length === 0) throw new Error("No cues found in subtitle file.");
  return cuesToWords(cues);
}

/** Split each cue's text into words, distributing the cue duration evenly. */
function cuesToWords(cues: Cue[]): WordTimeline {
  const words: WordTimeline = [];
  for (const cue of cues) {
    const tokens = cue.text.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const span = Math.max(cue.end - cue.start, 0.001);
    const per = span / tokens.length;
    tokens.forEach((t, i) => {
      words.push({ text: t, start: cue.start + i * per, end: cue.start + (i + 1) * per });
    });
  }
  return words;
}

/** Parse "HH:MM:SS,mmm" (SRT) or "HH:MM:SS.mmm" / "MM:SS.mmm" (VTT) to seconds. */
export function parseTimestamp(ts: string): number {
  const cleaned = ts.replace(",", ".");
  const parts = cleaned.split(":").map(Number);
  if (parts.some((p) => Number.isNaN(p))) throw new Error(`Bad timestamp: "${ts}"`);
  let seconds = 0;
  for (const p of parts) seconds = seconds * 60 + p;
  return seconds;
}
