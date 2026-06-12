import type { MirrorResult } from "../types.js";

/** Emit the full mirror result as JSON (clips, mode, warnings). */
export function emitJson(result: MirrorResult): string {
  return JSON.stringify(result, null, 2) + "\n";
}
