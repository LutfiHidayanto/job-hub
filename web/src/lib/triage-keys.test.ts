import { describe, expect, it } from "vitest";

import { keyAction, moveIndex } from "./triage-keys";

const press = (key: string, extra: Record<string, unknown> = {}) => keyAction({ key, target: { tagName: "BODY" }, ...extra });

describe("keyAction", () => {
  it("maps the triage keys", () => {
    expect(press("j")).toBe("next");
    expect(press("k")).toBe("prev");
    expect(press("s")).toBe("save");
    expect(press("a")).toBe("apply");
    expect(press("d")).toBe("dismiss");
    expect(press("b")).toBe("block");
    expect(press("o")).toBe("open");
    expect(press("Enter")).toBe("detail");
    expect(press("z")).toBe("undo");
    expect(press("?")).toBe("help");
    expect(press("Escape")).toBe("close");
  });

  it("works with Caps Lock on", () => {
    expect(press("S")).toBe("save");
    expect(press("D")).toBe("dismiss");
    expect(press("Z")).toBe("undo");
  });

  it("ignores other keys and any key with a modifier", () => {
    expect(press("x")).toBeNull();
    expect(press("s", { ctrlKey: true })).toBeNull();
    expect(press("d", { metaKey: true })).toBeNull();
    expect(press("j", { altKey: true })).toBeNull();
  });

  it("stays out of the way while typing", () => {
    for (const tagName of ["INPUT", "TEXTAREA", "SELECT"]) {
      expect(keyAction({ key: "s", target: { tagName } })).toBeNull();
    }
    expect(keyAction({ key: "d", target: { tagName: "DIV", isContentEditable: true } })).toBeNull();
  });

  it("leaves Enter to a focused link, button or menu", () => {
    expect(keyAction({ key: "Enter", target: { tagName: "A" } })).toBeNull();
    expect(keyAction({ key: "Enter", target: { tagName: "BUTTON" } })).toBeNull();
    expect(keyAction({ key: "Enter", target: { tagName: "SUMMARY" } })).toBeNull();
    expect(keyAction({ key: "j", target: { tagName: "BUTTON" } })).toBe("next");
  });

  it("works with no target", () => {
    expect(keyAction({ key: "j" })).toBe("next");
  });
});

describe("moveIndex", () => {
  it("starts at the first row going down and the last going up", () => {
    expect(moveIndex(5, -1, 1)).toBe(0);
    expect(moveIndex(5, -1, -1)).toBe(4);
  });

  it("moves by one and stops at the ends", () => {
    expect(moveIndex(5, 2, 1)).toBe(3);
    expect(moveIndex(5, 2, -1)).toBe(1);
    expect(moveIndex(5, 4, 1)).toBe(4);
    expect(moveIndex(5, 0, -1)).toBe(0);
  });

  it("has no row to move to in an empty list", () => {
    expect(moveIndex(0, -1, 1)).toBe(-1);
  });
});
