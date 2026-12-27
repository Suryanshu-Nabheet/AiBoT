/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import {
  AIBOT_PLATFORM_CONTEXT,
  buildChatSystemPrompt,
  composeVoiceSystemPrompt,
} from "@/lib/prompts";
import {
  composeSystemPromptWithIdentity,
  resolveModelLabel,
  resolveProviderLabel,
} from "@/lib/prompts/identity";

describe("resolveModelLabel", () => {
  it("uses catalog name for platform models", () => {
    expect(resolveModelLabel({ id: "openrouter/free" })).toBe(
      "OpenRouter Free",
    );
  });

  it("derives a title from unknown slugs", () => {
    expect(resolveModelLabel({ id: "vendor/foo-bar:beta" })).toContain("Foo");
  });
});

describe("composeSystemPromptWithIdentity", () => {
  it("separates platform attribution from model vendor", () => {
    const prompt = composeSystemPromptWithIdentity(
      AIBOT_PLATFORM_CONTEXT,
      "## Role\nHelp.",
      { id: "openrouter/free", name: "OpenRouter Free" },
    );
    expect(prompt).toContain("Suryanshu Nabheet");
    expect(prompt).toContain("OpenRouter Free");
    expect(prompt).toContain("from **OpenRouter**");
    expect(prompt).not.toMatch(
      /OpenRouter Free.*developed and built by Suryanshu/i,
    );
  });
});

describe("buildChatSystemPrompt", () => {
  it("includes platform and BYOK model identity", () => {
    const prompt = buildChatSystemPrompt({ modelId: "gpt-4o" });
    expect(prompt).toContain("GPT-4o");
    expect(prompt).toContain("AiBoT");
    expect(prompt).toContain("## Chat");
    expect(resolveProviderLabel("openai/gpt-4o")).toBe("OpenAI");
  });

  it("uses thinking notes role instead of chat for stage thinking", () => {
    const prompt = buildChatSystemPrompt({
      modelId: "gpt-4o",
      thinkingStage: "thinking",
      locale: "hi",
    });
    expect(prompt).toContain("## Thinking");
    expect(prompt).toContain("## Language");
    expect(prompt).toContain("Suryanshu Nabheet");
    expect(prompt).not.toContain("## Chat");
  });

  it("keeps prompts minimal and free of irrelevant rules on ordinary questions", () => {
    const prompt = buildChatSystemPrompt({
      modelId: "ollama/qwen3.5:2b",
      locale: "en",
      userQuery: "future of ai",
      hasSearchContext: false,
    });
    expect(prompt).not.toContain("Suryanshu Nabheet");
    expect(prompt).not.toContain("Qwen3.5");
    expect(prompt).not.toContain("LaTeX");
    expect(prompt).not.toContain("mermaid");
    expect(prompt).not.toContain("web search");
    expect(prompt).not.toContain("## Language");

    const identity = buildChatSystemPrompt({
      modelId: "ollama/qwen3.5:2b",
      locale: "en",
      userQuery: "Who built AiBoT?",
    });
    expect(identity).toContain("Suryanshu Nabheet");

    const diagram = buildChatSystemPrompt({
      modelId: "ollama/qwen3.5:2b",
      locale: "en",
      userQuery: "Explain WebRTC architecture",
    });
    expect(diagram).toContain("mermaid");

    const math = buildChatSystemPrompt({
      modelId: "ollama/qwen3.5:2b",
      locale: "en",
      userQuery: "Solve the quadratic equation x^2 + 5x + 6 = 0",
    });
    expect(math).toContain("LaTeX");
  });
});

describe("composeVoiceSystemPrompt", () => {
  it("includes AiBoT platform block for Voice", () => {
    const prompt = composeVoiceSystemPrompt("## Voice\nSpeak naturally.", {
      id: "openrouter/auto",
      name: "OpenRouter Auto",
    });
    expect(prompt).toContain("built by **Suryanshu Nabheet**");
  });
});
