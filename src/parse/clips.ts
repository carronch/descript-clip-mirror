import { readFileSync } from "node:fs";
import { extname } from "node:path";
import type { Clip } from "../types.js";
import { parseFcpxmlClips } from "./fcpxml.js";
import { parseEdlClips } from "./edl.js";

export interface LoadClipsOptions {
  /** Frame rate for EDL timecode → seconds conversion (default 30). */
  fps?: number;
}

/**
 * Load the clips you cut in the audio project. Format is chosen by extension:
 *  - `.json`            native clips: [{start,end,label?,text?}] or { clips: [...] }
 *  - `.fcpxml` / `.xml` Descript "Timeline export" (Final Cut Pro XML)
 *  - `.edl`             CMX3600 edit decision list
 */
export function loadClips(path: string, opts: LoadClipsOptions = {}): Clip[] {
  const ext = extname(path).toLowerCase();
  const raw = readFileSync(path, "utf8");
  switch (ext) {
    case ".json":
      return parseJsonClips(raw);
    case ".fcpxml":
    case ".xml":
      return parseFcpxmlClips(raw);
    case ".edl":
      return parseEdlClips(raw, opts.fps ?? 30);
    default:
      throw new Error(`Unsupported clips format: ${ext} (use .json, .fcpxml or .edl)`);
  }
}

export function parseJsonClips(raw: string): Clip[] {
  const data = JSON.parse(raw);
  const list: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.clips) ? data.clips : [];
  if (list.length === 0) throw new Error("JSON clips file is empty (expected an array or { clips: [...] }).");
  return list.map((c, i) => {
    const o = c as Record<string, unknown>;
    const start = Number(o.start);
    const end = Number(o.end);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      throw new Error(`Clip ${i} has an invalid start/end (${o.start} → ${o.end}).`);
    }
    return {
      id: o.id ? String(o.id) : `clip-${i + 1}`,
      label: o.label != null ? String(o.label) : undefined,
      text: o.text != null ? String(o.text) : undefined,
      start,
      end,
    } satisfies Clip;
  });
}
