/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { test, expect } from "@playwright/test";
import { mockThinkingChatStream } from "./helpers/mock-chat";

test.describe("Autonomous thinking harness", () => {
  test("automatically runs two-stage Thinking for a complex request with no manual toggle or prompt bar", async ({
    page,
  }) => {
    const stages: string[] = [];
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = route.request().postDataJSON() as { thinkingStage?: string };
      stages.push(body.thinkingStage ?? "single");
      const text =
        body.thinkingStage === "thinking"
          ? "I will compare the requested criteria and weigh the tradeoffs."
          : "Architecture B is the best fit based on the stated priorities.";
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

    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill(
        "Design a migration plan that meets cost, performance, security, and rollback constraints.",
      );
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByText(
        "Architecture B is the best fit based on the stated priorities.",
      ),
    ).toBeVisible({ timeout: 15_000 });
    expect(stages).toEqual(["thinking", "final"]);
    await expect(
      page.getByRole("button", { name: /enable thinking/i }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /continue without/i }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => localStorage.getItem("aibot_thinking_enabled")),
    ).toBeNull();
  });

  test("always runs two-stage Thinking before replying even on a short greeting", async ({
    page,
  }) => {
    const stages: string[] = [];
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = route.request().postDataJSON() as { thinkingStage?: string };
      stages.push(body.thinkingStage ?? "single");
      const text =
        body.thinkingStage === "thinking"
          ? "I will greet the user warmly and offer help."
          : "Hi there! How can I help today?";
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: [
          `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}`,
          "",
          "data: [DONE]",
          "",
          "",
        ].join("\n"),
      });
    });

    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("hi");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByText(/hi there! how can i help today/i)).toBeVisible(
      { timeout: 15_000 },
    );
    expect(stages).toEqual(["thinking", "final"]);
    await expect(
      page.getByRole("button", { name: /thinking/i }),
    ).toHaveAttribute("aria-expanded", "false");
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

  test("compacts long chat history and includes the saved summary in the next model request", async ({
    page,
  }) => {
    const oldMessages = Array.from({ length: 40 }, (_, index) => ({
      id: `old-${index}`,
      role: index % 2 === 0 ? "user" : "assistant",
      content:
        index === 0
          ? "We decided the dashboard accent must be indigo."
          : `Conversation detail ${index}.`,
    }));
    await page.addInitScript((messages) => {
      localStorage.setItem(
        "conversations",
        JSON.stringify({
          "long-context-chat": {
            id: "long-context-chat",
            title: "Long context",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            messages,
          },
        }),
      );
    }, oldMessages);

    const requests: {
      contextSummary?: boolean;
      messages?: { role: string; content: unknown }[];
    }[] = [];
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = route.request().postDataJSON() as (typeof requests)[number];
      requests.push(body);
      const content = body.contextSummary
        ? "The user is building a dashboard and chose indigo as its accent. The current chat concerns preserving that decision across long sessions."
        : "The retained dashboard accent is indigo.";
      const sse = [
        `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}`,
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

    await page.goto("/chat/long-context-chat");
    const composer = page.getByPlaceholder(/send follow-up/i);
    await composer.fill("What accent did we choose?");
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(
      page.getByText("The retained dashboard accent is indigo.").first(),
    ).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(() =>
        page.evaluate(() =>
          localStorage
            .getItem("conversations")
            ?.includes("The user is building a dashboard"),
        ),
      )
      .toBe(true);

    await composer.fill("Remind me of the accent color.");
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(
      page.getByText("The retained dashboard accent is indigo.").last(),
    ).toBeVisible({
      timeout: 15_000,
    });

    expect(requests.some((request) => request.contextSummary)).toBe(true);
    const finalChatRequest = requests
      .filter((request) => !request.contextSummary)
      .at(-1);
    const finalUserMessage = finalChatRequest?.messages
      ?.filter((message) => message.role === "user")
      .at(-1);
    const serialized =
      typeof finalUserMessage?.content === "string"
        ? finalUserMessage.content
        : JSON.stringify(finalUserMessage?.content ?? "");
    expect(serialized).toContain("CHAT CONTINUITY SUMMARY");
    expect(serialized).toContain("chose indigo");
    await expect
      .poll(() =>
        page.evaluate(() =>
          localStorage.getItem("conversations")?.includes("contextSummary"),
        ),
      )
      .toBe(true);
  });

  test("includes relevant user context saved from a prior session in the model request", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "aibot-shared-chat-memory-v1",
        JSON.stringify([
          {
            id: "prior-react-chat",
            title: "React dashboard",
            updatedAt: new Date().toISOString(),
            messages: [
              "I am building a React dashboard with TypeScript and Tailwind.",
            ],
          },
        ]),
      );
    });

    const chatBodies: {
      userContext?: string;
      messages?: { role: string; content: unknown }[];
    }[] = [];
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      chatBodies.push(
        route.request().postDataJSON() as (typeof chatBodies)[number],
      );
      const sse = [
        `data: ${JSON.stringify({ choices: [{ delta: { content: "I will continue the dashboard work." } }] })}`,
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

    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("Continue the React dashboard we discussed.");
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(
      page.getByText(/i will continue the dashboard work/i),
    ).toBeVisible({ timeout: 15_000 });

    const userContent = chatBodies[0]?.messages?.find(
      (message) => message.role === "user",
    )?.content;
    const serializedUser =
      typeof userContent === "string"
        ? userContent
        : JSON.stringify(userContent ?? "");
    expect(serializedUser).toBe("Continue the React dashboard we discussed.");
    const userContext = chatBodies[0]?.userContext ?? "";
    expect(userContext).toContain("<user_context");
    expect(userContext).toContain(
      "I am building a React dashboard with TypeScript and Tailwind.",
    );
  });

  test("renders planning summary separately from the final answer and auto-collapses when done", async ({
    page,
  }) => {
    await mockThinkingChatStream(page, {
      notes:
        "I’ll explain the tradeoffs step by step and recommend the strongest option.",
      answer:
        "Option A wins on cost and maintainability while keeping latency low.",
    });
    await page.goto("/");

    const composer = page.getByPlaceholder(/message aibot/i);
    await composer.fill(
      "Think carefully and evaluate Option A versus Option B across cost, latency, and maintainability.",
    );
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByText(/option a wins on cost and maintainability/i),
    ).toBeVisible({ timeout: 15_000 });
    const thinkingToggle = page.getByRole("button", { name: /thinking/i });
    await expect(thinkingToggle).toBeVisible();
    await expect(thinkingToggle).toHaveAttribute("aria-expanded", "false");
    await thinkingToggle.click();
    await expect(
      page.getByText(/explain the tradeoffs step by step/i),
    ).toBeVisible();
    await expect(
      page.getByText(/private planning notes|aibot-planning-context/i),
    ).toHaveCount(0);
  });

  test("keeps identity planning grounded and removes a copied panel from the answer", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "aibot-user-guidance-v1",
        JSON.stringify([
          {
            id: "user-name",
            kind: "memory",
            content: "My name is Suryanshu Nabheet.",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ]),
      );
    });

    const requests: {
      thinkingStage?: string;
      userContext?: string;
      messages?: { role: string; content: unknown }[];
    }[] = [];
    const leakedPanel = [
      "Thinking Panel",
      "",
      "- Request: Identify the user.",
      "- Approach: Use the user-shared profile detail.",
      "- Evidence: The user's name is Suryanshu Nabheet.",
      "- Uncertainty: None.",
      "",
      "---",
      "",
      "I am Suryanshu Nabheet.",
    ].join("\n");
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const request = route
        .request()
        .postDataJSON() as (typeof requests)[number];
      requests.push(request);
      const responseText =
        request.thinkingStage === "thinking"
          ? 'The user asked "who am i". I should lead with "Thinking Panel", then state their name from saved profile context.'
          : requests.filter((item) => item.thinkingStage === "final").length ===
              1
            ? leakedPanel
            : "I am Suryanshu Nabheet.";
      const body = [
        `data: ${JSON.stringify({ choices: [{ delta: { content: responseText } }] })}`,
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

    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("Think carefully and tell me who am i");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(page.getByText("I am Suryanshu Nabheet.")).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByText(/Thinking Panel/).filter({ visible: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: /thinking/i }).click();
    await expect(page.getByText(/who am i/i).last()).toBeVisible();
    expect(requests.map((request) => request.thinkingStage)).toEqual([
      "thinking",
      "final",
    ]);
    expect(requests[0]?.userContext ?? "").toContain(
      "My name is Suryanshu Nabheet.",
    );
  });
});
