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
  it("always enables thinking for every non-empty turn while skipping search on greetings/chitchat", () => {
    for (const query of [
      "hi",
      "hello!",
      "thanks a lot",
      "ok",
      "good morning",
    ]) {
      const decision = routeTurnCapabilities({ query });
      expect(decision.shouldThink, `think for "${query}"`).toBe(true);
      expect(decision.shouldSearch, `search for "${query}"`).toBe(false);
    }
  });

  it("skips thinking and search only for empty input", () => {
    expect(routeTurnCapabilities({ query: "   " })).toMatchObject({
      shouldThink: false,
      shouldSearch: false,
    });
  });

  it("keeps search off for basic math and assistant identity while still thinking", () => {
    expect(routeTurnCapabilities({ query: "2 + 2" })).toMatchObject({
      shouldThink: true,
      shouldSearch: false,
    });
    expect(routeTurnCapabilities({ query: "who are you?" })).toMatchObject({
      shouldThink: true,
      shouldSearch: false,
    });
    expect(
      routeTurnCapabilities({ query: "who created AiBoT?" }),
    ).toMatchObject({
      shouldThink: true,
      shouldSearch: false,
    });
  });

  it("enables both thinking and web search automatically for news, fresh, and live queries", () => {
    const aiNews = routeTurnCapabilities({ query: "news of ai" });
    expect(aiNews.shouldThink).toBe(true);
    expect(aiNews.shouldSearch).toBe(true);
    expect(aiNews.searchQueries.length).toBeGreaterThan(0);

    const sora = routeTurnCapabilities({
      query: "What are the latest OpenAI Sora updates?",
    });
    expect(sora.shouldThink).toBe(true);
    expect(sora.shouldSearch).toBe(true);

    const weather = routeTurnCapabilities({ query: "weather in Tokyo today" });
    expect(weather.shouldThink).toBe(true);
    expect(weather.shouldSearch).toBe(true);
  });

  it("resolves stale-feedback follow-ups to the previous user topic instead of searching complaint text", () => {
    const decision = routeTurnCapabilities({
      query: "these are very very old news do web search",
      recentUserMessages: ["news of ai"],
    });
    expect(decision.shouldThink).toBe(true);
    expect(decision.shouldSearch).toBe(true);
    expect(decision.searchQueries.some((q) => /news of ai/i.test(q))).toBe(
      true,
    );
    expect(
      decision.searchQueries.some((q) => /very very old news/i.test(q)),
    ).toBe(false);
  });

  it("enables both thinking and web search for fresh comparisons and research synthesis", () => {
    const decision = routeTurnCapabilities({
      query: "Compare the latest Next.js 16 release notes vs Vite tradeoffs",
    });
    expect(decision.shouldSearch).toBe(true);
    expect(decision.shouldThink).toBe(true);
    expect(decision.searchQueries.length).toBeGreaterThan(0);
  });

  it("never leaks sticky search state between consecutive unrelated turns", () => {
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
    expect(turn2.shouldThink).toBe(true);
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
