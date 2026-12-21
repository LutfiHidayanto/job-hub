"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

import { isDark, parseTheme, THEME_KEY, type Theme } from "@/lib/theme";

const NEXT: Record<Theme, Theme> = { system: "light", light: "dark", dark: "system" };
const LABEL: Record<Theme, string> = { system: "System", light: "Light", dark: "Dark" };
const QUERY = "(prefers-color-scheme: dark)";

function read(): Theme {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

function paint(theme: Theme): void {
  document.documentElement.classList.toggle("dark", isDark(theme, matchMedia(QUERY).matches));
}

function subscribe(onChange: () => void): () => void {
  const media = matchMedia(QUERY);
  const follow = () => {
    paint(read());
    onChange();
  };
  window.addEventListener("storage", follow);
  window.addEventListener("themechange", follow);
  media.addEventListener("change", follow);
  return () => {
    window.removeEventListener("storage", follow);
    window.removeEventListener("themechange", follow);
    media.removeEventListener("change", follow);
  };
}

/** Cycles System, Light, Dark. */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;

  function change() {
    const next = NEXT[theme];
    try {
      if (next === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage is blocked: the choice lasts until the page closes.
    }
    paint(next);
    window.dispatchEvent(new Event("themechange"));
  }

  return (
    <button
      type="button"
      onClick={change}
      className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground md:min-h-0"
      aria-label={`Theme: ${LABEL[theme]}. Switch to ${LABEL[NEXT[theme]]}`}
      title={`Theme: ${LABEL[theme]}`}
    >
      <Icon className="size-4" aria-hidden />
      <span className="hidden sm:inline">{LABEL[theme]}</span>
    </button>
  );
}
