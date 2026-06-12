import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseFcpxmlClips, fcpxmlTime } from "../src/parse/fcpxml.js";
import { parseEdlClips, timecodeToSeconds, secondsToTimecode } from "../src/parse/edl.js";
import { parseJsonClips, loadClips } from "../src/parse/clips.js";
import { loadTranscript, parseTimestamp } from "../src/parse/transcript.js";

const fixtures = join(fileURLToPath(new URL(".", import.meta.url)), "fixtures");
const read = (name: string) => readFileSync(join(fixtures, name), "utf8");

describe("FCPXML parsing", () => {
  it("reads source ranges from asset-clips, including rational times", () => {
    const clips = parseFcpxmlClips(read("audio.fcpxml"));
    expect(clips).toHaveLength(2);
    expect(clips[0]).toMatchObject({ start: 3, end: 6, label: "talk about startups and venture capital" });
    expect(clips[1]).toMatchObject({ start: 7, end: 8.5, label: "best part" });
  });

  it("parses rational FCPXML times", () => {
    expect(fcpxmlTime("3s")).toBe(3);
    expect(fcpxmlTime("3/2s")).toBe(1.5);
    expect(fcpxmlTime("0s")).toBe(0);
  });
});

describe("EDL parsing", () => {
  it("reads events and clip names", () => {
    const clips = parseEdlClips(read("audio.edl"), 30);
    expect(clips).toHaveLength(2);
    expect(clips[0]).toMatchObject({ start: 3, end: 6, label: "talk about startups and venture capital" });
    expect(clips[1]!.start).toBe(7);
    expect(clips[1]!.end).toBeCloseTo(8.5, 5);
  });

  it("round-trips timecodes", () => {
    expect(timecodeToSeconds("00:00:08:15", 30)).toBeCloseTo(8.5, 5);
    expect(secondsToTimecode(8.5, 30)).toBe("00:00:08:15");
  });
});

describe("native JSON clips", () => {
  it("parses an array of clips", () => {
    const clips = parseJsonClips(read("clips.json"));
    expect(clips).toHaveLength(2);
    expect(clips[0]).toMatchObject({ start: 3, end: 6 });
  });

  it("rejects invalid ranges", () => {
    expect(() => parseJsonClips('[{"start":5,"end":5}]')).toThrow();
  });
});

describe("loadClips dispatch", () => {
  it("picks parser by extension", () => {
    expect(loadClips(join(fixtures, "clips.json"))).toHaveLength(2);
    expect(loadClips(join(fixtures, "audio.fcpxml"))).toHaveLength(2);
    expect(loadClips(join(fixtures, "audio.edl"))).toHaveLength(2);
  });
});

describe("transcript parsing", () => {
  it("loads word-level JSON", () => {
    const words = loadTranscript(join(fixtures, "audio.json"));
    expect(words).toHaveLength(17);
    expect(words[6]).toMatchObject({ text: "talk", start: 3 });
  });

  it("splits SRT cues into pseudo-words", () => {
    const srt = "1\n00:00:00,000 --> 00:00:02,000\nhello there world\n";
    const words = loadTranscript(writeTmp("srt", srt));
    expect(words.map((w) => w.text)).toEqual(["hello", "there", "world"]);
    expect(words[0]!.start).toBe(0);
  });

  it("parses timestamps", () => {
    expect(parseTimestamp("00:00:02,500")).toBe(2.5);
    expect(parseTimestamp("01:02:03.250")).toBeCloseTo(3723.25, 5);
  });
});

// helper to materialize an inline transcript for extension-based loaders
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
function writeTmp(ext: string, content: string): string {
  const dir = mkdtempSync(join(tmpdir(), "dcm-"));
  const file = join(dir, `t.${ext}`);
  writeFileSync(file, content);
  return file;
}
