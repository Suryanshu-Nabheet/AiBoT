/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { test, expect } from "@playwright/test";
import { mockChatStream } from "./helpers/mock-chat";

function installMockSpeechRecognition() {
  const win = window as unknown as {
    __mockSpeech: {
      aborted: number;
      stopped: number;
      emit: (transcript: string) => void;
    };
    SpeechRecognition: unknown;
    webkitSpeechRecognition: unknown;
  };

  let activeInstance: {
    onstart: (() => void) | null;
    onresult: ((event: unknown) => void) | null;
    onend: (() => void) | null;
    onerror: ((event: unknown) => void) | null;
  } | null = null;
  let staleOnResult: ((event: unknown) => void) | null = null;

  const state = {
    aborted: 0,
    stopped: 0,
    emit(transcript: string) {
      const handler = activeInstance?.onresult ?? staleOnResult;
      if (!handler) return;
      handler({
        results: [
          Object.assign([{ transcript, confidence: 0.99 }], { isFinal: true }),
        ],
      });
    },
  };

  function MockSpeechRecognition() {
    const instance = {
      continuous: false,
      interimResults: false,
      lang: "en-US",
      onstart: null as (() => void) | null,
      onresult: null as ((event: unknown) => void) | null,
      onend: null as (() => void) | null,
      onerror: null as ((event: unknown) => void) | null,
      start() {
        activeInstance = instance;
        staleOnResult = null;
        instance.onstart?.();
      },
      stop() {
        state.stopped += 1;
        activeInstance = null;
        instance.onend?.();
      },
      abort() {
        state.aborted += 1;
        staleOnResult = instance.onresult;
        activeInstance = null;
        instance.onend?.();
      },
    };
    return instance;
  }

  win.__mockSpeech = state;
  win.SpeechRecognition = MockSpeechRecognition;
  win.webkitSpeechRecognition = MockSpeechRecognition;
}

test.describe("Composer voice dictation lifecycle", () => {
  test("stops the mic on send and ignores late trailing transcripts", async ({
    page,
  }) => {
    await page.addInitScript(installMockSpeechRecognition);
    await mockChatStream(page, "Hello back!");

    await page.goto("/");
    const micButton = page.getByRole("button", { name: /voice input/i });
    await micButton.click();

    await expect(
      page.getByRole("button", { name: /stop voice input/i }),
    ).toBeVisible();

    await page.evaluate(() => {
      (
        window as unknown as {
          __mockSpeech: { emit: (text: string) => void };
        }
      ).__mockSpeech.emit("hello from mic");
    });

    const textarea = page.locator("textarea");
    await expect(textarea).toHaveValue("hello from mic");

    await page.getByRole("button", { name: /send message/i }).click();

    await expect(
      page.getByRole("button", { name: /^voice input$/i }),
    ).toBeVisible();
    await expect(textarea).toHaveValue("");

    const stats = await page.evaluate(
      () =>
        (
          window as unknown as {
            __mockSpeech: { aborted: number; stopped: number };
          }
        ).__mockSpeech,
    );
    expect(stats.aborted).toBe(1);

    // Late trailing transcript after send must NOT repopulate the empty composer.
    await page.evaluate(() => {
      (
        window as unknown as {
          __mockSpeech: { emit: (text: string) => void };
        }
      ).__mockSpeech.emit("hello from mic trailing word");
    });
    await expect(textarea).toHaveValue("");
  });

  test("stops listening on Escape while keeping dictated draft text", async ({
    page,
  }) => {
    await page.addInitScript(installMockSpeechRecognition);
    await mockChatStream(page, "ok");

    await page.goto("/");
    await page.getByRole("button", { name: /voice input/i }).click();
    await expect(
      page.getByRole("button", { name: /stop voice input/i }),
    ).toBeVisible();

    await page.evaluate(() => {
      (
        window as unknown as {
          __mockSpeech: { emit: (text: string) => void };
        }
      ).__mockSpeech.emit("draft to keep");
    });

    const textarea = page.locator("textarea");
    await expect(textarea).toHaveValue("draft to keep");

    await textarea.focus();
    await page.keyboard.press("Escape");

    await expect(
      page.getByRole("button", { name: /^voice input$/i }),
    ).toBeVisible();
    await expect(textarea).toHaveValue("draft to keep");
  });
});
