import { describe, it, expect } from "vitest";
import { buildCutListPrompt, DescriptClient } from "../src/descript/client.js";
import type { MirroredClip } from "../src/types.js";

const clips: MirroredClip[] = [
  { id: "clip-1", sourceId: "clip-1", label: "moment one", start: 13.6, end: 17.2 },
  { id: "clip-2", sourceId: "clip-2", start: 18.4, end: 20.2 },
];

describe("DescriptClient", () => {
  it("builds an agent request that carries the exact cut list", () => {
    const client = new DescriptClient({ apiKey: "k", baseUrl: "https://api.example.com/v1" });
    const req = client.buildCreateCompositionRequest("proj1", "My Comp", clips);
    expect(req.method).toBe("POST");
    expect(req.url).toBe("https://api.example.com/v1/jobs/agent");
    expect(req.headers.Authorization).toBe("Bearer k");
    const body = req.body as { project_id: string; prompt: string };
    expect(body.project_id).toBe("proj1");
    expect(body.prompt).toContain('"My Comp"');
    expect(body.prompt).toContain("from 13.600s to 17.200s");
    expect(body.prompt).toContain('"moment one"');
    expect(body.prompt).toContain("from 18.400s to 20.200s");
  });

  it("prompt lists clips in order and forbids changing anything else", () => {
    const prompt = buildCutListPrompt("Highlights", clips);
    expect(prompt.indexOf("13.600")).toBeLessThan(prompt.indexOf("18.400"));
    expect(prompt).toMatch(/do not .*modify any other composition/i);
  });

  it("dry-run returns the request and redacts the token instead of sending", async () => {
    let called = false;
    const client = new DescriptClient({
      apiKey: "secret",
      dryRun: true,
      fetchImpl: (async () => {
        called = true;
        return new Response("{}");
      }) as typeof fetch,
    });
    const res = (await client.createComposition("p", "n", clips)) as unknown as {
      dryRun: boolean;
      request: { headers: Record<string, string> };
    };
    expect(called).toBe(false);
    expect(res.dryRun).toBe(true);
    expect(res.request.headers.Authorization).toBe("Bearer ***");
  });

  it("sends and parses a real response when not in dry-run", async () => {
    const client = new DescriptClient({
      apiKey: "k",
      fetchImpl: (async () =>
        new Response(JSON.stringify({ job_id: "job1", project_url: "https://web.descript.com/p" }), {
          status: 201,
        })) as typeof fetch,
    });
    const res = await client.createComposition("p", "n", clips);
    expect(res.job_id).toBe("job1");
  });

  it("polls a job until it leaves the running states", async () => {
    const states = ["running", "running", "stopped"];
    const client = new DescriptClient({
      apiKey: "k",
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({ job_id: "job1", job_state: states.shift(), result: { agent_response: "done" } }),
        )) as typeof fetch,
    });
    const job = await client.waitForJob("job1", { intervalMs: 1 });
    expect(job.job_state).toBe("stopped");
    expect(job.result?.agent_response).toBe("done");
  });

  it("throws on API errors", async () => {
    const client = new DescriptClient({
      apiKey: "k",
      fetchImpl: (async () => new Response("nope", { status: 401, statusText: "Unauthorized" })) as typeof fetch,
    });
    await expect(client.createComposition("p", "n", clips)).rejects.toThrow(/401/);
  });
});
