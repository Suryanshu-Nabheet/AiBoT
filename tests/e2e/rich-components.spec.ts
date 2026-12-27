/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { test, expect } from "@playwright/test";
import { mockChatStream } from "./helpers/mock-chat";

const RICH_RESPONSE = [
  "## How Reinforcement Learning Works",
  "",
  "```",
  "AGENT",
  "  ↓",
  "[Environment] ← State, Action → Reward/Signal",
  "  │",
  "Agent learns to improve policy over time",
  "```",
  "",
  "> [!TIP]",
  "> Start with a small reward signal so the policy converges steadily.",
  "",
  "```metrics",
  JSON.stringify([
    { label: "Training Steps", value: "1.2M", delta: "+18%", trend: "up" },
    { label: "Success Rate", value: "94.6%", delta: "+4.2%", trend: "up" },
    { label: "Latency", value: "12 ms", delta: "-3 ms", trend: "up" },
  ]),
  "```",
  "",
  "```chart",
  JSON.stringify({
    type: "bar",
    title: "Reward Curve",
    subtitle: "Average episode reward by stage",
    data: [
      { stage: "Init", reward: 12 },
      { stage: "Mid", reward: 48 },
      { stage: "Final", reward: 89 },
    ],
  }),
  "```",
  "",
  "| Algorithm | Type | Sample Efficiency |",
  "| --- | --- | --- |",
  "| PPO | On-policy | Medium |",
  "| SAC | Off-policy | High |",
  "| DQN | Value-based | Medium |",
  "| TD3 | Off-policy | High |",
  "| A2C | On-policy | Low |",
  "",
  "```steps",
  JSON.stringify({
    title: "Study Roadmap",
    steps: [
      {
        title: "Learn Markov Decision Processes",
        detail: "States, actions, rewards.",
      },
      { title: "Implement Q-learning", detail: "Build a simple gridworld." },
    ],
  }),
  "```",
  "",
  "```quiz",
  JSON.stringify({
    title: "Quick Check",
    questions: [
      {
        question: "What does the environment return after an agent acts?",
        options: ["Weights only", "Next state and reward", "Source code"],
        answer: 1,
        explanation:
          "Each step transitions the state and emits a scalar reward.",
      },
    ],
  }),
  "```",
  "",
  "```diff",
  "- learning_rate = 0.5",
  "+ learning_rate = 0.0003",
  "```",
].join("\n");

test.describe("Rich interactive response components", () => {
  test("renders ASCII diagram, callout, metrics, chart, sortable table, steps, quiz, and diff interactively", async ({
    page,
  }) => {
    await mockChatStream(page, RICH_RESPONSE);

    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("Explain reinforcement learning interactively");
    await page.getByRole("button", { name: /send message/i }).click();

    // Callout card
    await expect(page.locator('[data-callout="tip"]')).toBeVisible({
      timeout: 15_000,
    });

    // ASCII diagram renders in a single diagram card, not inline pill strips
    await expect(
      page.getByRole("button", { name: /copy diagram/i }),
    ).toBeVisible();

    // Metrics cards
    await expect(page.getByTestId("rich-metrics-block")).toBeVisible();
    await expect(page.getByText("94.6%")).toBeVisible();

    // Chart block + interactive type switcher
    const chart = page.getByTestId("rich-chart-block");
    await expect(chart).toBeVisible();
    await chart.getByRole("button", { name: /^line$/i }).click();

    // Interactive sortable + filterable table
    const table = page.getByTestId("interactive-table");
    await expect(table).toBeVisible();
    await table.getByLabel(/filter table rows/i).fill("SAC");
    await expect(table.getByText("1 row")).toBeVisible();
    await table.getByLabel(/filter table rows/i).fill("");
    await expect(table.getByText("5 rows")).toBeVisible();

    // Interactive steps checklist
    const steps = page.getByTestId("rich-steps-block");
    await expect(steps).toContainText("0/2 done");
    await steps.getByRole("button", { name: /markov decision/i }).click();
    await expect(steps).toContainText("1/2 done");

    // Interactive quiz
    const quiz = page.getByTestId("rich-quiz-block");
    await quiz.getByRole("button", { name: /next state and reward/i }).click();
    await expect(quiz).toContainText("1/1 correct");

    // Diff viewer
    await expect(page.getByText("+1", { exact: true })).toBeVisible();
    await expect(page.getByText("-1", { exact: true })).toBeVisible();
  });
});
