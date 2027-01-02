/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import {
  buildMemoryHarness,
  classifyQueryIntent,
  inferModelContextBudget,
} from "@/lib/chat/memory-harness";
import type { Conversation } from "@/lib/chat/conversation-store";
import type { UserGuidanceEntry } from "@/lib/chat/user-guidance";
import { Role } from "@/lib/types";

const now = "2026-12-27T04:00:00.000Z";

function entry(
  id: string,
  kind: "memory" | "rule",
  content: string,
  updatedAt = now,
): UserGuidanceEntry {
  return { id, kind, content, createdAt: updatedAt, updatedAt };
}

function conv(
  id: string,
  title: string,
  userMessages: string[],
  options?: { updatedAt?: string; contextSummary?: string },
): Conversation {
  const updatedAt = options?.updatedAt ?? now;
  return {
    id,
    title,
    createdAt: updatedAt,
    updatedAt,
    contextSummary: options?.contextSummary,
    messages: userMessages.map((content, idx) => ({
      id: `${id}-${idx}`,
      role: Role.User,
      content,
    })),
  };
}

describe("memory-harness", () => {
  it("classifies query intents accurately", () => {
    expect(classifyQueryIntent("hi")).toBe("greeting");
    expect(classifyQueryIntent("Hello!")).toBe("greeting");
    expect(classifyQueryIntent("thanks")).toBe("greeting");
    expect(classifyQueryIntent("who am i?")).toBe("identity");
    expect(classifyQueryIntent("what did we discuss in my other chat?")).toBe(
      "cross_chat",
    );
    expect(classifyQueryIntent("Explain WebRTC signaling")).toBe("topic");
    expect(classifyQueryIntent("anything", true)).toBe("memory_command");
  });

  it("uses compact budgets for local Ollama models and standard for cloud models", () => {
    const local = inferModelContextBudget("ollama/qwen3.5:2b");
    const cloud = inferModelContextBudget("openai/gpt-4o");
    expect(local.tier).toBe("compact");
    expect(cloud.tier).toBe("standard");
    expect(local.maxTotalChars).toBeLessThan(cloud.maxTotalChars);
  });

  it("injects zero memory or cross-chat context on casual greetings", () => {
    const result = buildMemoryHarness({
      query: "hi",
      modelId: "ollama/qwen3.5:2b",
      profileEnabled: true,
      profileEntries: [
        entry("m1", "memory", "I am studying in Class 10th."),
        entry("r1", "rule", "Prefer concise explanations."),
      ],
      crossChatEnabled: true,
      conversations: [
        conv("novel", "review my novel written by me", [
          "My name is Kabir and I work in a hospital in Mumbai. Living by Suryanshu Nabheet Chapter One.",
        ]),
      ],
    });

    expect(result.intent).toBe("greeting");
    expect(result.systemBlock).toBeNull();
    expect(result.memories).toEqual([]);
    expect(result.crossChatItems).toEqual([]);
    expect(result.trace.totalChars).toBe(0);
  });

  it("retrieves identity facts cleanly without pulling unrelated novels or chats", () => {
    const result = buildMemoryHarness({
      query: "who am i?",
      modelId: "ollama/qwen3.5:2b",
      profileEnabled: true,
      profileEntries: [
        entry("m1", "memory", "My name is Suryanshu Nabheet."),
        entry("m2", "memory", "I am studying in Class 10th."),
        entry("m3", "memory", "Planning a weekend trip to Kyoto."),
      ],
      crossChatEnabled: true,
      conversations: [
        conv("novel", "review my novel", [
          "In the final months of 2009, the call came while Kabir was standing at the sink with soap on his hands. " +
            "He had just finished a difficult operation and the patient was stable. ".repeat(
              5,
            ),
        ]),
      ],
    });

    expect(result.intent).toBe("identity");
    expect(result.memories[0]).toContain("Suryanshu Nabheet");
    expect(result.memories[1]).toContain("Class 10th");
    expect(result.crossChatItems).toEqual([]);
    expect(result.systemBlock).not.toContain("Kabir");
  });

  it("uses BM25/IDF + bigram matching to retrieve only genuinely relevant past chats", () => {
    const result = buildMemoryHarness({
      query: "Continue the React dashboard we worked on",
      modelId: "openrouter/free",
      profileEnabled: true,
      profileEntries: [
        entry("r1", "rule", "Use TypeScript in code examples."),
        entry("m1", "memory", "I enjoy baking sourdough on Sundays."),
      ],
      crossChatEnabled: true,
      conversations: [
        conv(
          "react",
          "React dashboard setup",
          ["Building a React dashboard with Tailwind and indigo accents."],
          {
            contextSummary:
              "User chose indigo accents and Tailwind for the React dashboard.",
          },
        ),
        conv("bread", "Sourdough recipe", [
          "How do I keep a sourdough starter active in winter?",
        ]),
        conv("novel", "review my novel", [
          "Kabir leaned against the hospital sink after a long surgery in Mumbai.",
        ]),
      ],
    });

    expect(result.intent).toBe("topic");
    expect(result.rules).toEqual(["Use TypeScript in code examples."]);
    expect(result.memories).toEqual([]);
    expect(result.crossChatItems.length).toBeGreaterThanOrEqual(1);
    expect(result.crossChatItems[0]?.title).toBe("React dashboard setup");
    expect(result.systemBlock).not.toContain("Sourdough");
    expect(result.systemBlock).not.toContain("Kabir");
  });

  it("returns null on unrelated technical questions with no matching context", () => {
    const result = buildMemoryHarness({
      query: "Explain WebRTC ICE candidates",
      modelId: "ollama/qwen3.5:2b",
      profileEnabled: true,
      profileEntries: [entry("m1", "memory", "I am studying in Class 10th.")],
      crossChatEnabled: true,
      conversations: [
        conv("novel", "review my novel", [
          "My name is Kabir and I work at a Mumbai hospital.",
        ]),
      ],
    });

    expect(result.intent).toBe("topic");
    expect(result.systemBlock).toBeNull();
    expect(result.trace.items).toEqual([]);
  });

  it("deduplicates identical snippets and enforces the model-tier character budget", () => {
    const duplicatedText =
      "We decided the TypeScript monorepo should use pnpm workspaces and strict compiler flags.";
    const result = buildMemoryHarness({
      query: "Tell me about the TypeScript monorepo setup",
      modelId: "ollama/qwen3.5:2b",
      profileEnabled: true,
      profileEntries: [entry("m1", "memory", duplicatedText)],
      crossChatEnabled: true,
      conversations: [
        conv("c1", "Monorepo setup", [duplicatedText]),
        conv("c2", "Monorepo copy", [duplicatedText]),
      ],
    });

    expect(result.memories.length + result.crossChatItems.length).toBe(1);
    expect(result.trace.totalChars).toBeLessThanOrEqual(
      result.budget.maxTotalChars,
    );
  });

  it("reports explicit memory command updates accurately even when disabled", () => {
    const result = buildMemoryHarness({
      query: "Remember that I like dark mode",
      modelId: "ollama/qwen3.5:2b",
      profileEnabled: false,
      profileEntries: [],
      guidanceUpdate: { action: "disabled", kind: "all" },
      crossChatEnabled: false,
      conversations: [],
    });

    expect(result.intent).toBe("memory_command");
    expect(result.systemBlock).toContain("disabled in Settings");
  });

  it("supports explicit cross-chat recall questions", () => {
    const result = buildMemoryHarness({
      query: "What did we discuss in my previous chat?",
      modelId: "openrouter/free",
      profileEnabled: true,
      profileEntries: [],
      crossChatEnabled: true,
      conversations: [
        conv("c1", "API rate limiting", [
          "Should we use Redis sliding window or token bucket for API rate limiting?",
        ]),
      ],
    });

    expect(result.intent).toBe("cross_chat");
    expect(result.crossChatItems[0]?.title).toBe("API rate limiting");
    expect(result.systemBlock).toContain("token bucket");
  });
});
