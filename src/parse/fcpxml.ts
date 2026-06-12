import { XMLParser } from "fast-xml-parser";
import type { Clip } from "../types.js";

/**
 * Extract clips from a Final Cut Pro XML timeline (Descript "Timeline export").
 *
 * Each clip on the spine carries a source `start` (in-point on the master) and
 * a `duration`. That source range is exactly the "good moment" we want to
 * mirror. We read every clip-like element (`asset-clip`, `clip`, `video`).
 */
export function parseFcpxmlClips(xml: string): Clip[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    isArray: (name) => ["asset-clip", "clip", "video"].includes(name),
  });
  const doc = parser.parse(xml);
  const found: Array<Record<string, unknown>> = [];
  collectClipNodes(doc, found);

  const clips: Clip[] = [];
  found.forEach((node, i) => {
    const durationStr = node["@_duration"];
    if (durationStr == null) return; // not a real clip
    const start = fcpxmlTime(node["@_start"] ?? "0s");
    const duration = fcpxmlTime(durationStr);
    if (duration <= 0) return;
    clips.push({
      id: `clip-${i + 1}`,
      label: node["@_name"] ? String(node["@_name"]) : undefined,
      start,
      end: start + duration,
    });
  });

  if (clips.length === 0) {
    throw new Error("No clips found in FCPXML (looked for asset-clip/clip/video with a duration).");
  }
  // Order by source position so the output reads top-to-bottom like the episode.
  return clips.sort((a, b) => a.start - b.start).map((c, i) => ({ ...c, id: `clip-${i + 1}` }));
}

function collectClipNodes(obj: unknown, out: Array<Record<string, unknown>>): void {
  if (Array.isArray(obj)) {
    for (const item of obj) collectClipNodes(item, out);
    return;
  }
  if (obj && typeof obj === "object") {
    for (const [key, value] of Object.entries(obj)) {
      if (["asset-clip", "clip", "video"].includes(key)) {
        const arr = Array.isArray(value) ? value : [value];
        for (const v of arr) if (v && typeof v === "object") out.push(v as Record<string, unknown>);
      }
      collectClipNodes(value, out);
    }
  }
}

/**
 * FCPXML times are rational seconds, e.g. "12345/600s", "5s", "0s".
 */
export function fcpxmlTime(value: unknown): number {
  const s = String(value).trim().replace(/s$/, "");
  if (s === "" ) return 0;
  if (s.includes("/")) {
    const [numStr, denStr] = s.split("/");
    const numerator = Number(numStr);
    const denominator = Number(denStr);
    if (!denominator || Number.isNaN(numerator)) throw new Error(`Bad FCPXML time: "${value}"`);
    return numerator / denominator;
  }
  const n = Number(s);
  if (Number.isNaN(n)) throw new Error(`Bad FCPXML time: "${value}"`);
  return n;
}
