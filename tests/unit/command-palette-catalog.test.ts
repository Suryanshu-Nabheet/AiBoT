/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import {
  COMMAND_PALETTE_ENTRIES,
  getModelSearchKeywords,
  rankCommandEntries,
} from "@/lib/command-palette/catalog";
import { en } from "@/lib/i18n/dictionaries/en";

function searchIds(query: string): string[] {
  return rankCommandEntries(
    COMMAND_PALETTE_ENTRIES,
    query,
    (entry) => en[entry.labelKey],
  ).map((entry) => entry.id);
}

describe("command palette catalog", () => {
  it("returns ONLY Light Mode for 'light' and ONLY Dark Mode for 'dark'", () => {
    expect(searchIds("light")).toEqual(["theme-light"]);
    expect(searchIds("light mode")).toEqual(["theme-light"]);
    expect(searchIds("dark")).toEqual(["theme-dark"]);
    expect(searchIds("dark mode")).toEqual(["theme-dark"]);
    expect(searchIds("system")).toEqual(["theme-system"]);
    expect(searchIds("auto")).toEqual(["theme-system"]);
  });

  it("shows ONLY the three theme options for theme/appearance/color", () => {
    for (const term of ["theme", "appearance", "color"]) {
      const matches = searchIds(term);
      expect(new Set(matches)).toEqual(
        new Set(["theme-light", "theme-dark", "theme-system"]),
      );
    }
    expect(searchIds("theme")[0]).toBe("theme-system");
  });

  it("does not leak unrelated actions from scattered-letter matching", () => {
    expect(searchIds("light")).not.toContain("toggle-sidebar");
    expect(searchIds("light")).not.toContain("select-model");
    expect(searchIds("light")).not.toContain("layout-direct");
    expect(searchIds("openai")).toEqual(["settings-api-keys"]);
    expect(searchIds("claude")).toEqual(["settings-api-keys"]);
    expect(searchIds("gemini")).toEqual(["settings-api-keys"]);
    expect(searchIds("ollama")).toEqual(["settings-local-models"]);
    expect(searchIds("sidebar")).toEqual(["toggle-sidebar"]);
    expect(searchIds("menu")).toEqual(["toggle-sidebar"]);
    expect(searchIds("compare")).toEqual(["layout-arena"]);
    expect(searchIds("side by side")).toEqual(["layout-arena"]);
    expect(searchIds("voice")).toContain("voice-mode");
    expect(searchIds("voice")[0]).toBe("voice-mode");
    expect(searchIds("thinking")).toEqual(["select-model"]);
    expect(searchIds("web search")).toEqual(["select-model"]);
    expect(searchIds("language")).toEqual(["settings-general"]);
    expect(searchIds("memory")).toEqual(["settings-general"]);
    expect(searchIds("notifications")).toEqual(["settings-general"]);
    expect(searchIds("about")).toEqual(["settings-about"]);
    expect(searchIds("model")[0]).toBe("select-model");
  });

  it("builds searchable keywords for local, free, and provider models", () => {
    const localKeywords = getModelSearchKeywords({
      id: "ollama/qwen3.5:2b",
      name: "qwen3.5:2b",
      provider: "ollama",
    });
    expect(localKeywords).toContain("local");
    expect(localKeywords).toContain("ollama");
    expect(localKeywords).toContain("offline");

    const platformKeywords = getModelSearchKeywords({
      id: "openrouter/free",
      name: "OpenRouter Free (Free)",
      provider: "platform",
    });
    expect(platformKeywords).toContain("free");
    expect(platformKeywords).toContain("platform");
    expect(platformKeywords).toContain("openrouter");
  });
});
