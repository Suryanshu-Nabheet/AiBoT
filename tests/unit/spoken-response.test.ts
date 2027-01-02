/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import {
  formatForSpeechSynthesis,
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

describe("formatForSpeechSynthesis", () => {
  it("spells out initialisms like AGI, API, LLM, GPU, and URL naturally", () => {
    const out = formatForSpeechSynthesis(
      "AGI will rely on AI APIs, LLMs, and GPUs over a secure URL.",
    );
    expect(out).toContain("A G I");
    expect(out).toContain("A I");
    expect(out).toContain("A P Is");
    expect(out).toContain("L L Ms");
    expect(out).toContain("G P Us");
    expect(out).toContain("U R L");
  });

  it("handles lowercase words safely and pronounces tech terms and units naturally", () => {
    const out = formatForSpeechSynthesis(
      "NASA helps us build Next.js apps with SQL, 16GB RAM, and 200ms latency.",
    );
    expect(out).toContain("NASA");
    expect(out).toContain(" helps us ");
    expect(out).toContain("Next J S");
    expect(out).toContain("sequel");
    expect(out).toContain("16 gigabytes");
    expect(out).toContain("200 milliseconds");
  });
});

describe("pickBestSpeechVoice", () => {
  it("prefers original British Jarvis-style voices and skips Indian-accent English voices", () => {
    const fakeVoices = [
      { name: "Rishi", lang: "en-IN" },
      { name: "Microsoft Prabhat Online (Natural)", lang: "en-IN" },
      { name: "Google US English", lang: "en-US" },
      { name: "Daniel", lang: "en-GB" },
      { name: "Samantha", lang: "en-US" },
    ] as SpeechSynthesisVoice[];

    expect(pickBestSpeechVoice(fakeVoices, "en")?.name).toBe("Daniel");

    const withEnhanced = [
      ...fakeVoices,
      { name: "Daniel (Enhanced)", lang: "en-GB" },
    ] as SpeechSynthesisVoice[];
    expect(pickBestSpeechVoice(withEnhanced, "en")?.name).toBe(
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
