import type { Clip, MirrorOptions, MirrorResult } from "./types.js";
import { mapIdentity } from "./map/identity.js";
import { mapAlign } from "./map/align.js";

/**
 * Mirror audio-project clips onto the video timeline.
 *
 * Mode selection (unless forced via `opts.mode`):
 *  - if a video transcript is supplied → "align" (separate recordings)
 *  - otherwise → "identity" (audio is the video's extracted audio)
 */
export function mirror(clips: Clip[], opts: MirrorOptions = {}): MirrorResult {
  const pad = opts.pad ?? 0;
  const mode = opts.mode ?? (opts.videoWords && opts.videoWords.length > 0 ? "align" : "identity");

  if (mode === "identity") {
    return { mode, clips: mapIdentity(clips, pad), warnings: [] };
  }

  const { clips: mapped, warnings } = mapAlign(
    clips,
    opts.audioWords ?? [],
    opts.videoWords ?? [],
    pad,
  );
  return { mode, clips: mapped, warnings };
}
