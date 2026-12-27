/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import type { Page } from "@playwright/test";

/** Mock proxied chat so e2e does not need real API keys. */
export async function mockChatStream(page: Page, assistantText = "pong") {
  await page.route("**/api/chat", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = (route.request().postDataJSON() ?? {}) as {
      thinkingStage?: string;
    };
    const text =
      body.thinkingStage === "thinking"
        ? "Reasoning through the request before replying."
        : assistantText;
    const sse = [
      `data: ${JSON.stringify({
        choices: [{ delta: { content: text } }],
      })}`,
      "",
      "data: [DONE]",
      "",
      "",
    ].join("\n");
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: sse,
    });
  });
}

/** Mock the complete two-call thinking protocol used by useChatSession. */
/** Mock keyless web search API with rich snippets + page excerpts. */
export async function mockWebSearchApi(page: Page) {
  await page.route("**/api/web-search", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = route.request().postDataJSON() as { query?: string };
    const query = body.query ?? "test";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        batches: [
          {
            query,
            results: [
              {
                title: "Example News — Region X",
                href: "https://example.com/news/region-x",
                domain: "example.com",
                brand: "generic",
                snippet: "Official update published today about Region X.",
                pageExcerpt:
                  "Region X announced new policy changes effective this week. Officials confirmed three main points: funding, elections, and infrastructure.",
              },
            ],
          },
        ],
      }),
    });
  });
}

export async function mockThinkingChatStream(
  page: Page,
  options: { notes?: string; answer?: string } = {},
) {
  const notes =
    options.notes ??
    "I should give a concise explanation. I will cover the definition, one example, and an important caveat.";
  const answer =
    options.answer ??
    "Reinforcement learning is a way for an agent to learn by taking actions, receiving rewards, and improving its strategy over time.";

  await page.route("**/api/chat", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = route.request().postDataJSON() as { thinkingStage?: string };
    const text = body.thinkingStage === "thinking" ? notes : answer;
    const sse = [
      `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}`,
      "",
      "data: [DONE]",
      "",
      "",
    ].join("\n");
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: sse,
    });
  });
}
