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
      "prompt",
      "ask",
      "begin",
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
      "listen",
      "dictate",
      "speech",
      "call",
      "hands-free",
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
      "choose model",
      "select model",
      "ai",
      "llm",
      "provider",
      "thinking",
      "reasoning",
      "web search",
      "search web",
      "internet",
      "options",
    ],
  },
  {
    id: "toggle-sidebar",
    group: "actions",
    labelKey: "command.toggleSidebar",
    shortcutKey: "B",
    keywords: [
      "sidebar",
      "menu",
      "panel",
      "drawer",
      "history",
      "chats",
      "left",
      "collapse",
      "expand",
      "hide",
      "show",
      "toggle",
    ],
  },
  {
    id: "theme-light",
    group: "appearance",
    labelKey: "command.theme.light",
    keywords: [
      "theme",
      "themes",
      "appearance",
      "color",
      "colour",
      "mode",
      "display",
      "look",
      "style",
      "light",
      "bright",
      "day",
      "white",
      "sun",
      "daytime",
      "switch theme",
      "change theme",
    ],
  },
  {
    id: "theme-dark",
    group: "appearance",
    labelKey: "command.theme.dark",
    keywords: [
      "theme",
      "themes",
      "appearance",
      "color",
      "colour",
      "mode",
      "display",
      "look",
      "style",
      "dark",
      "night",
      "black",
      "dim",
      "moon",
      "nighttime",
      "switch theme",
      "change theme",
    ],
  },
  {
    id: "theme-system",
    group: "appearance",
    labelKey: "command.theme.system",
    keywords: [
      "theme",
      "themes",
      "appearance",
      "color",
      "colour",
      "mode",
      "display",
      "look",
      "style",
      "system",
      "auto",
      "automatic",
      "default",
      "device",
      "os",
      "match",
      "computer",
      "switch theme",
      "change theme",
    ],
  },
  {
    id: "layout-direct",
    group: "layout",
    labelKey: "command.layout.direct",
    keywords: [
      "layout",
      "view",
      "mode",
      "direct",
      "single",
      "normal",
      "standard",
      "simple",
      "one model",
      "solo",
      "chat",
    ],
  },
  {
    id: "layout-arena",
    group: "layout",
    labelKey: "command.layout.arena",
    keywords: [
      "layout",
      "view",
      "mode",
      "arena",
      "compare",
      "side by side",
      "split",
      "dual",
      "two models",
      "both",
      "versus",
      "vs",
      "benchmark",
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
      "options",
      "general",
      "language",
      "english",
      "hindi",
      "display language",
      "notifications",
      "alerts",
      "sound",
      "chime",
      "audio",
      "privacy",
      "memory",
      "memories",
      "rules",
      "about me",
      "personalization",
      "theme",
      "appearance",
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
      "models",
      "model preferences",
      "enable",
      "disable",
      "hide",
      "show",
      "voice model",
      "ai",
      "llm",
      "selector",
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
      "key",
      "keys",
      "secret",
      "secrets",
      "token",
      "credentials",
      "byok",
      "connect",
      "provider",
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
      "computer",
      "device",
      "llm",
      "open weights",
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
      "help",
    ],
  },
];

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
