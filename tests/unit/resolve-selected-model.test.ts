/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import {
  DEFAULT_MODEL_ID,
  resolveSelectedModel,
} from "@/lib/chat/resolve-selected-model";

describe("resolveSelectedModel", () => {
  const baseAvailable = [
    "openrouter/free",
    "google/gemma-4-31b-it:free",
    "ollama/qwen3.5:2b",
  ];

  it("keeps the user's last selected model when it is available and enabled", () => {
    expect(
      resolveSelectedModel({
        candidate: "ollama/qwen3.5:2b",
        availableModelIds: baseAvailable,
        enabledModelIds: baseAvailable,
      }),
    ).toBe("ollama/qwen3.5:2b");

    expect(
      resolveSelectedModel({
        candidate: "google/gemma-4-31b-it:free",
        availableModelIds: baseAvailable,
        enabledModelIds: baseAvailable,
      }),
    ).toBe("google/gemma-4-31b-it:free");
  });

  it("falls back to the default model if a built-in model was removed", () => {
    expect(
      resolveSelectedModel({
        candidate: "legacy/removed-model:free",
        availableModelIds: baseAvailable,
        enabledModelIds: baseAvailable,
      }),
    ).toBe(DEFAULT_MODEL_ID);
  });

  it("falls back to the default model if a local Ollama model was removed", () => {
    expect(
      resolveSelectedModel({
        candidate: "ollama/deleted-local-model",
        availableModelIds: ["openrouter/free", "google/gemma-4-31b-it:free"],
        enabledModelIds: ["openrouter/free", "google/gemma-4-31b-it:free"],
      }),
    ).toBe(DEFAULT_MODEL_ID);
  });

  it("falls back to the default model when the saved model is disabled in Settings", () => {
    expect(
      resolveSelectedModel({
        candidate: "google/gemma-4-31b-it:free",
        availableModelIds: baseAvailable,
        enabledModelIds: ["openrouter/free"],
      }),
    ).toBe(DEFAULT_MODEL_ID);
  });

  it("falls back to the first enabled available model when the default is disabled", () => {
    expect(
      resolveSelectedModel({
        candidate: "ollama/deleted-local-model",
        availableModelIds: baseAvailable,
        enabledModelIds: ["google/gemma-4-31b-it:free"],
      }),
    ).toBe("google/gemma-4-31b-it:free");
  });
});
