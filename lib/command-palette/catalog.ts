/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import type { SettingsSection } from "@/lib/settings-sections";
import type { TranslationKey } from "@/lib/i18n/dictionaries/en";

export type CommandGroupId = "actions" | "appearance" | "layout" | "settings";

export type CommandActionId =
  | "new-chat"
  | "voice-mode"
  | "select-model"
  | "toggle-sidebar"
  | "theme-light"
  | "theme-dark"
  | "theme-system"
  | "layout-direct"
  | "layout-arena"
  | "settings-general"
  | "settings-models"
  | "settings-api-keys"
  | "settings-local-models"
  | "settings-about";

export type CommandPaletteEntry = {
  id: CommandActionId;
  group: CommandGroupId;
  labelKey: TranslationKey;
  keywords: string[];
  shortcutKey?: string;
  settingsSection?: SettingsSection;
};

export const COMMAND_PALETTE_ENTRIES: CommandPaletteEntry[] = [
  {
    id: "new-chat",
    group: "actions",
    labelKey: "command.newChat",
    keywords: [
      "new",
      "start",
      "create",
      "fresh",
      "reset",
      "conversation",
      "chat",
    ],
  },
  {
    id: "voice-mode",
    group: "actions",
    labelKey: "command.voiceMode",
    keywords: [
      "voice",
      "speak",
      "talk",
      "mic",
      "microphone",
      "audio",
      "dictate",
      "speech",
    ],
  },
  {
    id: "select-model",
    group: "actions",
    labelKey: "command.selectModel",
    shortcutKey: "/",
    keywords: [
      "model",
      "models",
      "switch model",
      "change model",
      "thinking",
      "reasoning",
      "web search",
      "search web",
    ],
  },
  {
    id: "toggle-sidebar",
    group: "actions",
    labelKey: "command.toggleSidebar",
    shortcutKey: "B",
    keywords: ["sidebar", "menu", "panel", "drawer", "collapse", "expand"],
  },
  {
    id: "theme-light",
    group: "appearance",
    labelKey: "command.theme.light",
    keywords: ["theme", "appearance", "color", "light", "bright", "day", "sun"],
  },
  {
    id: "theme-dark",
    group: "appearance",
    labelKey: "command.theme.dark",
    keywords: ["theme", "appearance", "color", "dark", "night", "dim", "moon"],
  },
  {
    id: "theme-system",
    group: "appearance",
    labelKey: "command.theme.system",
    keywords: [
      "theme",
      "appearance",
      "color",
      "system",
      "auto",
      "automatic",
      "default",
      "device",
    ],
  },
  {
    id: "layout-direct",
    group: "layout",
    labelKey: "command.layout.direct",
    keywords: ["layout", "direct", "single", "normal", "standard", "one model"],
  },
  {
    id: "layout-arena",
    group: "layout",
    labelKey: "command.layout.arena",
    keywords: [
      "layout",
      "arena",
      "compare",
      "side by side",
      "split",
      "dual",
      "two models",
    ],
  },
  {
    id: "settings-general",
    group: "settings",
    labelKey: "command.settings.general",
    settingsSection: "general",
    keywords: [
      "settings",
      "preferences",
      "config",
      "general",
      "language",
      "english",
      "hindi",
      "notifications",
      "alerts",
      "sound",
      "chime",
      "privacy",
      "memory",
      "memories",
      "rules",
      "personalization",
    ],
  },
  {
    id: "settings-models",
    group: "settings",
    labelKey: "command.settings.models",
    settingsSection: "models",
    keywords: [
      "settings",
      "preferences",
      "model",
      "models",
      "model preferences",
      "enable model",
      "disable model",
      "voice model",
    ],
  },
  {
    id: "settings-api-keys",
    group: "settings",
    labelKey: "command.settings.apiKeys",
    settingsSection: "api-keys",
    keywords: [
      "settings",
      "api",
      "api key",
      "keys",
      "secret",
      "token",
      "openai",
      "gpt",
      "chatgpt",
      "anthropic",
      "claude",
      "google",
      "gemini",
      "deepseek",
      "openrouter",
    ],
  },
  {
    id: "settings-local-models",
    group: "settings",
    labelKey: "command.settings.localModels",
    settingsSection: "local-llm",
    keywords: [
      "settings",
      "local",
      "local model",
      "local models",
      "ollama",
      "offline",
      "private",
      "self-hosted",
      "localhost",
    ],
  },
  {
    id: "settings-about",
    group: "settings",
    labelKey: "command.settings.about",
    settingsSection: "about",
    keywords: [
      "settings",
      "about",
      "version",
      "info",
      "credits",
      "author",
      "developer",
      "suryanshu",
    ],
  },
];

function splitWords(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[\s\-_/()]+/)
    .filter(Boolean);
}

/**
 * Deterministic command search scorer.
 * Avoids cmdk's loose subsequence matching that turns "light" into matches on
 * unrelated items whose keywords happen to contain those letters out of order.
 * Returns 0 for non-matches; higher numbers rank first.
 */
export function scoreCommandMatch(
  label: string,
  rawQuery: string,
  keywords: string[] = [],
): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 1;

  const normalizedLabel = label.trim().toLowerCase();
  const labelWords = splitWords(normalizedLabel);
  const normalizedKeywords = keywords
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  if (normalizedLabel === query) return 100;
  if (normalizedLabel.startsWith(query)) return 90;
  if (labelWords.some((word) => word === query)) return 85;
  if (labelWords.some((word) => word.startsWith(query))) return 80;

  if (normalizedKeywords.some((kw) => kw === query)) return 75;
  if (normalizedKeywords.some((kw) => kw.startsWith(query))) return 65;

  const queryWords = splitWords(query);
  if (queryWords.length > 1) {
    const allWords = [
      ...labelWords,
      ...normalizedKeywords.flatMap((kw) => splitWords(kw)),
    ];
    if (queryWords.every((qw) => allWords.some((w) => w.startsWith(qw)))) {
      return 55;
    }
  }

  if (query.length >= 2 && normalizedLabel.includes(query)) return 45;
  if (
    query.length >= 3 &&
    normalizedKeywords.some((kw) => kw.includes(query))
  ) {
    return 30;
  }

  return 0;
}

/**
 * Filter and rank command entries deterministically, giving quick actions a
 * slight nudge over settings pages when both match the query equally well
 * (e.g. "model" surfaces "Select Model" above "Model Preferences").
 */
export function rankCommandEntries(
  entries: CommandPaletteEntry[],
  rawQuery: string,
  getLabel: (entry: CommandPaletteEntry) => string,
): CommandPaletteEntry[] {
  if (!rawQuery.trim()) return entries;
  return entries
    .map((entry, index) => {
      const base = scoreCommandMatch(getLabel(entry), rawQuery, entry.keywords);
      const boost = base > 0 && entry.group === "actions" ? 6 : 0;
      return { entry, index, score: base + boost };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((item) => item.entry);
}

const PROVIDER_SEARCH_ALIASES: Record<string, string[]> = {
  platform: ["platform", "hosted", "default", "free"],
  openai: ["openai", "gpt", "chatgpt"],
  anthropic: ["anthropic", "claude"],
  google: ["google", "gemini"],
  deepseek: ["deepseek"],
  openrouter: ["openrouter", "free"],
  ollama: ["ollama", "local", "offline", "private", "device"],
};

export function getModelSearchKeywords(model: {
  id: string;
  name: string;
  provider?: string;
}): string[] {
  const idLower = model.id.toLowerCase();
  const nameLower = model.name.toLowerCase();
  const keywords = new Set<string>([idLower]);

  if (model.provider) {
    const providerKey = model.provider.toLowerCase();
    keywords.add(providerKey);
    for (const alias of PROVIDER_SEARCH_ALIASES[providerKey] ?? []) {
      keywords.add(alias);
    }
  }

  if (idLower.startsWith("ollama/")) {
    for (const alias of PROVIDER_SEARCH_ALIASES.ollama) {
      keywords.add(alias);
    }
  }

  if (nameLower.includes("free") || idLower.includes(":free")) {
    keywords.add("free");
  }

  for (const [provider, aliases] of Object.entries(PROVIDER_SEARCH_ALIASES)) {
    if (provider !== "platform" && idLower.includes(provider)) {
      for (const alias of aliases) keywords.add(alias);
    }
  }

  return [...keywords];
}
