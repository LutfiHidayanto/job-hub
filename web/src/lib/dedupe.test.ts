import { describe, expect, it } from "vitest";

import { dedupeHash } from "./dedupe";

// Outputs of dedupe_hash() in ingest/src/jobhub_ingest/normalize.py.
describe("dedupeHash matches ingest", () => {
  it.each([
    ["Acme Inc.", "Full-Stack Developer (Remote)", "remote", "ffd79b6339f7bd2925653525ce637a5d6bbe69101e8fdd50c99dbae83ddc16cb"],
    ["PT Maju Jaya Tbk", "Back End Engineer - Fully Remote", "Jakarta", "40b930f5c14a159363a21aa9acd635b68fc89ea3d91d610a301b8d727a4bc298"],
    ["Globex, LLC", "C#/.NET Developer [Remote, APAC]", "remote", "ab7c29c62358024cff30af74a88d0c5154b9671a336e3bbf976c9de2e0b9c485"],
    ["Société Générale", "Développeur Front end — Remote", "remote", "206c6f4195cd9157e14c7d986467f5a8fbe51af4ab1918e8e65a09cd76537823"],
    ["Kementerian X", "Pranata Komputer Ahli Pertama", "Yogyakarta, Jawa", "4ef7374866ee59e8243c4a8f04eb678fe6b643776515b2c9b07aa86effafe781"],
    ["Co", "ＱＡ　Engineer | remote", "", "55cea83b2d890eca533ee5f8d1409b70723fadd89c7e1c9db7d34d3b4e0be524"],
    ["Initech Pte Ltd", "Frontend Engineer, Rémote backend", "remote", "9d953f8aa9af002da1f711a3819f789f541bdf14e555daaecb36fdb1b8c65513"],
  ])("%s / %s", (company, title, place, hash) => {
    expect(dedupeHash(company, title, place)).toBe(hash);
  });
});
