/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { test, expect } from "@playwright/test";
import { mockAgentToolLoop, mockThinkingChatStream } from "./helpers/mock-chat";

test.describe("Model-driven agent harness", () => {
  test("passes tool definitions and lets the model answer directly without forced thinking or search", async ({
    page,
  }) => {
    const requests: {
      tools?: { function: { name: string } }[];
      messages?: { role: string; content: unknown }[];
    }[] = [];

    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      requests.push(
        route.request().postDataJSON() as (typeof requests)[number],
      );
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: `data: ${JSON.stringify({ choices: [{ delta: { content: "Hi there! How can I help today?" } }] })}\n\ndata: [DONE]\n\n`,
      });
    });

    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("hi");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByText(/hi there! how can i help today/i)).toBeVisible(
      { timeout: 15_000 },
    );
    expect(requests).toHaveLength(1);
    expect(requests[0]?.tools?.map((t) => t.function.name)).toEqual([
      "web_search",
      "fetch_page",
      "search_memory",
    ]);
    await expect(page.getByRole("button", { name: /thinking/i })).toHaveCount(
      0,
    );
  });

  test("renders native reasoning_content separately and auto-collapses when the answer starts", async ({
    page,
  }) => {
    await mockThinkingChatStream(page, {
      notes: "Weighing tradeoffs across cost, latency, and maintainability.",
      answer:
        "Option A wins on cost and maintainability while keeping latency low.",
    });

    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("Evaluate Option A versus Option B.");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByText(/option a wins on cost and maintainability/i),
    ).toBeVisible({ timeout: 15_000 });
    const thinkingToggle = page.getByRole("button", { name: /thinking/i });
    await expect(thinkingToggle).toBeVisible();
    await expect(thinkingToggle).toHaveAttribute("aria-expanded", "false");
    await thinkingToggle.click();
    await expect(
      page.getByText(/weighing tradeoffs across cost/i),
    ).toBeVisible();
  });

  test("executes search_memory tool calls from browser-local profile and returns context to the model", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "aibot-user-guidance-v1",
        JSON.stringify([
          {
            id: "mem-1",
            kind: "memory",
            content: "I am building a React dashboard with TypeScript.",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ]),
      );
    });

    let toolResultSeen = "";
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = route.request().postDataJSON() as {
        messages?: { role: string; content: string }[];
      };
      const toolMsg = body.messages?.find((m) => m.role === "tool");
      if (!toolMsg) {
        await route.fulfill({
          status: 200,
          contentType: "text/event-stream",
          body: `data: ${JSON.stringify({
            choices: [
              {
                delta: {
                  tool_calls: [
                    {
                      index: 0,
                      id: "mem_call_1",
                      type: "function",
                      function: {
                        name: "search_memory",
                        arguments: JSON.stringify({ query: "React dashboard" }),
                      },
                    },
                  ],
                },
              },
            ],
          })}\n\ndata: [DONE]\n\n`,
        });
        return;
      }
      toolResultSeen = toolMsg.content;
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: `data: ${JSON.stringify({
          choices: [
            {
              delta: {
                content:
                  "Continuing your React and TypeScript dashboard project.",
              },
            },
          ],
        })}\n\ndata: [DONE]\n\n`,
      });
    });

    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("Let's continue my project.");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByText(/continuing your react and typescript dashboard/i),
    ).toBeVisible({ timeout: 15_000 });
    expect(toolResultSeen).toContain(
      "I am building a React dashboard with TypeScript.",
    );
  });

  test("does not show manual Thinking or Web Search toggles inside the model selector", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("combobox").click();
    await expect(page.getByPlaceholder(/search models/i)).toBeVisible();
    await expect(page.getByText(/^thinking mode$/i)).toHaveCount(0);
    await expect(page.getByText(/^web search$/i)).toHaveCount(0);
  });

  test("runs parallel web_search and search_memory tool calls in one round", async ({
    page,
  }) => {
    let searchCalls = 0;
    await page.route("**/api/web-search", async (route) => {
      searchCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          batches: [
            {
              query: "AI news December 2026",
              status: "complete",
              results: [
                {
                  title: "Latest AI Briefing",
                  href: "https://example.com/ai-briefing",
                  domain: "example.com",
                  brand: "generic",
                  snippet: "Dec 27, 2026 — Major AI news briefing.",
                },
              ],
            },
          ],
        }),
      });
    });

    await mockAgentToolLoop(page, {
      reasoning: "I should look up current AI news and check user preferences.",
      toolCalls: [
        {
          id: "call_ws",
          name: "web_search",
          args: { queries: ["AI news December 2026"] },
        },
        {
          id: "call_mem",
          name: "search_memory",
          args: { query: "AI news format" },
        },
      ],
      finalAnswer:
        "Here is today's briefing ([Latest AI Briefing](https://example.com/ai-briefing)).",
    });

    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("what's happening in AI?");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByText(/here is today's briefing/i)).toBeVisible({
      timeout: 15_000,
    });
    expect(searchCalls).toBe(1);
    await expect(page.getByTestId("web-search-trace")).toBeVisible();
  });
});
