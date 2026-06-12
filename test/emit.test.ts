import { describe, it, expect } from "vitest";
import { emitEdl } from "../src/emit/edl.js";
import { emitMarkersCsv } from "../src/emit/markers.js";
import { emitFcpxml } from "../src/emit/fcpxml.js";
import { emitJson } from "../src/emit/json.js";
import { parseEdlClips } from "../src/parse/edl.js";
import { parseFcpxmlClips } from "../src/parse/fcpxml.js";
import type { MirroredClip, MirrorResult } from "../src/types.js";

const clips: MirroredClip[] = [
  { id: "clip-1", sourceId: "clip-1", label: "moment one", start: 13.6, end: 17.2 },
  { id: "clip-2", sourceId: "clip-2", label: "moment two", start: 18.4, end: 20.2 },
];

describe("EDL emit", () => {
  it("emits an EDL whose source ranges parse back to the clip times", () => {
    const edl = emitEdl(clips, { fps: 30 });
    const parsed = parseEdlClips(edl, 30);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]!.start).toBeCloseTo(13.6, 2);
    expect(parsed[0]!.end).toBeCloseTo(17.2, 2);
    expect(parsed[0]!.label).toBe("moment one");
  });
});

describe("FCPXML emit", () => {
  it("emits FCPXML whose clips parse back to the source times", () => {
    const xml = emitFcpxml(clips, { fps: 30, src: "video.mp4" });
    const parsed = parseFcpxmlClips(xml);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]!.start).toBeCloseTo(13.6, 2);
    expect(parsed[0]!.end).toBeCloseTo(17.2, 2);
  });
});

describe("CSV emit", () => {
  it("includes a header and one row per clip", () => {
    const csv = emitMarkersCsv(clips, 30);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toContain("Name");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain("moment one");
  });

  it("escapes commas in labels", () => {
    const csv = emitMarkersCsv([{ id: "c", sourceId: "c", label: "a, b", start: 0, end: 1 }], 30);
    expect(csv).toContain('"a, b"');
  });
});

describe("JSON emit", () => {
  it("serializes the full result", () => {
    const result: MirrorResult = { mode: "align", clips, warnings: ["w1"] };
    const parsed = JSON.parse(emitJson(result));
    expect(parsed.mode).toBe("align");
    expect(parsed.clips).toHaveLength(2);
    expect(parsed.warnings).toEqual(["w1"]);
  });
});
