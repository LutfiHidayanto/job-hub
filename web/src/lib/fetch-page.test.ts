import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchPage, publicUrl } from "./fetch-page";

const fetch = vi.fn();
vi.stubGlobal("fetch", fetch);
afterEach(() => fetch.mockReset());

const page = (body: string, type = "text/html; charset=utf-8") =>
  new Response(body, { headers: { "content-type": type } });
const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

describe("publicUrl", () => {
  it.each([
    "ftp://example.com/job",
    "file:///etc/passwd",
    "http://localhost/",
    "http://app.localhost/",
    "http://printer.local/",
    "http://db.internal./",
    "http://intranet/",
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://0x7f.1/",
    "http://169.254.169.254/latest/meta-data",
    "http://10.0.0.1/",
    "http://[::1]/",
    "https://example.com:8443/",
    "https://user:pw@example.com/",
    "not a url",
  ])("refuses %s", (url) => {
    expect(publicUrl(url)).toBeNull();
  });

  it("accepts an ordinary address", () => {
    expect(publicUrl("https://jobs.example.com/1?a=b")?.hostname).toBe("jobs.example.com");
  });
});

describe("fetchPage", () => {
  it("returns the HTML, following redirects", async () => {
    fetch.mockResolvedValueOnce(redirect("/final")).mockResolvedValueOnce(page("<title>x</title>"));
    expect(await fetchPage("https://example.com/job")).toBe("<title>x</title>");
    expect(String(fetch.mock.calls[1][0])).toBe("https://example.com/final");
  });

  it("refuses a redirect to a private address without requesting it", async () => {
    fetch.mockResolvedValueOnce(redirect("http://127.0.0.1/admin"));
    await expect(fetchPage("https://example.com/job")).rejects.toThrow("not allowed");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("gives up on a redirect loop", async () => {
    fetch.mockImplementation(async () => redirect("/again"));
    await expect(fetchPage("https://example.com/job")).rejects.toThrow("redirects");
  });

  it.each([
    ["an error status", new Response("", { status: 404 })],
    ["a PDF", page("%PDF", "application/pdf")],
    ["a huge page", page("a".repeat(3_000_000))],
  ])("refuses %s", async (_name, response) => {
    fetch.mockResolvedValueOnce(response);
    await expect(fetchPage("https://example.com/job")).rejects.toThrow();
  });
});
