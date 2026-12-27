/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import {
  routeTurnCapabilities,
  shouldRunSilentPlanResearch,
} from "@/lib/chat/autonomous-router";

describe("routeTurnCapabilities", () => {
  it("keeps greetings, thanks, and casual acknowledgements fast and direct", () => {
    for (const query of [
      "hi",
      "hello!",
      "thanks a lot",
      "ok",
      "good morning",
    ]) {
      const decision = routeTurnCapabilities({ query });
      expect(decision.shouldThink, `think for "${query}"`).toBe(false);
      expect(decision.shouldSearch, `search for "${query}"`).toBe(false);
    }
  });

  it("skips both thinking and search for basic math and assistant identity", () => {
    expect(routeTurnCapabilities({ query: "2 + 2" })).toMatchObject({
      shouldThink: false,
      shouldSearch: false,
    });
    expect(routeTurnCapabilities({ query: "who are you?" })).toMatchObject({
      shouldThink: false,
      shouldSearch: false,
    });
    expect(
      routeTurnCapabilities({ query: "who created AiBoT?" }),
    ).toMatchObject({
      shouldThink: false,
      shouldSearch: false,
    });
  });

  it("enables web search automatically for fresh or live queries without forcing overthinking", () => {
    const news = routeTurnCapabilities({
      query: "What are the latest OpenAI Sora updates?",
    });
    expect(news.shouldSearch).toBe(true);
    expect(news.shouldThink).toBe(false);

    const weather = routeTurnCapabilities({ query: "weather in Tokyo today" });
    expect(weather.shouldSearch).toBe(true);
    expect(weather.shouldThink).toBe(false);
  });

  it("enables both thinking and web search for fresh comparisons and research synthesis", () => {
    const decision = routeTurnCapabilities({
      query: "Compare the latest Next.js 16 release notes vs Vite tradeoffs",
    });
    expect(decision.shouldSearch).toBe(true);
    expect(decision.shouldThink).toBe(true);
    expect(decision.searchQueries.length).toBeGreaterThan(0);
  });

  it("enables thinking automatically for architecture, proofs, debugging, and code reviews", () => {
    expect(
      routeTurnCapabilities({
        query:
          "Design a migration plan that meets cost, performance, security, and rollback constraints.",
      }).shouldThink,
    ).toBe(true);

    expect(
      routeTurnCapabilities({
        query: "Prove that the square root of 2 is irrational.",
      }).shouldThink,
    ).toBe(true);

    expect(
      routeTurnCapabilities({
        query: "Why does my Next.js app hit a Hydration failed mismatch?",
      }).shouldThink,
    ).toBe(true);

    expect(
      routeTurnCapabilities({
        query:
          "Debug this code:\n```ts\nconst x = a.b.c;\n```\nWhy does it throw?",
      }).shouldThink,
    ).toBe(true);
  });

  it("enables thinking for substantive attachment analysis while skipping trivial greetings", () => {
    expect(
      routeTurnCapabilities({
        query: "Review this document for risks",
        hasAttachments: true,
      }).shouldThink,
    ).toBe(true);

    expect(
      routeTurnCapabilities({
        query: "hi",
        hasAttachments: true,
      }).shouldThink,
    ).toBe(false);
  });

  it("never leaks sticky state between consecutive unrelated turns", () => {
    const turn1 = routeTurnCapabilities({
      query: "Compare the latest React 19 and Next.js 15 performance changes",
    });
    const turn2 = routeTurnCapabilities({
      query: "thanks!",
      recentUserMessages: [
        "Compare the latest React 19 and Next.js 15 performance changes",
      ],
    });
    expect(turn1.shouldThink).toBe(true);
    expect(turn1.shouldSearch).toBe(true);
    expect(turn2.shouldThink).toBe(false);
    expect(turn2.shouldSearch).toBe(false);
  });
});

describe("shouldRunSilentPlanResearch", () => {
  it("triggers silent search when a thinking plan asks for live docs and search has not run", () => {
    expect(
      shouldRunSilentPlanResearch(
        "I’ll verify the current official documentation and release notes before comparing these tools.",
        "Compare Alpha and Beta using the descriptions I provided.",
        false,
      ),
    ).toBe(true);
  });

  it("does not repeat search when evidence was already gathered", () => {
    expect(
      shouldRunSilentPlanResearch(
        "I’ll verify the current official documentation and release notes before comparing these tools.",
        "Compare Alpha and Beta using the descriptions I provided.",
        true,
      ),
    ).toBe(false);
  });
});
