/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  AGENT_TOOLS,
  buildAgentSystemPrompt,
  finalizeToolCalls,
  mergeToolCallChunks,
  parseToolArguments,
  type AgentToolCall,
} from "@/lib/agent/tools";
import {
  toolCallsDeltaFromSseLine,
  toolCallsFromOllamaLine,
} from "@/lib/chat/stream-delta";
import { executeAgentToolCalls } from "@/lib/agent/execute-tools";

describe("AGENT_TOOLS and prompt", () => {
  it("exposes web_search, fetch_page, and search_memory with valid schemas", () => {
    const names = AGENT_TOOLS.map((tool) => tool.function.name);
    expect(names).toEqual(["web_search", "fetch_page", "search_memory"]);
    for (const tool of AGENT_TOOLS) {
      expect(tool.type).toBe("function");
      expect(tool.function.parameters.type).toBe("object");
      expect(tool.function.parameters.required.length).toBeGreaterThan(0);
    }
  });

  it("builds a concise agent system prompt with today's date and no keyword rules", () => {
    const today = new Date().toISOString().slice(0, 10);
    const prompt = buildAgentSystemPrompt({
      modelId: "ollama/qwen3.5:2b",
      includeTools: true,
    });
    expect(prompt).toContain(today);
    expect(prompt).toContain("web_search");
    expect(prompt).toContain("fetch_page");
    expect(prompt).toContain("search_memory");
    expect(prompt).toContain("parallel");
  });
});

describe("tool call chunk merging and parsing", () => {
  it("merges fragmented OpenAI SSE tool call deltas for parallel calls", () => {
    const map = new Map<number, AgentToolCall>();
    const lines = [
      `data: ${JSON.stringify({
        choices: [
          {
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: "call_search",
                  type: "function",
                  function: { name: "web_search", arguments: '{"queries":' },
                },
                {
                  index: 1,
                  id: "call_mem",
                  type: "function",
                  function: { name: "search_memory", arguments: '{"query":' },
                },
              ],
            },
          },
        ],
      })}`,
      `data: ${JSON.stringify({
        choices: [
          {
            delta: {
              tool_calls: [
                {
                  index: 0,
                  function: { arguments: '["AI news 2026"]}' },
                },
                {
                  index: 1,
                  function: { arguments: '"AI preferences"}' },
                },
              ],
            },
          },
        ],
      })}`,
    ];

    for (const line of lines) {
      mergeToolCallChunks(map, toolCallsDeltaFromSseLine(line));
    }

    const calls = finalizeToolCalls(map);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({
      id: "call_search",
      function: { name: "web_search" },
    });
    expect(parseToolArguments(calls[0].function.arguments)).toEqual({
      queries: ["AI news 2026"],
    });
    expect(calls[1]).toMatchObject({
      id: "call_mem",
      function: { name: "search_memory" },
    });
    expect(parseToolArguments(calls[1].function.arguments)).toEqual({
      query: "AI preferences",
    });
  });

  it("extracts complete Ollama object tool calls", () => {
    const line = JSON.stringify({
      message: {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            function: {
              name: "web_search",
              arguments: { queries: ["latest AI models 2026"] },
            },
          },
        ],
      },
    });
    const map = new Map<number, AgentToolCall>();
    mergeToolCallChunks(map, toolCallsFromOllamaLine(line));
    const calls = finalizeToolCalls(map);
    expect(calls).toHaveLength(1);
    expect(parseToolArguments(calls[0].function.arguments)).toEqual({
      queries: ["latest AI models 2026"],
    });
  });
});

describe("executeAgentToolCalls", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("executes multiple independent tool calls in parallel and merges search traces", async () => {
    const started: string[] = [];
    let releaseSearch!: () => void;
    let releaseFetch!: () => void;

    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/web-search") {
        started.push("web_search");
        await new Promise<void>((resolve) => {
          releaseSearch = resolve;
        });
        return new Response(
          JSON.stringify({
            batches: [
              {
                query: "AI news 2026",
                status: "complete",
                results: [
                  {
                    title: "AI Updates",
                    href: "https://example.com/ai",
                    domain: "example.com",
                    brand: "generic",
                    snippet: "Dec 27, 2026 — Fresh news.",
                  },
                ],
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url === "/api/tools/fetch-page") {
        started.push("fetch_page");
        await new Promise<void>((resolve) => {
          releaseFetch = resolve;
        });
        return new Response(
          JSON.stringify({
            url: "https://example.com/doc",
            text: "Detailed page body text.",
          }),
          { status: 200 },
        );
      }
      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    const traces: unknown[] = [];
    const controller = new AbortController();
    const executionPromise = executeAgentToolCalls(
      [
        {
          id: "c1",
          type: "function",
          function: {
            name: "web_search",
            arguments: JSON.stringify({ queries: ["AI news 2026"] }),
          },
        },
        {
          id: "c2",
          type: "function",
          function: {
            name: "fetch_page",
            arguments: JSON.stringify({ url: "https://example.com/doc" }),
          },
        },
      ],
      {
        signal: controller.signal,
        locale: "en",
        modelId: "ollama/qwen3.5:2b",
        conversationIds: ["chat-1"],
        existingBatches: [],
        onTraceUpdate: (trace) => traces.push(trace),
      },
    );

    // Both calls must start before either resolves (true parallel execution).
    await vi.waitFor(() => {
      expect(started).toContain("web_search");
      expect(started).toContain("fetch_page");
    });

    releaseSearch();
    releaseFetch();
    const result = await executionPromise;

    expect(result.messages).toHaveLength(2);
    expect(result.messages[0].role).toBe("tool");
    expect(result.messages[0].tool_call_id).toBe("c1");
    expect(result.messages[0].content).toContain("AI Updates");
    expect(result.messages[1].tool_call_id).toBe("c2");
    expect(result.messages[1].content).toContain("Detailed page body text.");
    expect(result.batches).toHaveLength(1);
    expect(result.trace).toBeDefined();
    expect(traces.length).toBeGreaterThanOrEqual(2);
  });
});
