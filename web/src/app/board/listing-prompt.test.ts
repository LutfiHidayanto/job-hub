import { beforeEach, describe, expect, it, vi } from "vitest";

import { listingPrompt } from "./actions";

const fetchPage = vi.fn<(address: string) => Promise<string>>();
const getApplication = vi.fn();
vi.mock("@/db", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/fetch-page", () => ({ fetchPage: (address: string) => fetchPage(address) }));
vi.mock("@/lib/board", () => ({ getApplication: (id: number) => getApplication(id) }));
vi.mock("@/lib/session", () => ({ requireSession: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const application = {
  title: "Backend Developer",
  company: "Acme",
  applyUrl: "https://jobs.example.com/1",
  snippet: "Stored excerpt",
};
const listing = `<script type="application/ld+json">{"@type":"JobPosting","description":"The whole listing"}</script>`;

beforeEach(() => {
  fetchPage.mockReset();
  getApplication.mockReset();
  getApplication.mockResolvedValue(application);
});

describe("listingPrompt", () => {
  it("uses the full text of the listing page", async () => {
    fetchPage.mockResolvedValue(listing);
    const result = await listingPrompt(3);
    expect(fetchPage).toHaveBeenCalledWith(application.applyUrl);
    expect(result.full).toBe(true);
    expect(result.prompt).toContain("The whole listing");
  });

  it("falls back to the stored excerpt and says so", async () => {
    fetchPage.mockRejectedValue(new Error("The site answered 403"));
    const result = await listingPrompt(3);
    expect(result.full).toBe(false);
    expect(result.prompt).toContain("Stored excerpt");
  });

  it("never fetches LinkedIn", async () => {
    for (const applyUrl of ["https://www.linkedin.com/jobs/view/1", "https://id.linkedin.com/jobs/view/1"]) {
      getApplication.mockResolvedValue({ ...application, applyUrl });
      expect((await listingPrompt(3)).full).toBe(false);
    }
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it("refuses an application that does not exist", async () => {
    getApplication.mockResolvedValue(undefined);
    await expect(listingPrompt(3)).rejects.toThrow();
  });
});
