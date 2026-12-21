import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "@/lib/auth";
import { getPreferences, listStagesWithCounts } from "@/lib/settings";
import { getKit, getSavedCoverLetter } from "@/lib/kit";
import {
  addAnswer,
  addStage,
  deleteAnswer,
  deleteStage,
  moveStage,
  renameStage,
  saveCoverLetterTemplate,
  saveMatchProfile,
  savePreferences,
} from "./actions";

let token: string | undefined;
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

describe("settings access", () => {
  it.each([
    ["savePreferences", () => savePreferences(1, new FormData())],
    ["saveMatchProfile", () => saveMatchProfile(1, new FormData())],
    ["saveCoverLetterTemplate", () => saveCoverLetterTemplate(1, new FormData())],
    ["addAnswer", () => addAnswer(new FormData())],
    ["deleteAnswer", () => deleteAnswer(1)],
    ["getKit", () => getKit()],
    ["getSavedCoverLetter", () => getSavedCoverLetter(1)],
    ["addStage", () => addStage(new FormData())],
    ["renameStage", () => renameStage(1, new FormData())],
    ["moveStage", () => moveStage(1, 1, false)],
    ["deleteStage", () => deleteStage(1, false)],
    ["getPreferences", () => getPreferences()],
    ["listStagesWithCounts", () => listStagesWithCounts()],
  ])("%s redirects without a session", async (_name, call) => {
    await expect(call()).rejects.toThrow("redirect /login");
    expect(getDb).not.toHaveBeenCalled();
  });

  it("rejects bad input", async () => {
    token = createSession();
    await expect(savePreferences(0, new FormData())).rejects.toThrow("Invalid id");
    await expect(saveMatchProfile(0, new FormData())).rejects.toThrow("Invalid id");
    await expect(saveCoverLetterTemplate(0, new FormData())).rejects.toThrow("Invalid id");
    await expect(deleteAnswer(0)).rejects.toThrow("Invalid id");
    await expect(addAnswer(new FormData())).rejects.toThrow("Invalid answer");
    const tooLong = new FormData();
    tooLong.set("template", "x".repeat(6000));
    await expect(saveCoverLetterTemplate(1, tooLong)).rejects.toThrow("Template too long");
    await expect(renameStage(1.5, new FormData())).rejects.toThrow("Invalid id");
    await expect(moveStage(-1, 1, false)).rejects.toThrow("Invalid id");
    await expect(deleteStage(Number.NaN, false)).rejects.toThrow("Invalid id");
    await expect(moveStage(1, 2 as 1, false)).rejects.toThrow("Invalid step");
    await expect(addStage(new FormData())).rejects.toThrow("Invalid stage name");
    expect(getDb).not.toHaveBeenCalled();
  });
});
