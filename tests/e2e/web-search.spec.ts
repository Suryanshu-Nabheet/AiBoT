/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { test, expect } from "@playwright/test";
import {
  mockAgentToolLoop,
  mockChatStream,
  mockWebSearchApi,
} from "./helpers/mock-chat";

test.describe("Agentic web search tool", () => {
  test("renders answer links as clean source previews with or without search", async ({
    page,
  }) => {
    await mockChatStream(
      page,
      "Read ([the documentation](https://docs.example.com/guide)). Or https://example.org/path.",
    );

    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("Share useful links");
    await page.getByRole("button", { name: /send message/i }).click();

    const links = page.locator('a[data-source-link="inline"]');
    await expect(links).toHaveCount(2, { timeout: 15_000 });
    await expect(links.nth(0)).toHaveAttribute(
      "href",
      "https://docs.example.com/guide",
    );
    await expect(links.nth(0)).toContainText("the documentation");
    await expect(links.nth(1)).toContainText("example.org");
    await expect(links.first().locator("xpath=ancestor::p")).toHaveText(
      "Read the documentation·docs.example.com. Or example.org.",
    );
  });

  test("never hits /api/web-search when the model chooses to answer directly", async ({
    page,
  }) => {
    await mockWebSearchApi(page);
    await mockChatStream(page, "Hello! How can I help you today?");

    let webSearchRequests = 0;
    page.on("request", (request) => {
      if (
        request.url().includes("/api/web-search") &&
        request.method() === "POST"
      ) {
        webSearchRequests += 1;
      }
    });

    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("hi");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByText(/hello! how can i help you today/i),
    ).toBeVisible({ timeout: 15_000 });
    expect(webSearchRequests).toBe(0);
  });

  test("executes model-chosen web_search queries in parallel and renders sources + citations", async ({
    page,
  }) => {
    const sentQueries: string[] = [];
    await page.route("**/api/web-search", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = route.request().postDataJSON() as { queries?: string[] };
      const batchQueries = body.queries ?? [];
      sentQueries.push(...batchQueries);
      await new Promise((resolve) => setTimeout(resolve, 250));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          batches: batchQueries.map((query) => ({
            query,
            status: "complete",
            results: [
              {
                title: "Example News — Region X",
                href: "https://example.com/news/region-x",
                domain: "example.com",
                brand: "generic",
                snippet: "Dec 27, 2026 — Official update published today.",
              },
            ],
          })),
        }),
      });
    });

    await mockAgentToolLoop(page, {
      reasoning: "I need current sources before answering.",
      toolCalls: [
        {
          id: "call_news",
          name: "web_search",
          args: {
            queries: ["AI news December 2026", "major AI releases 2026"],
          },
        },
      ],
      finalAnswer:
        "Summary grounded in search results: [Example News — Region X](https://example.com/news/region-x).",
    });

    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("news of ai");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByTestId("web-search-trace")).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByText(/summary grounded in search results/i),
    ).toBeVisible({ timeout: 15_000 });
    expect(new Set(sentQueries)).toEqual(
      new Set(["AI news December 2026", "major AI releases 2026"]),
    );
    await expect(
      page
        .locator('[data-source-link="row"]')
        .filter({
          hasText: "Example News — Region X",
        })
        .first(),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /search web/i })).toHaveCount(
      0,
    );
  });

  test("executes fetch_page tool calls and passes the page text back to the model", async ({
    page,
  }) => {
    let seenPageText = "";
    await page.route("**/api/tools/fetch-page", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          url: "https://example.com/release-notes",
          text: "Release 2.0 adds native parallel tool execution.",
        }),
      });
    });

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
                      id: "fetch_1",
                      type: "function",
                      function: {
                        name: "fetch_page",
                        arguments: JSON.stringify({
                          url: "https://example.com/release-notes",
                        }),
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
      seenPageText = toolMsg.content;
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: `data: ${JSON.stringify({
          choices: [
            {
              delta: {
                content:
                  "Release 2.0 introduces native parallel tool execution.",
              },
            },
          ],
        })}\n\ndata: [DONE]\n\n`,
      });
    });

    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("Read https://example.com/release-notes and summarize it.");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByText(/release 2.0 introduces native parallel tool execution/i),
    ).toBeVisible({ timeout: 15_000 });
    expect(seenPageText).toContain("native parallel tool execution");
  });
});
