/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import { defaultFilter } from "cmdk";
import {
  COMMAND_PALETTE_ENTRIES,
  getModelSearchKeywords,
} from "@/lib/command-palette/catalog";
import { en } from "@/lib/i18n/dictionaries/en";

function searchIds(query: string): string[] {
  return COMMAND_PALETTE_ENTRIES.filter((entry) => {
    const label = en[entry.labelKey];
    return defaultFilter(label, query, entry.keywords) > 0;
  }).map((entry) => entry.id);
}

describe("command palette catalog", () => {
  it("shows all three theme options when searching everyday theme terms", () => {
    for (const term of ["theme", "appearance", "color", "mode", "display"]) {
      const matches = searchIds(term);
      expect(matches, `query "${term}" should include light theme`).toContain(
        "theme-light",
      );
      expect(matches, `query "${term}" should include dark theme`).toContain(
        "theme-dark",
      );
      expect(matches, `query "${term}" should include system theme`).toContain(
        "theme-system",
      );
    }
  });

  it("matches specific theme intents cleanly", () => {
    expect(searchIds("dark")).toContain("theme-dark");
    expect(searchIds("night")).toContain("theme-dark");
    expect(searchIds("light")).toContain("theme-light");
    expect(searchIds("bright")).toContain("theme-light");
    expect(searchIds("system")).toContain("theme-system");
    expect(searchIds("auto")).toContain("theme-system");
  });

  it("matches plain-language queries for navigation, layout, and settings", () => {
    expect(searchIds("voice")).toContain("voice-mode");
    expect(searchIds("mic")).toContain("voice-mode");
    expect(searchIds("speak")).toContain("voice-mode");
    expect(searchIds("sidebar")).toContain("toggle-sidebar");
    expect(searchIds("menu")).toContain("toggle-sidebar");
    expect(searchIds("compare")).toContain("layout-arena");
    expect(searchIds("side by side")).toContain("layout-arena");
    expect(searchIds("single")).toContain("layout-direct");
    expect(searchIds("thinking")).toContain("select-model");
    expect(searchIds("web search")).toContain("select-model");
    expect(searchIds("language")).toContain("settings-general");
    expect(searchIds("memory")).toContain("settings-general");
    expect(searchIds("notifications")).toContain("settings-general");
    expect(searchIds("api")).toContain("settings-api-keys");
    expect(searchIds("openai")).toContain("settings-api-keys");
    expect(searchIds("claude")).toContain("settings-api-keys");
    expect(searchIds("gemini")).toContain("settings-api-keys");
    expect(searchIds("ollama")).toContain("settings-local-models");
    expect(searchIds("local")).toContain("settings-local-models");
    expect(searchIds("offline")).toContain("settings-local-models");
    expect(searchIds("about")).toContain("settings-about");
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
