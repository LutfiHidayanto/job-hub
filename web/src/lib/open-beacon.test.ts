import { afterEach, describe, expect, it, vi } from "vitest";

import { reportOpen } from "./open-beacon";

afterEach(() => vi.unstubAllGlobals());

describe("reportOpen", () => {
  it("sends the job id as JSON to /api/events", async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal("navigator", { sendBeacon });
    reportOpen(12);
    expect(sendBeacon).toHaveBeenCalledOnce();
    const [url, blob] = sendBeacon.mock.calls[0] as unknown as [string, Blob];
    expect(url).toBe("/api/events");
    expect(blob.type).toBe("application/json");
    expect(JSON.parse(await blob.text())).toEqual({ jobId: 12 });
  });

  it("never throws, so a click always follows its link", () => {
    vi.stubGlobal("navigator", {
      sendBeacon: () => {
        throw new Error("blocked");
      },
    });
    expect(() => reportOpen(1)).not.toThrow();
    vi.stubGlobal("navigator", {});
    expect(() => reportOpen(1)).not.toThrow();
  });
});
