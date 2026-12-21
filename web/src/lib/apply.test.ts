import { describe, expect, it } from "vitest";

import { checkEventIds, checkPrevious, pendingDocuments, planApply, safeListingUrl, todayJakarta, type Stage } from "./apply";

const stages: Stage[] = [
  { id: 1, name: "Saved", position: 1 },
  { id: 2, name: "Applied", position: 2 },
  { id: 3, name: "Interview", position: 5 },
  { id: 4, name: "Rejected", position: 8 },
];

describe("todayJakarta", () => {
  it("uses the Jakarta date, which is ahead of UTC", () => {
    expect(todayJakarta(new Date("2026-12-21T20:30:00Z"))).toBe("2026-12-22");
    expect(todayJakarta(new Date("2026-12-21T10:00:00Z"))).toBe("2026-12-21");
  });
});

describe("planApply", () => {
  const base = { stages, feedStatus: "new", application: null, today: "2026-12-22" };

  it("creates the application in the Applied stage for a job that was never saved", () => {
    const plan = planApply(base);
    expect(plan).toMatchObject({ changed: true, stageId: 2, hadApplication: false, writeSave: true });
    expect(plan.previous).toEqual({ feedStatus: "new", stageId: null, appliedAt: null });
  });

  it("moves a saved application forward and keeps an applied date it already has", () => {
    const plan = planApply({ ...base, feedStatus: "saved", application: { stageId: 1, appliedAt: "2026-12-01" } });
    expect(plan).toMatchObject({ changed: true, stageId: 2, hadApplication: true, writeSave: false, appliedAt: "2026-12-01" });
    expect(plan.previous).toEqual({ feedStatus: "saved", stageId: 1, appliedAt: "2026-12-01" });
  });

  it("sets today's date when the application has none", () => {
    const plan = planApply({ ...base, feedStatus: "saved", application: { stageId: 1, appliedAt: null } });
    expect(plan.appliedAt).toBe("2026-12-22");
  });

  it("never moves an application that is already at or past Applied", () => {
    for (const stageId of [2, 3]) {
      const plan = planApply({ ...base, feedStatus: "saved", application: { stageId, appliedAt: "2026-12-01" } });
      expect(plan.changed).toBe(false);
    }
  });

  it("never moves a closed application back", () => {
    const plan = planApply({ ...base, feedStatus: "saved", application: { stageId: 4, appliedAt: null } });
    expect(plan.changed).toBe(false);
  });

  it("falls back to the second open stage when no stage is named Applied", () => {
    const renamed = stages.map((s) => (s.name === "Applied" ? { ...s, name: "Sent" } : s));
    expect(planApply({ ...base, stages: renamed }).stageId).toBe(2);
    expect(planApply({ ...base, stages: [{ id: 9, name: "Only", position: 1 }] }).stageId).toBe(9);
  });
});

describe("checkPrevious", () => {
  it("accepts what planApply produces", () => {
    expect(checkPrevious({ feedStatus: "new", stageId: null, appliedAt: null }, 2)).toBe(true);
    expect(checkPrevious({ feedStatus: "saved", stageId: 1, appliedAt: "2026-12-01" }, 2)).toBe(true);
  });

  it("rejects anything else, since it comes from the browser", () => {
    for (const bad of [
      null,
      {},
      { feedStatus: "other", stageId: null, appliedAt: null },
      { feedStatus: "new", stageId: "1", appliedAt: null },
      { feedStatus: "new", stageId: 0, appliedAt: null },
      { feedStatus: "new", stageId: null, appliedAt: "tomorrow" },
      { feedStatus: "new", stageId: null, appliedAt: "2026-02-30" },
    ]) {
      expect(checkPrevious(bad, 2)).toBe(false);
    }
    expect(checkPrevious({ feedStatus: "new", stageId: null, appliedAt: null }, 0)).toBe(false);
  });
});

describe("pendingDocuments", () => {
  const now = new Date("2026-12-22T00:00:00Z");
  const docs = [
    { docName: "KTP", category: "General", status: "ready", expiryDate: null },
    { docName: "SKCK", category: "CPNS", status: "ready", expiryDate: "2026-06-01" },
    { docName: "Ijazah", category: "CPNS", status: "needs_update", expiryDate: null },
    { docName: "Surat sehat", category: "BUMN", status: "missing", expiryDate: null },
    { docName: "NPWP", category: "General", status: "missing", expiryDate: null },
  ];

  it("lists documents that are not ready or are expired, with the reason", () => {
    expect(pendingDocuments(docs, now, ["CPNS", "General"])).toEqual([
      { docName: "SKCK", reason: "expired" },
      { docName: "Ijazah", reason: "needs update" },
      { docName: "NPWP", reason: "missing" },
    ]);
  });

  it("limits to the given categories", () => {
    expect(pendingDocuments(docs, now, ["BUMN"])).toEqual([{ docName: "Surat sehat", reason: "missing" }]);
  });
});

describe("safeListingUrl", () => {
  it("allows web links only", () => {
    expect(safeListingUrl("https://example.com/job?id=1")).toBe("https://example.com/job?id=1");
    expect(safeListingUrl("http://example.com")).toBe("http://example.com/");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "file:///etc/passwd", "not a url", ""]) {
      expect(safeListingUrl(bad)).toBeNull();
    }
  });
});

describe("checkEventIds", () => {
  it("accepts a few positive integers and nothing else", () => {
    expect(checkEventIds([])).toBe(true);
    expect(checkEventIds([5, 6])).toBe(true);
    for (const bad of [null, "1", [0], [1.5], ["1"], [1, 2, 3, 4, 5], [2 ** 31]]) expect(checkEventIds(bad)).toBe(false);
  });
});
