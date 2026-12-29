/** Keyboard shortcuts for working through the Feed. Pure, so the rules can be tested. */

export type KeyAction =
  | "next"
  | "prev"
  | "save"
  | "apply"
  | "dismiss"
  | "block"
  | "open"
  | "detail"
  | "undo"
  | "help"
  | "close";

const KEYS: Record<string, KeyAction> = {
  j: "next",
  k: "prev",
  s: "save",
  a: "apply",
  d: "dismiss",
  b: "block",
  o: "open",
  Enter: "detail",
  z: "undo",
  "?": "help",
  Escape: "close",
};

type Target = { tagName?: string; isContentEditable?: boolean } | null;

/** What a key press means, or null when it isn't ours (a modifier is held, or you're typing). */
export function keyAction(event: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: Target;
}): KeyAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  // Caps Lock or Shift must not break the letters; named keys and ? stay as they are.
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const action = Object.hasOwn(KEYS, key) ? KEYS[key] : null;
  if (!action) return null;
  const tag = event.target?.tagName?.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.target?.isContentEditable) return null;
  // Enter on a focused link, button or menu already does its own thing.
  if (action === "detail" && (tag === "A" || tag === "BUTTON" || tag === "SUMMARY")) return null;
  return action;
}

/** The row to highlight after moving: -1 means none yet; stops at both ends. */
export function moveIndex(length: number, current: number, delta: 1 | -1): number {
  if (length === 0) return -1;
  if (current < 0) return delta === 1 ? 0 : length - 1;
  return Math.min(length - 1, Math.max(0, current + delta));
}
