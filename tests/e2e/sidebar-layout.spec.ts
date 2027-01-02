/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { test, expect } from "@playwright/test";

test.describe("Sidebar layout", () => {
  test("navigation actions align and chat history has a Recent heading", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === "mobile-chrome",
      "desktop sidebar only",
    );

    await page.goto("/");

    await expect(page.getByText("Recent", { exact: true })).toBeVisible();

    const newChat = page.getByRole("button", { name: "New Chat" });
    const voice = page.getByRole("button", { name: "Voice", exact: true });
    const [newChatBox, voiceBox] = await Promise.all([
      newChat.boundingBox(),
      voice.boundingBox(),
    ]);
    const [newChatIconBox, voiceIconBox] = await Promise.all([
      newChat.locator("span").first().boundingBox(),
      voice.locator("span").first().boundingBox(),
    ]);

    expect(newChatBox && voiceBox).toBeTruthy();
    expect(newChatIconBox && voiceIconBox).toBeTruthy();
    if (newChatBox && voiceBox && newChatIconBox && voiceIconBox) {
      expect(newChatBox.x).toBe(voiceBox.x);
      expect(newChatBox.width).toBe(voiceBox.width);
      expect(newChatBox.height).toBe(voiceBox.height);
      expect(newChatIconBox.x).toBe(voiceIconBox.x);
    }
  });

  test("pins and unpins a chat into the Pinned section across reloads", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === "mobile-chrome",
      "desktop sidebar only",
    );

    await page.addInitScript(() => {
      if (localStorage.getItem("conversations")) return;
      const now = new Date().toISOString();
      localStorage.setItem(
        "conversations",
        JSON.stringify({
          "chat-one": {
            id: "chat-one",
            title: "Important roadmap",
            createdAt: now,
            updatedAt: now,
            messages: [{ id: "m1", role: "user", content: "Plan Q1" }],
          },
        }),
      );
    });

    await page.goto("/");

    const row = page
      .locator("[data-sidebar='menu-item']")
      .filter({ hasText: "Important roadmap" });
    await expect(row).toBeVisible();

    await row.hover();
    await row.getByRole("button", { name: "Chat options" }).click();
    await page.getByRole("menuitem", { name: "Pin chat" }).click();

    await expect(page.getByText("Pinned", { exact: true })).toBeVisible();

    // Reload and confirm pin persists durably.
    await page.reload();
    await expect(page.getByText("Pinned", { exact: true })).toBeVisible();
    await expect(row).toBeVisible();

    // Unpin removes the Pinned section cleanly.
    await row.hover();
    await row.getByRole("button", { name: "Chat options" }).click();
    await page.getByRole("menuitem", { name: "Unpin chat" }).click();
    await expect(page.getByText("Pinned", { exact: true })).toHaveCount(0);
    await expect(row).toBeVisible();
  });

  test("keeps Recent heading pinned while scrolling a long chat list", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === "mobile-chrome",
      "desktop sidebar only",
    );

    await page.addInitScript(() => {
      const conversations: Record<string, unknown> = {};
      for (let i = 0; i < 30; i += 1) {
        const ts = new Date(Date.now() - i * 60_000).toISOString();
        conversations[`chat-${i}`] = {
          id: `chat-${i}`,
          title: `Conversation item ${i + 1}`,
          createdAt: ts,
          updatedAt: ts,
          messages: [{ id: `m-${i}`, role: "user", content: `Hello ${i}` }],
        };
      }
      localStorage.setItem("conversations", JSON.stringify(conversations));
    });

    await page.goto("/");

    const scroller = page.locator("[data-sidebar='content']");
    const heading = page.getByText("Recent", { exact: true });
    await expect(heading).toBeVisible();

    const before = await heading.boundingBox();
    const scrollerBox = await scroller.boundingBox();
    expect(before && scrollerBox).toBeTruthy();

    await scroller.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });

    const after = await heading.boundingBox();
    expect(after && scrollerBox).toBeTruthy();
    if (before && after && scrollerBox) {
      expect(Math.abs(after.y - scrollerBox.y)).toBeLessThanOrEqual(2);
    }
  });
});
