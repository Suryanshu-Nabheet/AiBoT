/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { test, expect } from "@playwright/test";
import JSZip from "jszip";
import { deflateSync } from "node:zlib";
import { mockChatStream } from "./helpers/mock-chat";

async function ensureChatIsVisibleInSidebar(
  page: import("@playwright/test").Page,
  title: string,
) {
  const chat = page
    .locator('[data-sidebar="menu-button"]')
    .filter({ hasText: title })
    .first();

  if (!(await chat.isVisible())) {
    const sidebarToggle = page.getByRole("button", {
      name: /toggle sidebar/i,
    });
    if (await sidebarToggle.isVisible()) await sidebarToggle.click();
  }

  await expect(chat).toBeVisible({ timeout: 10_000 });
  return chat;
}

test.describe("Chat layout after first message", () => {
  test("repairs a packed Mermaid response and renders the diagram", async ({
    page,
  }) => {
    const malformed = [
      "Here is the architecture:",
      "",
      "```mermaid",
      "flowchart TD     Subgraph Development         Dev1[Developer<br>Git Repository] --> Build[Build<br>Create Package]         Build --> Deploy{Deploy}         subgraph Deployment Options             Option1[Edge Network<br>Global CDN]             Option2[Custom Domain<br>.dev/.vercel.app]             Option3[Different Region<br>e.g., .myvercelapp.io]         end         Deploy --> Subgraph{Network Choice}         Option1 --> EdgeDeploy[Delivery<br>To Global Users]         Option2 --> CustomDeploy[Deployment<br>For Personal Use]         subgraph Monitoring         Mon[Live Logs<br>and Analytics]         Alert[Alerts<br>When Issues Arise]     end         End([Production])         End --> Subgraph{Real-Time Ops}         Build --> Subgraph         Dev1 --> Subgraph         Deploy --> Monitor",
      "```",
    ].join("\n");
    await mockChatStream(page, malformed);
    await page.goto("/");
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("Show me the architecture");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(page.locator(".mermaid-fit svg.flowchart")).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByText("The diagram could not be repaired automatically."),
    ).toHaveCount(0);
  });

  test("repairs the malformed AGI Mermaid response", async ({ page }) => {
    const malformed = `The Pathway from Narrow AI to AGI

\`\`\`mermaid
flowchart TD
    Start((Current AI / Narrow AI)) --> |Task Specific | TaskAI1[Specialized Tasks]
    TaskAI1 -->|Learning | MLModel[Machine Learning Models]
    MLModel -->|Generalization Gap | [Narrow Capabilities]
    Subgraph AGI_Path["Path to AGI"]
        AGI1[General Reasoning] --> AGICap[Full Cognitive Abilities]
        Subgraph ASI_Path["Future Pathway"]
            AGICap -->|Optimization| ASI[Artificial Superintelligence]
        end
    end
    Start ==> |Goal | End((AGI / ASI State))
\`\`\``;
    await mockChatStream(page, malformed);
    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("what is agi");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(page.locator(".mermaid-fit svg.flowchart")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Could not generate diagram.")).toHaveCount(0);
  });

  test("shows a compact message when a Mermaid diagram cannot be rendered", async ({
    page,
  }) => {
    await mockChatStream(
      page,
      "```mermaid\nthis is not valid Mermaid syntax\n```",
    );
    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("make a diagram");
    await page.getByRole("button", { name: /send message/i }).click();

    const failure = page.getByText("Could not generate diagram.", {
      exact: true,
    });
    await expect(failure).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel("Scrollable diagram preview")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Copy diagram source" }),
    ).toHaveCount(0);
    await expect(page.locator("pre:visible")).toHaveCount(0);
  });

  test("composer moves to thread mode with user bubble", async ({ page }) => {
    await mockChatStream(page);
    await page.goto("/");

    const composer = page.getByPlaceholder(/message aibot/i);
    await composer.click();
    await page.keyboard.type("ping");
    const send = page.getByRole("button", { name: /send message/i });
    await expect(send).toBeEnabled({ timeout: 5_000 });
    await send.click();
    await expect(page.getByPlaceholder(/send follow-up/i)).toBeFocused();

    await expect(
      page.locator("main").getByText("ping", { exact: true }),
    ).toBeVisible({
      timeout: 15_000,
    });
    const followupComposer = page.getByPlaceholder(/send follow-up/i);
    await expect(
      page.locator("main").getByText("pong", { exact: true }),
    ).toBeVisible();
    await expect(followupComposer).toBeFocused();
    await followupComposer.fill("second prompt without another click");
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(
      page
        .locator("main")
        .getByText("second prompt without another click", { exact: true }),
    ).toBeVisible();
    await expect(followupComposer).toBeFocused();
    await page.keyboard.type("ready for the next prompt");
    await expect(followupComposer).toHaveValue("ready for the next prompt");

    const recentChat = page
      .locator('[data-sidebar="menu-button"]')
      .filter({ hasText: "ping" })
      .first();
    if (!(await recentChat.isVisible())) {
      await page.getByRole("button", { name: /toggle sidebar/i }).click();
    }
    await expect(recentChat).toBeVisible();
    await expect(recentChat.locator("[title]")).toHaveCount(0);
    const recentChatBox = await recentChat.boundingBox();
    expect(recentChatBox?.height).toBeLessThanOrEqual(36);

    await expect(followupComposer).toBeVisible();
    await expect(page.getByText(/what can i help you with today/i)).toHaveCount(
      0,
    );
  });

  test("reopens a saved conversation after a full page reload", async ({
    page,
  }) => {
    await mockChatStream(page, "This answer should survive a reload.");
    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("Keep this chat");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByText("This answer should survive a reload."),
    ).toBeVisible({ timeout: 15_000 });
    await ensureChatIsVisibleInSidebar(page, "Keep this chat");
    await page.waitForTimeout(500);
    await page.reload();

    const savedChat = await ensureChatIsVisibleInSidebar(
      page,
      "Keep this chat",
    );
    await savedChat.click();
    await expect(page).toHaveURL(/\/chat\//);
    await expect(
      page.locator("main").getByText("Keep this chat", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("This answer should survive a reload."),
    ).toBeVisible();
  });

  test("collapses multiple queued prompts and reveals per-prompt actions on hover", async ({
    page,
  }) => {
    let thinkingTurnCount = 0;
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = (route.request().postDataJSON() ?? {}) as {
        thinkingStage?: string;
      };
      const isThinkingStage = body.thinkingStage === "thinking";
      if (isThinkingStage) thinkingTurnCount += 1;
      if (isThinkingStage && thinkingTurnCount === 1)
        await new Promise((resolve) => setTimeout(resolve, 8_000));
      const text = isThinkingStage
        ? "Reasoning through the request before replying."
        : "pong";
      await route
        .fulfill({
          status: 200,
          contentType: "text/event-stream",
          body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`,
        })
        .catch(() => undefined);
    });

    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("first prompt");
    await page.getByRole("button", { name: /send message/i }).click();
    const composer = page.getByPlaceholder(/send follow-up/i);
    await expect(composer).toBeVisible();

    await composer.fill("queued follow-up");
    await composer.press("Enter");
    await composer.fill("second queued follow-up");
    await composer.press("Enter");
    const queue = page.getByTestId("prompt-queue");
    const composerForm = page.getByTestId("chat-composer-form");
    await expect
      .poll(() =>
        composerForm.evaluate(
          (element) => getComputedStyle(element).backgroundColor,
        ),
      )
      .toBe("rgba(0, 0, 0, 0)");
    await expect
      .poll(() =>
        page
          .getByTestId("composer-surface")
          .evaluate((element) => getComputedStyle(element).backgroundColor),
      )
      .not.toBe("rgba(0, 0, 0, 0)");
    const queueToggle = queue.getByRole("button", {
      name: /queued messages · 2/i,
    });
    await expect(queueToggle).toHaveAttribute("aria-expanded", "false");
    await queueToggle.click();
    await expect(queueToggle).toHaveAttribute("aria-expanded", "true");

    const queuedMessage = page.getByText("queued follow-up", { exact: true });
    await expect(queuedMessage).toBeVisible();
    const queuedRow = queuedMessage.locator("..");
    await queuedRow.hover();
    const sendQueuedNow = queuedRow.getByRole("button", {
      name: /send now: queued follow-up/i,
    });
    const removeQueuedMessage = queuedRow.getByRole("button", {
      name: /remove queued prompt/i,
    });
    await expect(sendQueuedNow).toBeVisible();
    await expect(removeQueuedMessage).toBeVisible();
    await removeQueuedMessage.click();
    await expect(queuedMessage).toHaveCount(0);
    const secondQueuedMessage = page.getByText("second queued follow-up", {
      exact: true,
    });
    const secondQueuedRow = secondQueuedMessage.locator("..");
    await secondQueuedRow.hover();
    await secondQueuedRow
      .getByRole("button", { name: /send now: second queued follow-up/i })
      .click();
    await expect(
      page
        .locator("main")
        .getByText("second queued follow-up", { exact: true }),
    ).toBeVisible();
    await expect.poll(() => thinkingTurnCount).toBe(2);
  });

  test("turns the active stop control into Send now for a typed follow-up", async ({
    page,
  }) => {
    let thinkingTurnCount = 0;
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      const body = (route.request().postDataJSON() ?? {}) as {
        thinkingStage?: string;
      };
      const isThinkingStage = body.thinkingStage === "thinking";
      if (isThinkingStage) thinkingTurnCount += 1;
      if (isThinkingStage && thinkingTurnCount === 1)
        await new Promise((resolve) => setTimeout(resolve, 8_000));
      const text = isThinkingStage
        ? "Reasoning through the request before replying."
        : "pong";
      await route
        .fulfill({
          status: 200,
          contentType: "text/event-stream",
          body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`,
        })
        .catch(() => undefined);
    });

    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("first prompt");
    await page.getByRole("button", { name: /send message/i }).click();
    const composer = page.getByPlaceholder(/send follow-up/i);
    await expect(composer).toBeVisible();
    await composer.fill("urgent follow-up");
    const sendNow = page.getByRole("button", { name: /^send now$/i });
    await expect(sendNow).toBeVisible();
    await sendNow.click();
    await expect(
      page.locator("main").getByText("urgent follow-up", { exact: true }),
    ).toBeVisible();
    await expect(composer).toBeFocused();
    await expect.poll(() => thinkingTurnCount).toBe(2);
  });

  test("keeps the Command voice action available in normal and busy chat", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      class MockSpeechRecognition {
        continuous = false;
        interimResults = false;
        lang = "";
        onstart: (() => void) | null = null;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        onresult:
          | ((event: { results: Array<Array<{ transcript: string }>> }) => void)
          | null = null;

        start() {
          this.onstart?.();
        }

        stop() {
          this.onend?.();
        }
      }

      Object.defineProperty(window, "SpeechRecognition", {
        configurable: true,
        value: MockSpeechRecognition,
      });
      Object.defineProperty(window, "webkitSpeechRecognition", {
        configurable: true,
        value: MockSpeechRecognition,
      });
    });
    await page.route("**/api/chat", async (route) => {
      if (route.request().method() !== "POST") {
        await route.continue();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 8_000));
      await route
        .fulfill({
          status: 200,
          contentType: "text/event-stream",
          body: `data: ${JSON.stringify({ choices: [{ delta: { content: "pong" } }] })}\n\ndata: [DONE]\n\n`,
        })
        .catch(() => undefined);
    });

    await page.goto("/");
    await page.getByPlaceholder(/message aibot/i).fill("first prompt");
    await page.keyboard.down("Meta");
    await expect(
      page.getByRole("button", { name: "Voice input" }),
    ).toBeVisible();
    await page.keyboard.up("Meta");
    await expect(
      page.getByRole("button", { name: /send message/i }),
    ).toBeVisible();
    await page.getByRole("button", { name: /send message/i }).click();

    const composer = page.getByPlaceholder(/send follow-up/i);
    await expect(composer).toBeVisible();
    await composer.fill("follow-up with voice shortcut");
    await expect(
      page.getByRole("button", { name: /^send now$/i }),
    ).toBeVisible();

    await page.keyboard.down("Meta");
    const voiceInput = page.getByRole("button", { name: "Voice input" });
    await expect(voiceInput).toBeVisible();
    await voiceInput.click();
    const stopVoiceInput = page.getByRole("button", {
      name: "Stop voice input",
    });
    await expect(stopVoiceInput).toBeVisible();
    await page.keyboard.up("Meta");
    await expect(stopVoiceInput).toBeVisible();
    await stopVoiceInput.click();
    await expect(
      page.getByRole("button", { name: /^send now$/i }),
    ).toBeVisible();
  });

  test("keeps long user prompts on the right with readable left-aligned text", async ({
    page,
  }) => {
    await mockChatStream(page);
    await page.goto("/");

    const prompt = Array(18)
      .fill(
        "Please explain how the upload flow handles a long document and keeps the conversation context readable.",
      )
      .join(" ");
    await page.getByPlaceholder(/message aibot/i).fill(prompt);
    await page.getByRole("button", { name: /send message/i }).click();

    const promptText = page.getByText(prompt, { exact: true });
    await expect(promptText).toBeVisible();
    await expect
      .poll(() =>
        promptText.evaluate((element) => getComputedStyle(element).textAlign),
      )
      .toBe("left");

    const message = promptText.locator("..").locator("..");
    const [messageBox, rowBox] = await Promise.all([
      message.boundingBox(),
      message.locator("..").boundingBox(),
    ]);
    expect(messageBox && rowBox).toBeTruthy();
    if (messageBox && rowBox) {
      expect(
        Math.abs(rowBox.x + rowBox.width - (messageBox.x + messageBox.width)),
      ).toBeLessThan(2);
      expect(messageBox.width).toBeLessThanOrEqual(577);
    }
  });

  test("attaches a PDF through the browser PDF.js loader", async ({ page }) => {
    await page.goto("/");

    const pdf = makePdf(
      "BT /F1 18 Tf 72 720 Td (Webpack PDF upload works) Tj ET",
    );

    await page.locator('input[type="file"]').first().setInputFiles({
      name: "webpack-upload.pdf",
      mimeType: "application/pdf",
      buffer: pdf,
    });

    await expect(
      page.getByText("webpack-upload.pdf", { exact: true }),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("renders image-only PDF pages as image attachments", async ({
    page,
  }) => {
    await page.goto("/");
    const scannedPdf = makePdf(
      "0.2 w 72 700 m 540 700 l S 72 680 m 540 680 l S",
    );

    await page.locator('input[type="file"]').first().setInputFiles({
      name: "scanned-notes.pdf",
      mimeType: "application/pdf",
      buffer: scannedPdf,
    });

    await expect(
      page.getByRole("img", { name: "scanned-notes.pdf · page 1" }),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("sends extracted Office text and image attachments to chat", async ({
    page,
  }) => {
    await page.goto("/");
    const response =
      "Here is the research synthesis.\n\n[[DOCUMENT_ANALYSIS]]\n## Key findings\nFiles received\n[[/DOCUMENT_ANALYSIS]]\n\nTaken together, these findings point to a consistent pattern.";
    let postedBody:
      | { messages: { content: unknown }[]; documentWork?: boolean }
      | undefined;
    await page.route("**/api/chat", async (route) => {
      const body = route.request().postDataJSON() as {
        messages: { content: unknown }[];
        documentWork?: boolean;
        thinkingStage?: string;
      };
      postedBody = body;
      const text =
        body.thinkingStage === "thinking"
          ? "Reviewing the attached documents and image before synthesizing."
          : response;
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`,
      });
    });

    const pixelPng = makeTinyPng();
    const docx = await makeDocxFixture(pixelPng);
    const pptx = await makePptxFixture();
    const xlsx = await makeXlsxFixture();
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles([
        {
          name: "notes.docx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          buffer: docx,
        },
        {
          name: "slides.pptx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          buffer: pptx,
        },
        {
          name: "data.xlsx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer: xlsx,
        },
        { name: "pixel.png", mimeType: "image/png", buffer: pixelPng },
      ]);

    await expect(page.getByText("notes.docx", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("slides.pptx", { exact: true })).toBeVisible();
    await expect(page.getByText("data.xlsx", { exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: "image1.jpg" })).toBeVisible();
    await expect(page.getByRole("img", { name: "pixel.jpg" })).toBeVisible();
    await page.getByPlaceholder(/message aibot/i).fill("Summarize these files");
    await page.getByRole("button", { name: /send message/i }).click();
    const documentCard = page.locator('[data-document-response="true"]');
    await expect(documentCard).toBeVisible({ timeout: 15_000 });
    await expect(documentCard.getByText("Key findings")).toBeVisible();
    await expect(documentCard.getByText("Files received")).toBeVisible();
    await expect(
      documentCard.getByText("Here is the research synthesis."),
    ).toHaveCount(0);
    await expect(
      documentCard.getByText(
        "Taken together, these findings point to a consistent pattern.",
      ),
    ).toHaveCount(0);
    await expect(
      page.getByText("Here is the research synthesis.", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Taken together, these findings point to a consistent pattern.",
        { exact: true },
      ),
    ).toBeVisible();

    expect(postedBody).toBeDefined();
    const payload = JSON.stringify(postedBody ?? {});
    expect(payload).toContain("Word fixture text");
    expect(payload).toContain("Slide fixture text");
    expect(payload).toContain("Spreadsheet fixture text");
    expect(payload).toContain("image_url");
    expect(postedBody?.documentWork).toBe(true);
    await expect(
      page.getByRole("button", { name: "Listen to response" }),
    ).toBeVisible();
    const downloadButton = page.getByRole("button", {
      name: "Download as PDF",
    });
    await expect(downloadButton).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await downloadButton.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("document-analysis.pdf");
  });

  test("keeps a conversational answer about an attachment outside the card", async ({
    page,
  }) => {
    await page.goto("/");
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: `data: ${JSON.stringify({ choices: [{ delta: { content: "The scan shows a receipt dated Tuesday." } }] })}\n\ndata: [DONE]\n\n`,
      });
    });
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: "receipt.pdf",
        mimeType: "application/pdf",
        buffer: makePdf("BT /F1 18 Tf 72 720 Td (Receipt) Tj ET"),
      });
    await expect(page.getByText("receipt.pdf", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("What does this scan show?");
    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByText("The scan shows a receipt dated Tuesday.", {
        exact: true,
      }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-document-response="true"]')).toHaveCount(
      0,
    );
  });

  test("uses the document card for explicit research requests without model markers", async ({
    page,
  }) => {
    await page.goto("/");
    await page.route("**/api/chat", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: `data: ${JSON.stringify({ choices: [{ delta: { content: "## Research brief\n\nFinding one: the sample is growing." } }] })}\n\ndata: [DONE]\n\n`,
      });
    });
    await page
      .getByPlaceholder(/message aibot/i)
      .fill("Do research on these sample figures and make a research brief");
    await page.getByRole("button", { name: /send message/i }).click();

    const documentCard = page.locator('[data-document-response="true"]');
    await expect(documentCard).toBeVisible({ timeout: 15_000 });
    await expect(documentCard.getByText("Research brief")).toBeVisible();
    await expect(
      documentCard.getByText("Finding one: the sample is growing."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Download as PDF" }),
    ).toBeVisible();
  });
});

function makePdf(content: string) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  const chunks = ["%PDF-1.4\n"];
  const offsets = [0];
  let length = Buffer.byteLength(chunks[0]);
  for (const [index, object] of objects.entries()) {
    offsets.push(length);
    const chunk = `${index + 1} 0 obj\n${object}\nendobj\n`;
    chunks.push(chunk);
    length += Buffer.byteLength(chunk);
  }
  const xrefOffset = length;
  chunks.push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  chunks.push(
    offsets
      .slice(1)
      .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
      .join(""),
  );
  chunks.push(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );
  return Buffer.from(chunks.join(""));
}

async function makeDocxFixture(png: Buffer) {
  const zip = new JSZip();
  zip.file(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Word fixture text</w:t></w:r></w:p></w:body></w:document>',
  );
  zip.file("word/media/image1.png", png);
  return zip.generateAsync({ type: "nodebuffer" });
}

async function makePptxFixture() {
  const zip = new JSZip();
  zip.file(
    "ppt/slides/slide1.xml",
    '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Slide fixture text</a:t></p:sld>',
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

async function makeXlsxFixture() {
  const zip = new JSZip();
  zip.file(
    "xl/sharedStrings.xml",
    '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Spreadsheet fixture text</t></si></sst>',
  );
  zip.file(
    "xl/worksheets/sheet1.xml",
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row></sheetData></worksheet>',
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

function makeTinyPng() {
  const chunk = (type: string, data: Buffer) => {
    const typeBytes = Buffer.from(type);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));
    return Buffer.concat([length, typeBytes, data, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.from([0, 255, 0, 0, 255]))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function crc32(bytes: Buffer) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
