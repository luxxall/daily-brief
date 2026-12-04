"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

type ThemeOverride = "light" | "dark" | null;
type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "color-scheme";
const LIGHT_THEME_COLOR = "#F5F5F7";
const DARK_THEME_COLOR = "#0A0A0C";

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function readStoredTheme(): ThemeOverride {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    if (value === "light" || value === "dark") {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

function applyThemeToDocument(override: ThemeOverride): void {
  const root = document.documentElement;
  const colorSchemeMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]'
  );
  const themeColorMetas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]'
  );

  if (override === "light" || override === "dark") {
    root.dataset.theme = override;
    colorSchemeMeta?.setAttribute("content", override);
    const hex = override === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
    themeColorMetas.forEach((meta) => {
      meta.setAttribute("content", hex);
      meta.removeAttribute("media");
    });
    return;
  }

  delete root.dataset.theme;
  colorSchemeMeta?.setAttribute("content", "light dark");

  const systemHex =
    getSystemTheme() === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
  themeColorMetas.forEach((meta, index) => {
    if (index === 0) {
      meta.setAttribute("media", "(prefers-color-scheme: light)");
      meta.setAttribute("content", LIGHT_THEME_COLOR);
    } else if (index === 1) {
      meta.setAttribute("media", "(prefers-color-scheme: dark)");
      meta.setAttribute("content", DARK_THEME_COLOR);
    } else {
      meta.setAttribute("content", systemHex);
    }
  });
}

export function ThemeToggle() {
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const syncFromEnvironment = () => {
      const stored = readStoredTheme();
      applyThemeToDocument(stored);
      setResolvedTheme(stored ?? (mediaQuery.matches ? "dark" : "light"));
    };

    syncFromEnvironment();

    const handleMediaChange = () => {
      const stored = readStoredTheme();
      // Keep any explicit user override; only re-resolve when following OS.
      if (!stored) {
        setResolvedTheme(mediaQuery.matches ? "dark" : "light");
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        syncFromEnvironment();
      }
    };

    mediaQuery.addEventListener("change", handleMediaChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      mediaQuery.removeEventListener("change", handleMediaChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const handleToggle = () => {
    const systemTheme = getSystemTheme();
    const current = resolvedTheme ?? systemTheme;
    const nextTarget: ResolvedTheme = current === "dark" ? "light" : "dark";

    // Two-state toggle: if target matches OS, revert to system default;
    // otherwise store explicit override in localStorage.
    const nextOverride: ThemeOverride =
      nextTarget === systemTheme ? null : nextTarget;

    try {
      if (nextOverride) {
        window.localStorage.setItem(STORAGE_KEY, nextOverride);
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Apply theme in-memory even if storage is blocked.
    }

    applyThemeToDocument(nextOverride);
    setResolvedTheme(nextTarget);
  };

  const isDark = resolvedTheme === "dark";
  const label = isDark
    ? "Przełącz na tryb jasny"
    : "Przełącz na tryb ciemny";

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-secondary shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-line-strong hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {resolvedTheme === null ? (
        <span className="h-[18px] w-[18px]" aria-hidden="true" />
      ) : isDark ? (
        <Sun className="h-[18px] w-[18px]" strokeWidth={1.85} aria-hidden="true" />
      ) : (
        <Moon className="h-[18px] w-[18px]" strokeWidth={1.85} aria-hidden="true" />
      )}
    </button>
  );
}
