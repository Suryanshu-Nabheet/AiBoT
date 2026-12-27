/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import {
  normalizeSpokenText,
  splitIntoSpokenSentences,
} from "@/lib/voice/spoken-response";
import { pickBestSpeechVoice } from "@/lib/voice/transcript";

describe("normalizeSpokenText", () => {
  it("converts LaTeX formulas and math symbols into natural spoken English", () => {
    const raw =
      "Einstein showed $$E = mc^2$$, and for a right triangle \\(a^2 + b^2 = c^2\\). Speed is $\\frac{d}{t}$ and area uses $\\sqrt{x}$.";
    const out = normalizeSpokenText(raw);
    expect(out).toContain("E equals mc squared");
    expect(out).toContain("a squared + b squared equals c squared");
    expect(out).toContain("d over t");
    expect(out).toContain("the square root of x");
    expect(out).not.toContain("\\frac");
    expect(out).not.toContain("\\sqrt");
    expect(out).not.toContain("$$");
  });

  it("strips markdown, code blocks, URLs, emojis, and expands abbreviations", () => {
    const raw = [
      "### Quick Answer",
      "- It's fast, e.g. 50% faster vs. older tools 🚀",
      "- Check https://example.com/docs/intro for details [1].",
      "```js\nconsole.log('hi');\n```",
      "Use `npm start` & keep it simple (etc.).",
    ].join("\n");

    const out = normalizeSpokenText(raw);
    expect(out).not.toContain("###");
    expect(out).not.toContain("https://");
    expect(out).not.toContain("🚀");
    expect(out).not.toContain("```");
    expect(out).not.toContain("[1]");
    expect(out).toContain("for example,");
    expect(out).toContain("50 percent");
    expect(out).toContain("versus");
    expect(out).toContain("and so on");
    expect(out).toContain("and keep it simple");
    expect(out).toContain("I can share that code in regular chat");
  });

  it("preserves currency amounts like $20", () => {
    expect(normalizeSpokenText("It costs $20 or $49.99 per month.")).toBe(
      "It costs $20 or $49.99 per month.",
    );
  });
});

describe("splitIntoSpokenSentences", () => {
  it("groups short sentences into smooth chunks under the character limit", () => {
    const text =
      "First, take a breath. Next, look at the big picture. Then we break it down step by step until it feels effortless.";
    const chunks = splitIntoSpokenSentences(text, 70);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.join(" ")).toBe(text);
  });
});

describe("pickBestSpeechVoice", () => {
  it("prefers Indian Jarvis-style male voices first for English", () => {
    const fakeVoices = [
      { name: "Fred", lang: "en-US" },
      { name: "Google US English", lang: "en-US" },
      { name: "Daniel", lang: "en-GB" },
      { name: "Rishi", lang: "en-IN" },
      { name: "Samantha", lang: "en-US" },
    ] as SpeechSynthesisVoice[];

    expect(pickBestSpeechVoice(fakeVoices, "en")?.name).toBe("Rishi");

    const withPrabhat = [
      ...fakeVoices,
      { name: "Microsoft Prabhat Online (Natural)", lang: "en-IN" },
    ] as SpeechSynthesisVoice[];
    expect(pickBestSpeechVoice(withPrabhat, "en")?.name).toBe(
      "Microsoft Prabhat Online (Natural)",
    );
  });

  it("falls back to refined British male voices when no Indian voice is installed", () => {
    const fakeVoices = [
      { name: "Fred", lang: "en-US" },
      { name: "Google US English", lang: "en-US" },
      { name: "Daniel (Enhanced)", lang: "en-GB" },
      { name: "Samantha", lang: "en-US" },
    ] as SpeechSynthesisVoice[];

    expect(pickBestSpeechVoice(fakeVoices, "en")?.name).toBe(
      "Daniel (Enhanced)",
    );
  });

  it("picks natural Hindi voices for hi locale", () => {
    const fakeVoices = [
      { name: "Daniel", lang: "en-GB" },
      { name: "Microsoft Madhur Online (Natural)", lang: "hi-IN" },
      { name: "Lekha", lang: "hi-IN" },
    ] as SpeechSynthesisVoice[];

    expect(pickBestSpeechVoice(fakeVoices, "hi")?.name).toBe(
      "Microsoft Madhur Online (Natural)",
    );
  });
});
