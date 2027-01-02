/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { test, expect } from "@playwright/test";

test.describe("Header tooltip placement", () => {
  test("sidebar toggle tooltip does not overlap the adjacent search button", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Header hover tooltips are desktop-only.");
    await page.goto("/");

    const header = page.locator("header");
    const toggle = header.getByRole("button", { name: /toggle sidebar/i });
    const search = header.getByRole("button", { name: /search & commands/i });
    await toggle.hover();

    const tooltip = page.getByText(/^Toggle sidebar \((⌘B|Ctrl\+B)\)$/);
    await expect(tooltip).toBeVisible();

    const [tooltipBox, searchBox] = await Promise.all([
      tooltip.boundingBox(),
      search.boundingBox(),
    ]);
    expect(tooltipBox && searchBox).toBeTruthy();
    if (tooltipBox && searchBox) {
      const overlaps =
        tooltipBox.x < searchBox.x + searchBox.width &&
        tooltipBox.x + tooltipBox.width > searchBox.x &&
        tooltipBox.y < searchBox.y + searchBox.height &&
        tooltipBox.y + tooltipBox.height > searchBox.y;
      expect(overlaps).toBe(false);
    }

    await search.hover();
    await expect(
      page.getByText(/^Search & commands \((⌘K|Ctrl\+K)\)$/),
    ).toBeVisible();
  });
});
