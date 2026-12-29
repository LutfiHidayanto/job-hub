import type { IncomingMessage } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchPage, isPublicAddress, publicLookup, publicUrl, toResponse } from "./fetch-page";

const fetch = vi.fn();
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

describe("resolved addresses", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "::ffff:127.0.0.1",
    "fd00::1",
    "fe80::1",
    "2002:7f00:1::",
    "2001:0:4136:e378:8000:63bf:3fff:fdd2",
    "2001:db8::1",
  ])("refuses %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each(["93.184.216.34", "2606:4700::1111"])("accepts %s", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it("refuses a name that resolves to this machine", async () => {
    const error = await new Promise((resolve) => publicLookup("localhost", {}, resolve));
    expect(String(error)).toContain("not allowed");
  });
});

describe("fetchPage", () => {
  it("returns the HTML, following redirects", async () => {
    fetch.mockResolvedValueOnce(redirect("/final")).mockResolvedValueOnce(page("<title>x</title>"));
    expect(await fetchPage("https://example.com/job", fetch)).toBe("<title>x</title>");
    expect(String(fetch.mock.calls[1][0])).toBe("https://example.com/final");
  });

  it("refuses a redirect to a private address without requesting it", async () => {
    fetch.mockResolvedValueOnce(redirect("http://127.0.0.1/admin"));
    await expect(fetchPage("https://example.com/job", fetch)).rejects.toThrow("not allowed");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("gives up on a redirect loop", async () => {
    fetch.mockImplementation(async () => redirect("/again"));
    await expect(fetchPage("https://example.com/job", fetch)).rejects.toThrow("redirects");
  });

  it("uses the page's own character set", async () => {
    const latin = new Response(new Uint8Array([0x3c, 0x62, 0x3e, 0xe9]), {
      headers: { "content-type": "text/html; charset=windows-1252" },
    });
    fetch.mockResolvedValueOnce(latin);
    expect(await fetchPage("https://example.com/job", fetch)).toBe("<b>é");
  });

  it.each([
    ["an error status", new Response("", { status: 404 })],
    ["a PDF", page("%PDF", "application/pdf")],
    ["a huge page", page("a".repeat(3_000_000))],
  ])("refuses %s", async (_name, response) => {
    fetch.mockResolvedValueOnce(response);
    await expect(fetchPage("https://example.com/job", fetch)).rejects.toThrow();
  });
});

describe("toResponse", () => {
  const answer = (statusCode: number) => {
    const destroy = vi.fn();
    return { message: { statusCode, headers: {}, destroy } as unknown as IncomingMessage, destroy };
  };

  // Response itself throws a RangeError on these, which used to escape and leave the request hanging.
  it.each([999, 199, 205])("names the odd status %i and lets go of the connection", (status) => {
    const { message, destroy } = answer(status);
    expect(() => toResponse(message)).toThrow(`The site answered ${status}`);
    expect(destroy).toHaveBeenCalled();
  });

  it("passes an ordinary failure on", () => {
    expect(toResponse(answer(404).message).status).toBe(404);
  });
});
