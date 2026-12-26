/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import * as React from "react";

type Theme = "light" | "dark" | "system";
type ResolvedTheme = "light" | "dark";

export type ThemeProviderProps = {
  children: React.ReactNode;
  attribute?: "class" | string;
  defaultTheme?: Theme;
  enableSystem?: boolean;
  disableTransitionOnChange?: boolean;
  storageKey?: string;
};

type ThemeContextValue = {
  theme: string | undefined;
  setTheme: (theme: string) => void;
  resolvedTheme: ResolvedTheme | undefined;
  systemTheme: ResolvedTheme | undefined;
  themes: string[];
};

const ThemeContext = React.createContext<ThemeContextValue | undefined>(
  undefined,
);

const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)";
const DEFAULT_THEMES = ["light", "dark", "system"];

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia(COLOR_SCHEME_QUERY).matches ? "dark" : "light";
}

function applyThemeToDocument(
  resolved: ResolvedTheme,
  attribute: string,
  disableTransitionOnChange: boolean,
) {
  const root = document.documentElement;
  let styleEl: HTMLStyleElement | null = null;
  if (disableTransitionOnChange) {
    styleEl = document.createElement("style");
    styleEl.appendChild(
      document.createTextNode(
        "*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}",
      ),
    );
    document.head.appendChild(styleEl);
  }

  if (attribute === "class") {
    root.classList.remove("light", "dark");
    root.classList.add(resolved);
  } else {
    root.setAttribute(attribute, resolved);
  }
  root.style.colorScheme = resolved;

  if (styleEl) {
    void window.getComputedStyle(document.body);
    window.setTimeout(() => styleEl?.remove(), 1);
  }
}

export function ThemeProvider({
  children,
  attribute = "class",
  defaultTheme = "dark",
  enableSystem = true,
  disableTransitionOnChange = false,
  storageKey = "theme",
}: ThemeProviderProps) {
  const [theme, setThemeState] = React.useState<string>(defaultTheme);
  const [systemTheme, setSystemTheme] = React.useState<
    ResolvedTheme | undefined
  >(undefined);
  const [mounted, setMounted] = React.useState(false);

  // Sync from localStorage & prefers-color-scheme after hydration.
  React.useEffect(() => {
    setMounted(true);
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(storageKey);
    } catch {
      stored = null;
    }
    const nextTheme =
      stored === "light" || stored === "dark" || stored === "system"
        ? stored
        : defaultTheme;
    setThemeState(nextTheme);
    setSystemTheme(getSystemTheme());
  }, [defaultTheme, storageKey]);

  const resolvedTheme: ResolvedTheme | undefined = !mounted
    ? undefined
    : theme === "system" && enableSystem
      ? (systemTheme ?? getSystemTheme())
      : theme === "light"
        ? "light"
        : "dark";

  React.useEffect(() => {
    if (!mounted || !resolvedTheme) return;
    applyThemeToDocument(resolvedTheme, attribute, disableTransitionOnChange);
  }, [attribute, disableTransitionOnChange, mounted, resolvedTheme]);

  React.useEffect(() => {
    if (!enableSystem) return;
    const media = window.matchMedia(COLOR_SCHEME_QUERY);
    const handleChange = () => setSystemTheme(getSystemTheme());
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [enableSystem]);

  React.useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== storageKey) return;
      if (
        event.newValue === "light" ||
        event.newValue === "dark" ||
        event.newValue === "system"
      ) {
        setThemeState(event.newValue);
      } else {
        setThemeState(defaultTheme);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [defaultTheme, storageKey]);

  const setTheme = React.useCallback(
    (next: string) => {
      setThemeState(next);
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // Ignore storage write failures (e.g. private browsing restrictions).
      }
    },
    [storageKey],
  );

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      resolvedTheme,
      systemTheme,
      themes: enableSystem ? DEFAULT_THEMES : ["light", "dark"],
    }),
    [enableSystem, resolvedTheme, setTheme, systemTheme, theme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: undefined,
      setTheme: () => {},
      resolvedTheme: undefined,
      systemTheme: undefined,
      themes: DEFAULT_THEMES,
    };
  }
  return ctx;
}
