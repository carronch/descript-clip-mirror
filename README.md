# descript-clip-mirror

> Cut your highlight clips **once** — in the audio project — and mirror them onto
> the video project automatically. No more recreating the same clips by hand.

## The problem this solves

If you cut a show in Descript, you've probably hit this:

1. You (or the host) build **compositions** — clips of the good moments — in the **audio** project.
2. Someone on the team then has to go through them and recreate **the same clips** in the **video** project.
3. That's the same work, done twice. And asking Descript's AI to "take the compositions made in the audio file and apply the same to video" doesn't work.

This tool does exactly that step: it reads the clips you cut in the audio
project, computes where those moments live on the **video** timeline, and hands
you the result — as editor-ready files, or pushed straight back into Descript.

## Why it works

The audio file and the video file are the **same episode** — they share the
same spoken words. So every clip ("from *here* to *there*") can be moved from
audio to video in one of two ways:

| Situation | Mode | How |
|---|---|---|
| The audio is the **extracted audio of the video** (one shared timeline) | `identity` | Copy the timecodes 1:1 — exact. |
| The audio and video are **separate recordings/captures** | `align` | Find the clip's words in the video transcript and read off the matching video timecodes. |

The tool auto-picks: give it a video transcript and it aligns; don't and it copies 1:1.

Where AI-only attempts fail is the timecode math — so here the clip positions are
computed **deterministically**, and AI is only (optionally) used as the delivery
mechanism to place the finished cut list into Descript.

## What you get out

For each run it can produce:

- **EDL** (`.edl`) — import into Premiere, DaVinci Resolve, Final Cut, Pro Tools…
- **FCPXML** (`.fcpxml`) — import into Final Cut / Resolve.
- **Markers CSV** (`.csv`) — a clean shot list with timecodes for the editor.
- **JSON** — the structured result (clips + mode + any warnings).
- **Directly into Descript** — a new composition in the video project, created via the official [Descript API](https://docs.descriptapi.com) (`--push`).

## Install

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone https://github.com/carronch/descript-clip-mirror.git
cd descript-clip-mirror
pnpm install      # or: npm install
pnpm build        # or: npm run build
```

Then run it as `node dist/cli.js …` (all examples below use this), or `pnpm dev …` during development.

## Step-by-step

### Step 1 — Export the clips from the audio project

In Descript, open the **audio** project and export the composition that holds
your clips as a timeline: **File → Export → Timeline export → Final Cut Pro XML**.
Save it as e.g. `audio.fcpxml`.

(An `.edl` timeline export works too, as does a hand-made `clips.json` —
see [Input formats](#input-formats).)

### Step 2 — Decide which situation you're in

- **Same recording?** If the audio project's media is literally the video's
  audio track (one shared timeline), you're done collecting inputs — go to Step 3.
- **Separate recordings?** (e.g. the audio is a podcast feed and the video was
  captured separately, with different start points): also export a **transcript**
  of each project — Descript: **File → Export → Transcript**. Word-level JSON
  gives the best accuracy; SRT or VTT also work.

### Step 3 — Run the mirror

**Same recording — exact 1:1 copy:**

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

The mirrored clips land in `out/`, ready to import into your editor. If any
clip couldn't be located in the video transcript, it's flagged with a ⚠ so you
can fix those few by hand instead of all of them.

### Step 4 (optional) — Push straight into the Descript video project

This creates the composition **inside Descript** for you, using Descript's
official API (`POST /v1/jobs/agent`): the tool sends your exact, pre-computed
cut list and waits until Descript reports the job finished.

1. Get an API key from Descript (Account → API) and put it in `.env`:

   ```bash
   cp .env.example .env    # then edit .env and set DESCRIPT_API_KEY=…
   ```

2. Find the **video project's id**: open the video project in your browser —
   the id is the part after `web.descript.com/` in the URL.

3. Do a dry run first (prints the exact API request, sends nothing):

   ```bash
   node dist/cli.js \
     --clips audio.fcpxml \
     --video-transcript video.json \
     --push --project <VIDEO_PROJECT_ID> \
     --name "Highlights" \
     --dry-run
   ```

4. Happy with it? Drop `--dry-run` and run it again. The tool starts the job,
   polls it until it completes, and prints a link to the project.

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

- **How `--push` works under the hood:** Descript's API has no endpoint that
  creates a composition from raw time ranges directly, so the push goes through
  Descript's agent endpoint (`POST /v1/jobs/agent`) with a one-shot instruction
  containing your exact cut list. The timecodes are computed by this tool, not
  by the AI — but the final placement is executed by Descript's agent, so spot-check
  the resulting composition. Endpoints and the instruction template live in
  [`src/descript/client.ts`](src/descript/client.ts); use `--dry-run` to see the
  exact request before sending.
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
