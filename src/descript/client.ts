import type { MirroredClip } from "../types.js";

/**
 * Thin client for the Descript API (https://docs.descriptapi.com).
 *
 * The documented import endpoint (`POST /v1/jobs/import/project_media`) can
 * add media and whole-file compositions, but its clips carry no time ranges —
 * it cannot express "from 13.6s to 17.2s". The endpoint that *can* execute a
 * precise cut list on an existing project is the agent endpoint
 * (`POST /v1/jobs/agent`), which takes a one-shot natural-language prompt.
 *
 * So the split of labor is: this tool computes the exact video timecodes
 * deterministically (identity or transcript alignment — the part "ask ChatGPT"
 * gets wrong), and the agent merely executes that explicit cut list. Jobs are
 * asynchronous: the response carries a `job_id` to poll via `GET /v1/jobs/{id}`.
 *
 * Endpoint paths and the prompt builder are centralized here so they can be
 * adjusted in one place if the API changes. Use `dryRun: true` to inspect the
 * exact request before letting it hit the network.
 */

export interface DescriptClientOptions {
  apiKey: string;
  baseUrl?: string;
  /** When true, requests are returned/logged instead of sent. */
  dryRun?: boolean;
  fetchImpl?: typeof fetch;
}

export interface PreparedRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

export interface AgentJob {
  job_id: string;
  project_id?: string;
  project_url?: string;
  job_state?: string;
  result?: { agent_response?: string };
}

const ENDPOINTS = {
  agent: () => `/jobs/agent`,
  job: (jobId: string) => `/jobs/${jobId}`,
};

const DEFAULT_BASE = "https://descriptapi.com/v1";

export class DescriptClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly dryRun: boolean;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: DescriptClientOptions) {
    if (!opts.apiKey) throw new Error("DescriptClient requires an apiKey.");
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? process.env.DESCRIPT_API_BASE ?? DEFAULT_BASE).replace(/\/$/, "");
    this.dryRun = opts.dryRun ?? false;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  /**
   * Build the agent request that creates a composition named `name` in
   * `projectId` (the video project) from an explicit, already-computed cut
   * list. The prompt is one-shot and self-contained, per the agent docs.
   */
  buildCreateCompositionRequest(projectId: string, name: string, clips: MirroredClip[]): PreparedRequest {
    const body = {
      project_id: projectId,
      prompt: buildCutListPrompt(name, clips),
    };
    return {
      method: "POST",
      url: this.baseUrl + ENDPOINTS.agent(),
      headers: this.headers(),
      body,
    };
  }

  /**
   * Kick off the composition-creating agent job. Returns the job descriptor
   * (`job_id`, `project_url`, …); pass the id to `waitForJob` to block until
   * the edit lands.
   */
  async createComposition(projectId: string, name: string, clips: MirroredClip[]): Promise<AgentJob> {
    const req = this.buildCreateCompositionRequest(projectId, name, clips);
    return (await this.send(req)) as AgentJob;
  }

  /** Fetch the current state of a job. */
  async getJob(jobId: string): Promise<AgentJob> {
    const req: PreparedRequest = {
      method: "GET",
      url: this.baseUrl + ENDPOINTS.job(jobId),
      headers: this.headers(),
    };
    return (await this.send(req)) as AgentJob;
  }

  /** Poll a job until it leaves the running states (or the timeout passes). */
  async waitForJob(jobId: string, opts: { intervalMs?: number; timeoutMs?: number } = {}): Promise<AgentJob> {
    const interval = opts.intervalMs ?? 5000;
    const deadline = Date.now() + (opts.timeoutMs ?? 10 * 60 * 1000);
    for (;;) {
      const job = await this.getJob(jobId);
      const state = (job.job_state ?? "").toLowerCase();
      if (state && !["queued", "pending", "running", "in_progress"].includes(state)) return job;
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for Descript job ${jobId} (last state: ${state || "unknown"}).`);
      }
      await sleep(interval);
    }
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
  }

  private async send(req: PreparedRequest): Promise<unknown> {
    if (this.dryRun) return { dryRun: true, request: redact(req) };
    const res = await this.fetchImpl(req.url, {
      method: req.method,
      headers: req.headers,
      body: req.body == null ? undefined : JSON.stringify(req.body),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Descript API ${res.status} ${res.statusText}: ${text}`);
    }
    return text ? JSON.parse(text) : {};
  }
}

/**
 * The one-shot instruction for the agent. Everything is explicit — exact
 * ranges in seconds, ordering, and a "change nothing else" guard — because the
 * agent endpoint does not support follow-up conversation.
 */
export function buildCutListPrompt(name: string, clips: MirroredClip[]): string {
  const lines = clips.map((c, i) => {
    const label = c.label ? ` — "${c.label}"` : "";
    return `${i + 1}. from ${fmt(c.start)}s to ${fmt(c.end)}s${label}`;
  });
  return [
    `Create a new composition in this project named "${name}".`,
    `Build it from this project's main video media by adding the following clips, in this order, using these exact time ranges measured from the start of the source media:`,
    ...lines,
    `Use the exact start and end times given — do not trim, extend, or "improve" any clip, and do not modify any other composition or media in the project.`,
  ].join("\n");
}

function fmt(n: number): string {
  return (Math.round(n * 1000) / 1000).toFixed(3);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Hide the bearer token when echoing a request for dry-run output. */
function redact(req: PreparedRequest): PreparedRequest {
  return { ...req, headers: { ...req.headers, Authorization: "Bearer ***" } };
}
