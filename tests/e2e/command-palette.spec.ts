/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { expect, test } from "@playwright/test";

test.describe("Command palette search", () => {
  test("returns precise matches for theme, light, dark, and settings queries", async ({
    page,
  }) => {
    await page.goto("/");

    const openPalette = async () => {
      await page
        .locator("header")
        .getByRole("button", { name: /search & commands/i })
        .click();
      const input = page.getByPlaceholder("Type a command or search...");
      await expect(input).toBeVisible();
      return input;
    };

    const items = page.locator("[cmdk-item]");

    // "light" -> ONLY Light Mode, auto-selected, Enter switches theme
    let input = await openPalette();
    await input.fill("light");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("Light Mode");
    await expect(items.first()).toHaveAttribute("data-selected", "true");
    await input.press("Enter");
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.documentElement.classList.contains("light"),
        ),
      )
      .toBe(true);

    // "dark" -> ONLY Dark Mode, Enter switches theme back
    input = await openPalette();
    await input.fill("dark");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("Dark Mode");
    await input.press("Enter");
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        ),
      )
      .toBe(true);

    // "theme" -> ONLY the 3 appearance options
    input = await openPalette();
    await input.fill("theme");
    await expect(items).toHaveCount(3);
    const themeTexts = await items.allTextContents();
    expect(themeTexts.some((t) => t.includes("Light Mode"))).toBe(true);
    expect(themeTexts.some((t) => t.includes("Dark Mode"))).toBe(true);
    expect(themeTexts.some((t) => t.includes("System Theme"))).toBe(true);

    // "openai" -> ONLY API Keys
    await input.fill("openai");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("API Keys");

    // "ollama" -> ONLY Local Models (Ollama)
    await input.fill("ollama");
    await expect(items).toHaveCount(1);
    await expect(items.first()).toContainText("Local Models (Ollama)");
  });
});
