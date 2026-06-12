import type { MirroredClip } from "../types.js";

export interface EmitFcpxmlOptions {
  /** Basename used for the referenced video asset (default "video"). */
  assetName?: string;
  /** Path/URL to the video media, written into the asset's src. */
  src?: string;
  /** Total duration of the source video in seconds (default: max clip end). */
  sourceDuration?: number;
  fps?: number;
}

/**
 * Emit a minimal Final Cut Pro XML sequence of the mirrored clips referencing a
 * single video asset. Importable into Final Cut Pro / DaVinci Resolve. Times are
 * written as exact rational seconds against the frame rate.
 */
export function emitFcpxml(clips: MirroredClip[], opts: EmitFcpxmlOptions = {}): string {
  const fps = opts.fps ?? 30;
  const td = `${fps}/1s`; // frameDuration approximation (e.g. 30/1s -> 1/30 per frame below)
  const frameDuration = `1/${fps}s`;
  void td;
  const assetName = opts.assetName ?? "video";
  const src = opts.src ?? `${assetName}.mp4`;
  const sourceDuration = opts.sourceDuration ?? Math.max(0, ...clips.map((c) => c.end));

  const rs = (sec: number) => `${Math.round(sec * fps)}/${fps}s`;

  let offset = 0;
  const spine = clips
    .map((c, i) => {
      const start = rs(c.start);
      const duration = rs(c.end - c.start);
      const off = rs(offset);
      offset += c.end - c.start;
      const name = xmlEscape(c.label ?? `Clip ${i + 1}`);
      return `        <asset-clip ref="r1" offset="${off}" name="${name}" start="${start}" duration="${duration}"/>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
  <resources>
    <format id="r2" frameDuration="${frameDuration}"/>
    <asset id="r1" name="${xmlEscape(assetName)}" duration="${rs(sourceDuration)}" hasVideo="1" hasAudio="1" format="r2">
      <media-rep kind="original-media" src="${xmlEscape(src)}"/>
    </asset>
  </resources>
  <library>
    <event name="Mirrored Clips">
      <project name="Mirrored Clips">
        <sequence format="r2">
          <spine>
${spine}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>
`;
}

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
