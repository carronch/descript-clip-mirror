import type { MirroredClip } from "../types.js";

/**
 * Thin client for the Descript API (beta).
 *
 * ⚠️ The Descript API is in beta and its exact request/response shapes can
 * change. Every endpoint path and field name used here is centralized in
 * `ENDPOINTS` and the payload builders below so you can adjust them in one
 * place against the current docs (https://docs.descriptapi.com). Use
 * `dryRun: true` to inspect the exact request this tool would send before
 * letting it hit the network.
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

const ENDPOINTS = {
  createComposition: (projectId: string) => `/v1/projects/${projectId}/compositions`,
  publishComposition: (projectId: string, compositionId: string) =>
    `/v1/projects/${projectId}/compositions/${compositionId}/publish`,
};

export class DescriptClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly dryRun: boolean;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: DescriptClientOptions) {
    if (!opts.apiKey) throw new Error("DescriptClient requires an apiKey.");
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? process.env.DESCRIPT_API_BASE ?? "https://api.descript.com").replace(/\/$/, "");
    this.dryRun = opts.dryRun ?? false;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  /**
   * Build the request that creates a new composition in `projectId` (the video
   * project) containing the mirrored clips against the video source media.
   */
  buildCreateCompositionRequest(
    projectId: string,
    name: string,
    videoSourceId: string,
    clips: MirroredClip[],
  ): PreparedRequest {
    const body = {
      name,
      clips: clips.map((c, i) => ({
        name: c.label ?? `Clip ${i + 1}`,
        source_id: videoSourceId,
        start: round(c.start),
        end: round(c.end),
      })),
    };
    return {
      method: "POST",
      url: this.baseUrl + ENDPOINTS.createComposition(projectId),
      headers: this.headers(),
      body,
    };
  }

  async createComposition(
    projectId: string,
    name: string,
    videoSourceId: string,
    clips: MirroredClip[],
  ): Promise<unknown> {
    const req = this.buildCreateCompositionRequest(projectId, name, videoSourceId, clips);
    return this.send(req);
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

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Hide the bearer token when echoing a request for dry-run output. */
function redact(req: PreparedRequest): PreparedRequest {
  return { ...req, headers: { ...req.headers, Authorization: "Bearer ***" } };
}
