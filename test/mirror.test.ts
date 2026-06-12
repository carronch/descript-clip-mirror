import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { mirror } from "../src/mirror.js";
import { loadClips } from "../src/parse/clips.js";
import { loadTranscript } from "../src/parse/transcript.js";

const fixtures = join(fileURLToPath(new URL(".", import.meta.url)), "fixtures");

describe("mirror orchestration", () => {
  const clips = loadClips(join(fixtures, "clips.json"));

  it("defaults to identity when no video transcript is given", () => {
    const result = mirror(clips);
    expect(result.mode).toBe("identity");
    expect(result.clips[0]).toMatchObject({ start: 3, end: 6 });
  });

  it("auto-selects align when a video transcript is present", () => {
    const result = mirror(clips, {
      audioWords: loadTranscript(join(fixtures, "audio.json")),
      videoWords: loadTranscript(join(fixtures, "video.json")),
    });
    expect(result.mode).toBe("align");
    expect(result.clips[0]!.start).toBeCloseTo(13.6, 5);
    expect(result.clips[1]!.end).toBeCloseTo(20.2, 5);
    expect(result.warnings).toEqual([]);
  });

  it("end-to-end from an FCPXML audio cut", () => {
    const fcpClips = loadClips(join(fixtures, "audio.fcpxml"));
    const result = mirror(fcpClips, {
      audioWords: loadTranscript(join(fixtures, "audio.json")),
      videoWords: loadTranscript(join(fixtures, "video.json")),
    });
    expect(result.clips[0]!.start).toBeCloseTo(13.6, 5);
  });
});
