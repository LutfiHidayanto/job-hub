import { describe, expect, it, vi } from "vitest";

import { sendBulk, sendClip, type ClipJob } from "./clip-api";

const settings = { baseUrl: "https://hub.example", token: "t".repeat(32) };
const job: ClipJob = {
  url: "https://jobs.example.com/1",
  title: "QA",
  company: "Acme",
  track: "remote",
  location: "",
  salaryRaw: "",
  description: "",
  postedAt: "",
  deadline: "",
};
const reply = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("sendClip", () => {
  it("posts the job with the bearer token and returns the board path", async () => {
    const fetchFn = reply(200, { id: 7, path: "/board/7" });
    expect(await sendClip(settings, job, fetchFn)).toEqual({ ok: true, path: "/board/7" });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://hub.example/api/clip");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${settings.token}`);
    expect(JSON.parse(init.body as string)).toEqual(job);
  });

  it("says the token was refused on 401, without echoing it", async () => {
    const result = await sendClip(settings, job, reply(401, { error: "Unauthorized" }));
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("token") });
    expect(JSON.stringify(result)).not.toContain(settings.token);
  });

  it("passes on the server's message for a bad clip", async () => {
    expect(await sendClip(settings, job, reply(400, { error: "Invalid track" }))).toEqual({ ok: false, error: "Invalid track" });
  });

  it("explains an unreachable site and an odd answer", async () => {
    const down = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await sendClip(settings, job, down)).toMatchObject({ ok: false, error: expect.stringContaining("reach") });
    expect(await sendClip(settings, job, reply(500, "x"))).toEqual({ ok: false, error: "The Job Hub answered 500." });
    // A path that isn't a board page is not trusted.
    expect(await sendClip(settings, job, reply(200, { path: "https://evil.example" }))).toMatchObject({ ok: false });
  });
});

describe("sendBulk", () => {
  const jobs = [{ url: "https://id.jobstreet.com/job/1", title: "QA", company: "Acme", location: "Jakarta", postedAt: "2026-12-17" }];

  it("posts the jobs and returns the counts", async () => {
    const fetchFn = reply(200, { received: 1, skipped: 0, offTopic: 0, added: 1 });
    expect(await sendBulk(settings, jobs, fetchFn)).toEqual({ ok: true, received: 1, skipped: 0, offTopic: 0, updated: 0, added: 1 });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://hub.example/api/clip/bulk");
    expect(JSON.parse(init.body as string)).toEqual({ jobs });
  });

  it("explains a refused token, a server error and an unreachable site", async () => {
    expect(await sendBulk(settings, jobs, reply(401, {}))).toMatchObject({ ok: false, error: expect.stringContaining("token") });
    expect(await sendBulk(settings, jobs, reply(400, { error: "At most 100 jobs at a time" }))).toEqual({ ok: false, error: "At most 100 jobs at a time" });
    expect(await sendBulk(settings, jobs, reply(200, { nonsense: true }))).toMatchObject({ ok: false });
    const down = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await sendBulk(settings, jobs, down)).toMatchObject({ ok: false, error: expect.stringContaining("reach") });
  });
});
