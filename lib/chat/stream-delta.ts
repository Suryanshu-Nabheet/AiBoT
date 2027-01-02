/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import type { ToolCallChunk } from "@/lib/agent/tools";

/** Extract text delta from one Ollama NDJSON line. */
export function deltaFromOllamaLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const data = JSON.parse(trimmed);
    const content = data.message?.content || data.response;
    return content ? String(content) : null;
  } catch {
    return null;
  }
}

/** Extract reasoning/thinking delta from one Ollama NDJSON line. */
export function reasoningDeltaFromOllamaLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const data = JSON.parse(trimmed);
    const thinking = data.message?.thinking || data.thinking;
    return thinking ? String(thinking) : null;
  } catch {
    return null;
  }
}

/** Extract tool calls emitted by Ollama on one NDJSON line. */
export function toolCallsFromOllamaLine(line: string): ToolCallChunk[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  try {
    const data = JSON.parse(trimmed);
    const calls = data.message?.tool_calls;
    return Array.isArray(calls) ? (calls as ToolCallChunk[]) : [];
  } catch {
    return [];
  }
}

/** Extract text delta from one OpenAI-style SSE line. */
export function deltaFromSseLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith("data: ")) return null;
  if (trimmed === "data: [DONE]") return null;
  try {
    const data = JSON.parse(trimmed.slice(6));
    const content = data.choices?.[0]?.delta?.content || data.content;
    return content ? String(content) : null;
  } catch {
    return null;
  }
}

/** Extract native reasoning delta (OpenRouter / DeepSeek / Qwen / etc.) from an SSE line. */
export function reasoningDeltaFromSseLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith("data: ")) return null;
  if (trimmed === "data: [DONE]") return null;
  try {
    const data = JSON.parse(trimmed.slice(6));
    const delta = data.choices?.[0]?.delta;
    const reasoning =
      delta?.reasoning_content || delta?.reasoning || data.reasoning;
    return reasoning ? String(reasoning) : null;
  } catch {
    return null;
  }
}

/** Extract streaming tool call deltas (OpenAI / OpenRouter / Gemini / DeepSeek) from an SSE line. */
export function toolCallsDeltaFromSseLine(line: string): ToolCallChunk[] {
  const trimmed = line.trim();
  if (!trimmed || !trimmed.startsWith("data: ")) return [];
  if (trimmed === "data: [DONE]") return [];
  try {
    const data = JSON.parse(trimmed.slice(6));
    const calls = data.choices?.[0]?.delta?.tool_calls;
    return Array.isArray(calls) ? (calls as ToolCallChunk[]) : [];
  } catch {
    return [];
  }
}
