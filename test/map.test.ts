import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { mapIdentity } from "../src/map/identity.js";
import { mapAlign } from "../src/map/align.js";
import { loadClips } from "../src/parse/clips.js";
import { loadTranscript } from "../src/parse/transcript.js";

const fixtures = join(fileURLToPath(new URL(".", import.meta.url)), "fixtures");

describe("identity mapping", () => {
  it("copies timecodes 1:1", () => {
    const clips = loadClips(join(fixtures, "clips.json"));
    const out = mapIdentity(clips);
    expect(out[0]).toMatchObject({ start: 3, end: 6, sourceId: clips[0]!.id });
  });

  it("applies padding without going negative", () => {
    const out = mapIdentity([{ id: "c1", start: 0.2, end: 5 }], 0.5);
    expect(out[0]!.start).toBe(0);
    expect(out[0]!.end).toBe(5.5);
  });
});

describe("align mapping (separate recordings)", () => {
  const clips = loadClips(join(fixtures, "clips.json"));
  const audio = loadTranscript(join(fixtures, "audio.json"));
  const video = loadTranscript(join(fixtures, "video.json"));

  it("relocates each clip onto the video timeline by transcript", () => {
    const { clips: out, warnings } = mapAlign(clips, audio, video);
    expect(warnings).toEqual([]);
    // clip 1: "talk … capital" lives at 13.6–17.2 in the video
    expect(out[0]!.start).toBeCloseTo(13.6, 5);
    expect(out[0]!.end).toBeCloseTo(17.2, 5);
    // clip 2: "the best part" lives at 18.4–20.2 in the video
    expect(out[1]!.start).toBeCloseTo(18.4, 5);
    expect(out[1]!.end).toBeCloseTo(20.2, 5);
  });

  it("falls back to audio timecodes when words are not found", () => {
    const bogus = [{ id: "x", start: 3, end: 6, text: "zzz qqq wxyz nonsense gibberish" }];
    const { clips: out, warnings } = mapAlign(bogus, [], video);
    expect(out[0]!.fallback).toBe(true);
    expect(warnings.length).toBeGreaterThan(0);
  });

  it("requires both transcripts", () => {
    expect(() => mapAlign(clips, [], video)).not.toThrow(); // audio transcript is optional
    expect(() => mapAlign(clips, audio, [])).toThrow(); // video transcript is required
  });
});
