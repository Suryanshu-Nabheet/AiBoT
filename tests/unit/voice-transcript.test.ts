/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import {
  assembleSpeechTranscript,
  cleanVoiceSpeechText,
  joinTranscriptSegments,
} from "@/lib/voice/transcript";

describe("voice transcript utilities", () => {
  it("deduplicates cumulative browser SpeechRecognition results without stuttering", () => {
    const cumulative = [
      { isFinal: false, 0: { transcript: "Who" } },
      { isFinal: false, 0: { transcript: "Who is" } },
      { isFinal: false, 0: { transcript: "Who is Sur" } },
      { isFinal: false, 0: { transcript: "Who is Suryanshu" } },
    ];
    expect(assembleSpeechTranscript(cumulative).combined).toBe(
      "Who is Suryanshu",
    );
  });

  it("joins finalized and interim segments cleanly without repeating overlap", () => {
    const mixed = [
      { isFinal: true, 0: { transcript: "What is WebRTC" } },
      { isFinal: false, 0: { transcript: "WebRTC and how does it work" } },
    ];
    expect(assembleSpeechTranscript(mixed)).toEqual({
      finalText: "What is WebRTC",
      interimText: "WebRTC and how does it work",
      combined: "What is WebRTC and how does it work",
    });
  });

  it("joins dictated chunks onto existing composer text cleanly", () => {
    expect(joinTranscriptSegments("Explain", "Explain React hooks")).toBe(
      "Explain React hooks",
    );
    expect(joinTranscriptSegments("Tell me about", "WebRTC")).toBe(
      "Tell me about WebRTC",
    );
    expect(joinTranscriptSegments("", "Hello world")).toBe("Hello world");
  });

  it("strips Markdown formatting and code blocks before text-to-speech", () => {
    const cleaned = cleanVoiceSpeechText(
      "Here is **bold** and `code`.\n```js\nconsole.log(1)\n```\nSee [docs](https://example.com).",
    );
    expect(cleaned).not.toContain("**");
    expect(cleaned).not.toContain("console.log");
    expect(cleaned).toContain("I can share that code in regular chat");
    expect(cleaned).toContain("docs");
    expect(cleaned).not.toContain("https://example.com");
  });
});
