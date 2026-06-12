# descript-clip-mirror

> Cut your highlight clips **once** — in the audio project — and mirror them onto
> the video project automatically. No more recreating the same clips by hand.

## The problem this solves

If you cut a show in Descript, you've probably hit this:

1. You (or the host) build **compositions** — clips of the good moments — in the **audio** project.
2. Someone on the team then has to go through them and recreate **the same clips** in the **video** project.
3. That's the same work, done twice. And Descript's ChatGPT integration won't "take the compositions made in the audio file and apply the same to video."

This tool does exactly that step: it reads the clips you cut in the audio
project and reproduces them on the video timeline.

## Why it works

The audio file and the video file are the **same episode** — they share the
same spoken words. So every clip ("from *here* to *there*") can be moved from
audio to video in one of two ways:

| Situation | Mode | How |
|---|---|---|
| The audio is the **extracted audio of the video** (one shared timeline) | `identity` | Copy the timecodes 1:1 — exact. |
| The audio and video are **separate recordings/captures** | `align` | Find the clip's words in the video transcript and read off the matching video timecodes. |

The tool auto-picks: give it a video transcript and it aligns; don't and it copies 1:1.

## What you get out

For each run it can produce:

- **EDL** (`.edl`) — import into Premiere, DaVinci Resolve, Final Cut, Pro Tools…
- **FCPXML** (`.fcpxml`) — import into Final Cut / Resolve.
- **Markers CSV** (`.csv`) — a clean shot list with timecodes for the editor.
- **JSON** — the structured result (clips + mode + any warnings).
- **Directly into Descript** — create the composition in the video project via the [Descript API](https://docs.descriptapi.com) (`--push`).

## Install

```bash
git clone https://github.com/carronch/descript-clip-mirror.git
cd descript-clip-mirror
pnpm install      # or npm install
pnpm build
```

Then run it with `node dist/cli.js …` (examples below), or `pnpm dev …` during development.

## Quickstart

### 1. Export the audio clips from Descript

In the **audio** project: **File → Export → Timeline export** (Final Cut Pro
XML). Save it as e.g. `audio.fcpxml`. (You can also feed an `.edl`, or a simple
`clips.json` — see [Input formats](#input-formats).)

### 2. (align mode only) Export the transcripts

Export the transcript of **both** the audio and video projects (Descript can
export transcripts as SRT/VTT, or word-level JSON for best accuracy).

### 3. Mirror

**Same timeline (audio = the video's audio) — exact 1:1 copy:**

```bash
node dist/cli.js --clips audio.fcpxml --format edl,csv
```

**Separate recordings — align by transcript:**

```bash
node dist/cli.js \
  --clips audio.fcpxml \
  --audio-transcript audio.json \
  --video-transcript video.srt \
  --format edl,csv,fcpxml \
  --out out/
```

You'll get the mirrored clips in `out/`, ready to import into the editor's NLE.

### 4. (optional) Push straight into the Descript video project

```bash
cp .env.example .env        # then put your DESCRIPT_API_KEY in .env
node dist/cli.js \
  --clips audio.fcpxml \
  --video-transcript video.json \
  --push --project <VIDEO_PROJECT_ID> --source <VIDEO_SOURCE_ID> \
  --name "Highlights" \
  --dry-run                 # drop --dry-run to actually create the composition
```

## CLI reference

```
--clips <file>             audio-project clips: .json, .fcpxml or .edl   (required)
--audio-transcript <file>  audio transcript (.json/.srt/.vtt) — for align mode
--video-transcript <file>  video transcript (.json/.srt/.vtt) — turns on align mode
--mode <identity|align>    force a mode (default: auto)
--pad <seconds>            pad each clip on both ends (e.g. 0.3)
--fps <fps>                frame rate for EDL/FCPXML/timecodes (default 30)
--format <list>            edl,fcpxml,csv,json (default: edl,csv,json)
--out <dir>                output directory (default: out)
--video-src <path>         video media path/URL written into FCPXML output
--push                     create the composition in Descript via the API
--project <id>             Descript video project id (with --push)
--source <id>              Descript video source/media id (with --push)
--name <name>              composition name (with --push)
--dry-run                  with --push, print the API request instead of sending
```

## Input formats

**`clips.json`** (the simplest — any tool that can give you clip times works):

```json
[
  { "start": 3.0, "end": 6.0, "label": "talk about startups" },
  { "start": 7.0, "end": 8.5, "label": "best part" }
]
```

**Word-level transcript JSON** (best alignment accuracy):

```json
{ "words": [ { "text": "Welcome", "start": 0.0, "end": 0.5 }, … ] }
```

SRT/VTT also work — cue timings are spread across words as an approximation.

## Use it as a library

```ts
import { loadClips, loadTranscript, mirror, emitEdl } from "descript-clip-mirror";

const clips = loadClips("audio.fcpxml");
const result = mirror(clips, {
  audioWords: loadTranscript("audio.json"),
  videoWords: loadTranscript("video.json"),
});
console.log(emitEdl(result.clips));
```

## How alignment handles the tricky bits

- Clips are matched on **normalized words** (case/punctuation-insensitive).
- For each clip it anchors on the first and last few words, shrinking the anchor
  until it finds a hit, and picks the occurrence closest to where it's expected —
  so repeated phrases don't cause mismatches.
- If a clip's words genuinely can't be found in the video transcript, it **keeps
  the audio timecodes and flags the clip** in the warnings rather than guessing.
  Review those few by hand.

## Notes & limitations

- The **Descript API is in beta**. The `--push` request shape (endpoints/fields)
  is centralized in [`src/descript/client.ts`](src/descript/client.ts) so you can
  match it to the [current docs](https://docs.descriptapi.com) in one place. Use
  `--dry-run` to inspect the exact request before sending.
- Alignment is only as good as the transcripts. Word-level JSON beats SRT/VTT.
- `identity` mode assumes the two timelines truly share a zero point. If the
  video has an intro/countdown the audio doesn't, use `align`.

## Development

```bash
pnpm test         # run the test suite (vitest)
pnpm typecheck    # tsc --noEmit
pnpm build        # compile to dist/
```

## License

MIT — see [LICENSE](LICENSE).
