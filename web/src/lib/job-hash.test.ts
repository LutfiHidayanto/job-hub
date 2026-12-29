import { drizzle } from "drizzle-orm/neon-http";
import { describe, expect, it } from "vitest";

import { jobs } from "@/db/schema";

import { jobHash, storedHash } from "./job-hash";

const job = { company: "Acme", title: "QA", track: "id_private", location: "Jakarta Selatan, DKI Jakarta" };
const built = (location: string) => drizzle.mock().select({ hash: storedHash({ ...job, location }) }).from(jobs).toSQL();

describe("storedHash", () => {
  it("is today's hash when the place reads the same as before", () => {
    expect(built("Jakarta").params).toEqual([jobHash({ ...job, location: "Jakarta" })]);
  });

  it("looks for a row saved under the old hash first", () => {
    const { sql, params } = built(job.location);
    expect(sql).toContain("coalesce((select old.dedupe_hash");
    expect(params).toHaveLength(2);
    expect(params[1]).toBe(jobHash({ ...job, location: "Jakarta" }));
    expect(params[0]).not.toBe(params[1]);
  });
});
