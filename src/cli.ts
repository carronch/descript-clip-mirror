#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { Command } from "commander";
import { loadClips } from "./parse/clips.js";
import { loadTranscript } from "./parse/transcript.js";
import { mirror } from "./mirror.js";
import { emitEdl } from "./emit/edl.js";
import { emitFcpxml } from "./emit/fcpxml.js";
import { emitMarkersCsv } from "./emit/markers.js";
import { emitJson } from "./emit/json.js";
import { DescriptClient } from "./descript/client.js";
import type { MirrorMode, WordTimeline } from "./types.js";

const program = new Command();

program
  .name("descript-clip-mirror")
  .description("Mirror the clips you cut in a Descript audio project onto the matching video project.")
  .requiredOption("-c, --clips <file>", "audio-project clips: .json, .fcpxml or .edl")
  .option("-a, --audio-transcript <file>", "audio transcript (.json/.srt/.vtt) — needed for align mode")
  .option("-v, --video-transcript <file>", "video transcript (.json/.srt/.vtt) — triggers align mode")
  .option("-m, --mode <mode>", "force 'identity' or 'align' (default: auto)")
  .option("-p, --pad <seconds>", "pad each clip by N seconds on both ends", "0")
  .option("--fps <fps>", "frame rate for EDL/FCPXML/timecode", "30")
  .option("-f, --format <list>", "output formats: edl,fcpxml,csv,json", "edl,csv,json")
  .option("-o, --out <dir>", "output directory", "out")
  .option("--video-src <path>", "video media path/URL for FCPXML output")
  .option("--push", "create the composition in Descript via the API")
  .option("--project <id>", "Descript video project id (with --push)")
  .option("--name <name>", "composition name (with --push)", "Mirrored from audio")
  .option("--dry-run", "with --push, print the API request instead of sending it")
  .action(run);

async function run(opts: Record<string, string | boolean>): Promise<void> {
  const fps = Number(opts.fps);
  const pad = Number(opts.pad);
  const mode = opts.mode as MirrorMode | undefined;
  if (mode && mode !== "identity" && mode !== "align") {
    fail(`--mode must be 'identity' or 'align', got '${mode}'.`);
  }

  const clips = loadClips(String(opts.clips), { fps });
  const audioWords: WordTimeline | undefined = opts.audioTranscript
    ? loadTranscript(String(opts.audioTranscript))
    : undefined;
  const videoWords: WordTimeline | undefined = opts.videoTranscript
    ? loadTranscript(String(opts.videoTranscript))
    : undefined;

  const result = mirror(clips, { mode, audioWords, videoWords, pad });

  console.log(`Loaded ${clips.length} clip(s). Mirror mode: ${result.mode}.`);
  if (result.mode === "align" && !videoWords) {
    fail("align mode requires --video-transcript.");
  }
  for (const w of result.warnings) console.warn(`  ⚠ ${w}`);
  const fallbacks = result.clips.filter((c) => c.fallback).length;
  if (fallbacks > 0) {
    console.warn(`  ⚠ ${fallbacks} clip(s) could not be aligned and kept audio timecodes — review these.`);
  }

  // Write file outputs.
  const formats = String(opts.format)
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const outDir = String(opts.out);
  mkdirSync(outDir, { recursive: true });
  const stem = basename(String(opts.clips), extname(String(opts.clips)));

  for (const fmt of formats) {
    const { name, content } = renderFormat(fmt, result, { fps, stem, videoSrc: opts.videoSrc as string | undefined });
    const file = join(outDir, name);
    writeFileSync(file, content);
    console.log(`  ✓ wrote ${file}`);
  }

  // Optional API push.
  if (opts.push) {
    await pushToDescript(result.clips, {
      project: opts.project as string | undefined,
      name: String(opts.name),
      dryRun: Boolean(opts.dryRun),
    });
  }
}

function renderFormat(
  fmt: string,
  result: ReturnType<typeof mirror>,
  ctx: { fps: number; stem: string; videoSrc?: string },
): { name: string; content: string } {
  switch (fmt) {
    case "edl":
      return { name: `${ctx.stem}.mirrored.edl`, content: emitEdl(result.clips, { fps: ctx.fps, title: ctx.stem }) };
    case "fcpxml":
      return {
        name: `${ctx.stem}.mirrored.fcpxml`,
        content: emitFcpxml(result.clips, { fps: ctx.fps, src: ctx.videoSrc }),
      };
    case "csv":
      return { name: `${ctx.stem}.mirrored.csv`, content: emitMarkersCsv(result.clips, ctx.fps) };
    case "json":
      return { name: `${ctx.stem}.mirrored.json`, content: emitJson(result) };
    default:
      fail(`Unknown format '${fmt}'. Use edl, fcpxml, csv or json.`);
  }
}

async function pushToDescript(
  clips: ReturnType<typeof mirror>["clips"],
  opts: { project?: string; name: string; dryRun: boolean },
): Promise<void> {
  const apiKey = process.env.DESCRIPT_API_KEY;
  if (!apiKey) fail("--push needs DESCRIPT_API_KEY in the environment (copy .env.example to .env).");
  if (!opts.project) fail("--push needs --project <videoProjectId>.");

  const client = new DescriptClient({ apiKey: apiKey!, dryRun: opts.dryRun });
  console.log(opts.dryRun ? "Dry run — building Descript API request…" : "Pushing composition to Descript…");
  const job = await client.createComposition(opts.project!, opts.name, clips);
  console.log(JSON.stringify(job, null, 2));
  if (opts.dryRun || !job.job_id) return;

  console.log(`Waiting for Descript job ${job.job_id}…`);
  const done = await client.waitForJob(job.job_id);
  console.log(`Job finished (state: ${done.job_state ?? "unknown"}).`);
  if (done.result?.agent_response) console.log(done.result.agent_response);
  if (job.project_url) console.log(`Open the project: ${job.project_url}`);
}

function fail(msg: string): never {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

program.parseAsync().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
