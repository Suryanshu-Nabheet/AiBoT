/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import type { Page } from "@playwright/test";

export type MockToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
};

export function sseChunk(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}\n\ndata: [DONE]\n\n`;
}

/** Mock proxied chat so e2e does not need real API keys. */
export async function mockChatStream(page: Page, assistantText = "pong") {
  await page.route("**/api/chat", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: sseChunk({
        choices: [{ delta: { content: assistantText } }],
      }),
    });
  });
}

/** Mock keyless web search API with rich snippets + page excerpts. */
export async function mockWebSearchApi(page: Page) {
  await page.route("**/api/web-search", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = route.request().postDataJSON() as {
      query?: string;
      queries?: string[];
    };
    const queries = body.queries?.length
      ? body.queries
      : [body.query ?? "test"];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        batches: queries.map((query) => ({
          query,
          status: "complete",
          results: [
            {
              title: "Example News — Region X",
              href: "https://example.com/news/region-x",
              domain: "example.com",
              brand: "generic",
              snippet:
                "Dec 27, 2026 — Official update published today about Region X.",
              pageExcerpt:
                "Region X announced new policy changes effective this week. Officials confirmed three main points: funding, elections, and infrastructure.",
            },
          ],
        })),
      }),
    });
  });
}

/** Mock native reasoning (`delta.reasoning_content`) + final content stream. */
export async function mockThinkingChatStream(
  page: Page,
  options: { notes?: string; answer?: string } = {},
) {
  const notes =
    options.notes ??
    "I should give a concise explanation covering the key point clearly.";
  const answer =
    options.answer ??
    "Reinforcement learning is a way for an agent to learn by taking actions, receiving rewards, and improving its strategy over time.";

  await page.route("**/api/chat", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = [
      `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: notes } }] })}`,
      "",
      `data: ${JSON.stringify({ choices: [{ delta: { content: answer } }] })}`,
      "",
      "data: [DONE]",
      "",
      "",
    ].join("\n");
    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body,
    });
  });
}

/** Mock an agent turn that emits tool calls in round 1 and synthesizes in round 2. */
export async function mockAgentToolLoop(
  page: Page,
  options: {
    toolCalls: MockToolCall[];
    reasoning?: string;
    finalAnswer: string;
  },
) {
  await page.route("**/api/chat", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    const body = route.request().postDataJSON() as {
      messages?: { role: string }[];
    };
    const hasToolResults = Boolean(
      body.messages?.some((m) => m.role === "tool"),
    );

    if (!hasToolResults) {
      const chunks: string[] = [];
      if (options.reasoning) {
        chunks.push(
          `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: options.reasoning } }] })}`,
          "",
        );
      }
      chunks.push(
        `data: ${JSON.stringify({
          choices: [
            {
              delta: {
                tool_calls: options.toolCalls.map((call, index) => ({
                  index,
                  id: call.id,
                  type: "function",
                  function: {
                    name: call.name,
                    arguments: JSON.stringify(call.args),
                  },
                })),
              },
            },
          ],
        })}`,
        "",
        "data: [DONE]",
        "",
        "",
      );
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: chunks.join("\n"),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: sseChunk({
        choices: [{ delta: { content: options.finalAnswer } }],
      }),
    });
  });
}
