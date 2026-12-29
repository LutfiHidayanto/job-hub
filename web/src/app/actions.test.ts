import { drizzle } from "drizzle-orm/neon-http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "@/lib/auth";
import { getJob, listJobs } from "@/lib/jobs";
import { parseFilters } from "@/lib/feed";
import { applyToJob, blockCompany, setApplyEmail, dismissJob, saveJob, setCvVersion, undoApply, undoDismiss, undoSave, unblockCompany } from "./actions";

let token: string | undefined;
const readApplyState = vi.fn();
vi.mock("@/lib/apply-db", () => ({ readApplyState: (...args: unknown[]) => readApplyState(...args) }));
const getDb = vi.fn(() => {
  throw new Error("database reached");
});
vi.mock("@/db", () => ({ getDb: () => getDb() }));
vi.mock("next/cache", () => ({ io: async () => {}, refresh: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (token ? { value: token } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

beforeEach(() => {
  token = undefined;
  getDb.mockClear();
  vi.stubEnv("APP_PASSWORD", "correct horse battery");
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
});
afterEach(() => vi.unstubAllEnvs());

describe("saveJob", () => {
  it("never puts a new application in a closed stage", async () => {
    token = createSession();
    const db = drizzle.mock();
    let statements: { sql: string; params: unknown[] }[] = [];
    Object.assign(db, {
      batch: async (queries: { toSQL?: () => (typeof statements)[number]; getQuery?: () => (typeof statements)[number] }[]) => {
        statements = queries.map((query) => (query.toSQL ?? query.getQuery)!.call(query));
      },
    });
    getDb.mockReturnValueOnce(db as never);
    await saveJob(1);
    expect(statements[2].sql).toContain("not in");
    expect(statements[2].params).toEqual(expect.arrayContaining(["Rejected", "Ghosted"]));
  });
});

function mockBatch() {
  const db = drizzle.mock();
  const statements: { sql: string; params: unknown[] }[] = [];
  Object.assign(db, {
    batch: async (queries: { toSQL?: () => (typeof statements)[number]; getQuery?: () => (typeof statements)[number] }[]) => {
      statements.push(...queries.map((query) => (query.toSQL ?? query.getQuery)!.call(query)));
      return queries.map((_, i) => [{ id: 100 + i }]);
    },
  });
  getDb.mockReturnValueOnce(db as never);
  return statements;
}

describe("feedback events", () => {
  it("saving records a save event in the same batch, only for a job that is not saved yet", async () => {
    token = createSession();
    const statements = mockBatch();
    await saveJob(7);
    expect(statements).toHaveLength(3);
    // Before the status changes, so pressing Save twice records one event.
    expect(statements[0].sql).toContain('insert into "job_events"');
    expect(statements[0].sql).toContain("'save'");
    expect(statements[0].sql).toContain('"feed_status" <> $');
    expect(statements[0].params).toEqual([7, "saved"]);
    expect(statements[1].sql).toContain('update "jobs"');
  });

  it("dismissing records an event only for a job that was still new, before the status changes", async () => {
    token = createSession();
    const statements = mockBatch();
    await dismissJob(7);
    expect(statements).toHaveLength(2);
    expect(statements[0].sql).toContain('insert into "job_events"');
    expect(statements[0].sql).toContain('"feed_status" = $');
    expect(statements[0].sql).toContain("'dismiss'");
    expect(statements[0].params).toEqual([7, "new"]);
    expect(statements[1].sql).toContain('update "jobs"');
  });
});

describe("undo", () => {
  it("undoing a save removes an untouched application, its save event and the saved status, in that order", async () => {
    token = createSession();
    const statements = mockBatch();
    await undoSave(7);
    expect(statements).toHaveLength(3);
    // 1. Only an application nobody has worked on is deleted.
    expect(statements[0].sql).toContain('delete from "applications"');
    for (const untouched of ["cv_version\" is null", "applied_at\" is null", "stage_notes\" is null"]) {
      expect(statements[0].sql).toContain(untouched);
    }
    // 2. Then the latest save event, only when no application is left.
    expect(statements[1].sql).toContain('delete from "job_events"');
    expect(statements[1].sql).toContain("max(id)");
    expect(statements[1].sql).toContain("'save'");
    expect(statements[1].sql).toContain("not exists");
    // 3. Then the job goes back to the feed, only when no application is left.
    expect(statements[2].sql).toContain('update "jobs"');
    expect(statements[2].sql).toContain('"feed_status" = $');
    expect(statements[2].sql).toContain("not exists");
  });

  it("undoing a dismiss restores a dismissed job and drops its latest dismiss event", async () => {
    token = createSession();
    const statements = mockBatch();
    await undoDismiss(7);
    expect(statements).toHaveLength(2);
    // The event goes first, while the job is still dismissed.
    expect(statements[0].sql).toContain('delete from "job_events"');
    expect(statements[0].sql).toContain("max(id)");
    expect(statements[0].sql).toContain("'dismiss'");
    expect(statements[0].sql).toContain("feed_status = 'dismissed'");
    expect(statements[1].sql).toContain('update "jobs"');
    expect(statements[1].params).toEqual(expect.arrayContaining(["new", "dismissed", 7]));
  });
});

const STAGES = [
  { id: 1, name: "Saved", position: 1 },
  { id: 2, name: "Applied", position: 2 },
  { id: 3, name: "Interview", position: 5 },
  { id: 4, name: "Rejected", position: 8 },
];

describe("applyToJob", () => {
  it("saves, moves to Applied and dates a job that was never saved, with save and stage events", async () => {
    token = createSession();
    readApplyState.mockResolvedValueOnce({ stages: STAGES, feedStatus: "new", application: null });
    const statements = mockBatch();
    const result = await applyToJob(7);
    expect(result).toMatchObject({ changed: true, stage: "Applied", movedTo: 2 });
    expect(result.previous).toEqual({ feedStatus: "new", stageId: null, appliedAt: null });
    expect(statements[0].sql).toContain('update "jobs"');
    expect(statements[1].sql).toContain('insert into "applications"');
    expect(statements[1].sql).toContain("on conflict");
    expect(statements[1].params).toEqual(expect.arrayContaining([7, 2]));
    expect(statements.slice(2).map((s) => s.params)).toEqual([[7, "save"], [7, "stage", "Applied"]]);
    // The ids of the two events come back so Undo can remove exactly them.
    expect(result.eventIds).toEqual([102, 103]);
  });

  it("writes only a stage event when the job was already saved", async () => {
    token = createSession();
    readApplyState.mockResolvedValueOnce({
      stages: STAGES,
      feedStatus: "saved",
      application: { stageId: 1, appliedAt: null },
    });
    const statements = mockBatch();
    await applyToJob(7);
    expect(statements.slice(2).map((s) => s.params)).toEqual([[7, "stage", "Applied"]]);
  });

  it("writes nothing when the application is already further along", async () => {
    token = createSession();
    readApplyState.mockResolvedValueOnce({
      stages: STAGES,
      feedStatus: "saved",
      application: { stageId: 3, appliedAt: "2026-12-01" },
    });
    const statements = mockBatch();
    const result = await applyToJob(7);
    expect(result.changed).toBe(false);
    expect(statements).toHaveLength(0);
  });

  it("fails for a job that does not exist", async () => {
    token = createSession();
    readApplyState.mockResolvedValueOnce({ stages: STAGES, feedStatus: null, application: null });
    getDb.mockReturnValueOnce(drizzle.mock() as never);
    await expect(applyToJob(7)).rejects.toThrow("Job not found");
  });
});

describe("undoApply", () => {
  it("for a job that had no application: deletes only Apply's own events, then an untouched application, then restores the status", async () => {
    token = createSession();
    const statements = mockBatch();
    await undoApply(7, 2, { feedStatus: "new", stageId: null, appliedAt: null }, [11, 12]);
    expect(statements).toHaveLength(3);
    expect(statements[0].sql).toContain('delete from "job_events"');
    expect(statements[0].sql).toContain('"id" in');
    expect(statements[0].params).toEqual(expect.arrayContaining([7, 11, 12]));
    // The events follow the same rule as the application: only while it is still untouched.
    expect(statements[0].sql).toContain("exists");
    for (const untouched of ["stage_notes", "next_action_note", "next_action_date", "deadline_at", "cover_letter"]) {
      expect(statements[0].sql).toContain(`"${untouched}" is null`);
    }
    expect(statements[1].sql).toContain('delete from "applications"');
    for (const untouched of ["stage_notes", "next_action_note", "next_action_date", "deadline_at", "cover_letter"]) {
      expect(statements[1].sql).toContain(`"${untouched}" is null`);
    }
    expect(statements[1].params).toEqual(expect.arrayContaining([7, 2]));
    expect(statements[2].sql).toContain('update "jobs"');
    expect(statements[2].params).toEqual(expect.arrayContaining(["new", "saved"]));
  });

  it("for a saved application: restores the status, then the old stage and date, only while still Applied", async () => {
    token = createSession();
    const statements = mockBatch();
    await undoApply(7, 2, { feedStatus: "saved", stageId: 1, appliedAt: null }, [12]);
    expect(statements).toHaveLength(3);
    expect(statements[0].sql).toContain('delete from "job_events"');
    expect(statements[0].params).not.toContain("stage");
    expect(statements[1].sql).toContain('update "jobs"');
    expect(statements[2].sql).toContain('update "applications"');
    expect(statements[2].params).toEqual(expect.arrayContaining([1, null, 7, 2]));
  });

  it.each([
    [{ feedStatus: "x", stageId: null, appliedAt: null }, [1]],
    [{ feedStatus: "new", stageId: "1", appliedAt: null }, [1]],
    [null, [1]],
    [{ feedStatus: "new", stageId: null, appliedAt: null }, [0]],
    [{ feedStatus: "new", stageId: null, appliedAt: null }, "1"],
    [{ feedStatus: "new", stageId: null, appliedAt: null }, [1, 2, 3, 4, 5]],
  ])("rejects a bad undo token", async (previous, ids) => {
    token = createSession();
    await expect(undoApply(7, 2, previous as never, ids as never)).rejects.toThrow("Invalid undo");
    expect(getDb).not.toHaveBeenCalled();
  });
});

describe("setCvVersion", () => {
  it("trims, caps at 200 characters, and stores an empty value as null", async () => {
    token = createSession();
    const db = drizzle.mock();
    const queries: { sql: string; params: unknown[] }[] = [];
    Object.assign(db, {
      update: (table: unknown) => {
        const real = drizzle.mock().update(table as never);
        return {
          set: (values: unknown) => ({
            where: (cond: unknown) => ({
              returning: async () => {
                queries.push(
                  (real.set(values as never).where(cond as never) as never as { toSQL: () => (typeof queries)[number] }).toSQL(),
                );
                return [{ id: 1 }];
              },
            }),
          }),
        };
      },
    });
    getDb.mockReturnValueOnce(db as never).mockReturnValueOnce(db as never).mockReturnValueOnce(db as never);
    await setCvVersion(7, "  v3 backend  ");
    await setCvVersion(7, "   ");
    await setCvVersion(7, "x".repeat(500));
    expect(queries[0].params[0]).toBe("v3 backend");
    expect(queries[1].params[0]).toBeNull();
    expect(String(queries[2].params[0])).toHaveLength(200);
  });
});

describe("setApplyEmail", () => {
  it("rejects anything that is not one plain address before touching the database", async () => {
    token = createSession();
    for (const bad of ["nope", "a@b.com, c@d.com", "x@y.com\nBcc: z@w.com"]) {
      const data = new FormData();
      data.set("applyEmail", bad);
      await expect(setApplyEmail(1, data)).rejects.toThrow("Invalid email");
    }
    expect(getDb).not.toHaveBeenCalled();
  });
});

describe("feed access", () => {
  it.each([
    ["saveJob", () => saveJob(1)],
    ["dismissJob", () => dismissJob(1)],
    ["undoSave", () => undoSave(1)],
    ["applyToJob", () => applyToJob(1)],
    ["undoApply", () => undoApply(1, 2, { feedStatus: "new", stageId: null, appliedAt: null }, [1])],
    ["setCvVersion", () => setCvVersion(1, "v1")],
    ["setApplyEmail", () => setApplyEmail(1, new FormData())],
    ["undoDismiss", () => undoDismiss(1)],
    ["blockCompany", () => blockCompany(1)],
    ["unblockCompany", () => unblockCompany(1)],
    ["listJobs", () => listJobs(parseFilters({}))],
    ["getJob", () => getJob(1)],
  ])("%s redirects without a session", async (_name, call) => {
    await expect(call()).rejects.toThrow("redirect /login");
    expect(getDb).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Number.NaN, "1" as unknown as number])("rejects job id %s", async (id) => {
    token = createSession();
    await expect(saveJob(id)).rejects.toThrow("Invalid id");
    await expect(dismissJob(id)).rejects.toThrow("Invalid id");
    await expect(undoSave(id)).rejects.toThrow("Invalid id");
    await expect(setApplyEmail(id, new FormData())).rejects.toThrow("Invalid id");
    await expect(undoDismiss(id)).rejects.toThrow("Invalid id");
    await expect(blockCompany(id)).rejects.toThrow("Invalid id");
    await expect(unblockCompany(id)).rejects.toThrow("Invalid id");
    await expect(getJob(id)).rejects.toThrow("Invalid id");
    expect(getDb).not.toHaveBeenCalled();
  });
});
