import { describe, expect, it } from "vitest";
import { getOllamaGenerationControls } from "@/lib/chat/ollama-generation-controls";

describe("getOllamaGenerationControls", () => {
  it("enables native thinking for single-pass reasoning models", () => {
    expect(getOllamaGenerationControls("native")).toEqual({
      think: true,
      options: { num_ctx: 8_192, num_predict: 4_096 },
    });
  });

  it("gives the thinking stage room to finish without truncating mid-sentence", () => {
    expect(getOllamaGenerationControls("thinking")).toEqual({
      think: false,
      options: { num_ctx: 8_192, num_predict: 2_048 },
    });
  });

  it("uses the completed planning stage instead of duplicating native reasoning", () => {
    expect(getOllamaGenerationControls("final")).toEqual({
      think: false,
      options: { num_ctx: 8_192, num_predict: 4_096 },
    });
  });

  it("keeps Ollama's normal response on the fast path when Thinking is off", () => {
    expect(getOllamaGenerationControls(null)).toEqual({
      think: false,
      options: { num_ctx: 8_192, num_predict: 4_096 },
    });
  });
});
