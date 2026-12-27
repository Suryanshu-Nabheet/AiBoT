import type { ThinkingStage } from "@/lib/chat/thinking-mode";

/**
 * Generation controls for local Ollama requests:
 * - `"native"`: enables the model's real built-in reasoning stream (`message.thinking`)
 *   in a single pass (used for reasoning models like Qwen3.5 / Qwen3 / DeepSeek-R1).
 * - `"thinking"`: stage-1 fallback when a model does not support native thinking.
 * - `"final"` / `null`: disables duplicate native thinking on the final/fast path.
 */
export function getOllamaGenerationControls(
  stage: ThinkingStage | "native" | null,
) {
  if (stage === "native") {
    return {
      think: true,
      options: { num_ctx: 8_192, num_predict: 4_096 },
    };
  }

  if (stage === "thinking") {
    return {
      think: false,
      options: { num_ctx: 8_192, num_predict: 2_048 },
    };
  }

  return {
    think: false,
    options: { num_ctx: 8_192, num_predict: 4_096 },
  };
}
