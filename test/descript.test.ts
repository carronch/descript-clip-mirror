import { describe, it, expect } from "vitest";
import { DescriptClient } from "../src/descript/client.js";
import type { MirroredClip } from "../src/types.js";

const clips: MirroredClip[] = [
  { id: "clip-1", sourceId: "clip-1", label: "moment one", start: 13.6, end: 17.2 },
];

describe("DescriptClient", () => {
  it("builds a create-composition request with the mirrored clips", () => {
    const client = new DescriptClient({ apiKey: "k", baseUrl: "https://api.example.com" });
    const req = client.buildCreateCompositionRequest("proj1", "My Comp", "src1", clips);
    expect(req.method).toBe("POST");
    expect(req.url).toBe("https://api.example.com/v1/projects/proj1/compositions");
    expect(req.headers.Authorization).toBe("Bearer k");
    const body = req.body as { name: string; clips: Array<Record<string, unknown>> };
    expect(body.name).toBe("My Comp");
    expect(body.clips[0]).toMatchObject({ name: "moment one", source_id: "src1", start: 13.6, end: 17.2 });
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
    const res = (await client.createComposition("p", "n", "s", clips)) as {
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
      fetchImpl: (async () => new Response(JSON.stringify({ id: "comp1" }), { status: 201 })) as typeof fetch,
    });
    const res = (await client.createComposition("p", "n", "s", clips)) as { id: string };
    expect(res.id).toBe("comp1");
  });

  it("throws on API errors", async () => {
    const client = new DescriptClient({
      apiKey: "k",
      fetchImpl: (async () => new Response("nope", { status: 401, statusText: "Unauthorized" })) as typeof fetch,
    });
    await expect(client.createComposition("p", "n", "s", clips)).rejects.toThrow(/401/);
  });
});
