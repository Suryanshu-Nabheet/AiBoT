/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import {
  parseToolArguments,
  type AgentToolCall,
  type AgentToolMessage,
} from "@/lib/agent/tools";
import { buildMemoryHarness } from "@/lib/chat/memory-harness";
import { listConversations } from "@/lib/chat/conversation-store";
import { isSharedChatMemoryEnabled } from "@/lib/chat/shared-chat-memory";
import {
  isUserGuidanceEnabled,
  listUserGuidance,
} from "@/lib/chat/user-guidance";
import { formatWebSearchContextForModel } from "@/lib/web-search/context";
import {
  buildRunningWebSearchTrace,
  buildWebSearchTraceFromResults,
} from "@/lib/web-search/trace";
import type {
  WebSearchApiResult,
  WebSearchTrace,
} from "@/lib/web-search/types";
import type { Locale } from "@/lib/i18n";

export type ExecuteToolsContext = {
  signal: AbortSignal;
  locale: Locale;
  modelId: string;
  conversationIds: string[];
  existingBatches: WebSearchApiResult[];
  onTraceUpdate: (trace: WebSearchTrace) => void;
};

export type ExecuteToolsResult = {
  messages: AgentToolMessage[];
  batches: WebSearchApiResult[];
  trace?: WebSearchTrace;
};

function mergeBatchesIntoTrace(
  batches: WebSearchApiResult[],
): WebSearchTrace | undefined {
  if (batches.length === 0) return undefined;
  const errors = batches.filter((b) => b.status === "error");
  const status =
    errors.length === batches.length
      ? "error"
      : errors.length > 0 || batches.some((b) => b.status === "partial")
        ? "partial"
        : "complete";
  const errorMessage =
    status === "error"
      ? (errors[0]?.errorMessage ?? "Web search providers are unavailable.")
      : status === "partial"
        ? "Some search providers were unavailable."
        : undefined;
  return buildWebSearchTraceFromResults(batches, status, errorMessage);
}

function extractQueriesFromArgs(rawArgs: string): string[] {
  const args = parseToolArguments<{ queries?: unknown; query?: unknown }>(
    rawArgs,
  );
  if (Array.isArray(args.queries)) {
    return args.queries
      .map((q) => String(q ?? "").trim())
      .filter(Boolean)
      .slice(0, 3);
  }
  if (typeof args.query === "string" && args.query.trim()) {
    return [args.query.trim()];
  }
  return [];
}

async function fetchSingleSearchQuery(
  query: string,
  context: ExecuteToolsContext,
): Promise<WebSearchApiResult[]> {
  const response = await fetch("/api/web-search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query,
      queries: [query],
      maxResults: 6,
    }),
    signal: context.signal,
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    const errorMessage = payload.message ?? `HTTP ${response.status}`;
    return [
      {
        query,
        results: [],
        status: "error",
        errorMessage,
      },
    ];
  }

  const data = (await response.json()) as {
    batches?: WebSearchApiResult[];
  };
  return Array.isArray(data.batches) && data.batches.length > 0
    ? data.batches
    : [{ query, results: [], status: "complete" }];
}

async function runWebSearchTool(
  rawArgs: string,
  context: ExecuteToolsContext,
  onBatchComplete: (batches: WebSearchApiResult[]) => void,
): Promise<{ content: string; batches: WebSearchApiResult[] }> {
  const queryList = extractQueriesFromArgs(rawArgs);

  if (queryList.length === 0) {
    return {
      content: JSON.stringify({
        error: "No search queries provided. Pass a non-empty `queries` array.",
      }),
      batches: [],
    };
  }

  // Run each query independently in parallel so fast queries transition from
  // "In progress" to live results immediately instead of waiting on siblings.
  const nestedBatches = await Promise.all(
    queryList.map(async (query) => {
      try {
        const resultBatches = await fetchSingleSearchQuery(query, context);
        onBatchComplete(resultBatches);
        return resultBatches;
      } catch (error) {
        if (context.signal.aborted) throw error;
        const failed: WebSearchApiResult[] = [
          {
            query,
            results: [],
            status: "error",
            errorMessage:
              error instanceof Error ? error.message : "Search failed.",
          },
        ];
        onBatchComplete(failed);
        return failed;
      }
    }),
  );

  const batches = nestedBatches.flat();
  const usable = batches.filter((b) => b.status !== "error");
  const formatted = formatWebSearchContextForModel(usable, context.locale);
  const today = new Date().toISOString().slice(0, 10);

  return {
    batches,
    content: formatted.trim()
      ? `Today is ${today}.\n\n${formatted}`
      : `Today is ${today}. No relevant web results were found for: ${queryList.join(", ")}.`,
  };
}

async function runFetchPageTool(
  rawArgs: string,
  context: ExecuteToolsContext,
): Promise<string> {
  const args = parseToolArguments<{ url?: unknown }>(rawArgs);
  const url = typeof args.url === "string" ? args.url.trim() : "";
  if (!url) {
    return JSON.stringify({ error: "Missing `url` parameter." });
  }

  const response = await fetch("/api/tools/fetch-page", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    signal: context.signal,
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    return JSON.stringify({
      url,
      error:
        payload.message ?? `Failed to fetch page (HTTP ${response.status}).`,
    });
  }

  const data = (await response.json()) as { url?: string; text?: string };
  if (!data.text?.trim()) {
    return JSON.stringify({
      url,
      error: "Page returned no readable text or was blocked.",
    });
  }

  return `URL: ${data.url ?? url}\n\n${data.text}`;
}

function runSearchMemoryTool(
  rawArgs: string,
  context: ExecuteToolsContext,
): string {
  const args = parseToolArguments<{ query?: unknown }>(rawArgs);
  const query = typeof args.query === "string" ? args.query.trim() : "";
  if (!query) {
    return "No query provided for memory lookup.";
  }

  const harness = buildMemoryHarness({
    query,
    modelId: context.modelId,
    profileEnabled: isUserGuidanceEnabled(),
    profileEntries: listUserGuidance(),
    guidanceUpdate: null,
    crossChatEnabled: isSharedChatMemoryEnabled(),
    conversations: listConversations(),
    excludedConversationIds: context.conversationIds,
  });

  return harness.systemBlock?.trim()
    ? harness.systemBlock
    : "No matching saved memories, rules, or past chat snippets were found.";
}

/**
 * Execute all independent tool calls emitted in a model turn concurrently
 * (`Promise.all`) and stream merged search/source traces to the UI.
 */
export async function executeAgentToolCalls(
  toolCalls: AgentToolCall[],
  context: ExecuteToolsContext,
): Promise<ExecuteToolsResult> {
  const collectedBatches: WebSearchApiResult[] = [...context.existingBatches];
  const pendingQueries = Array.from(
    new Set(
      toolCalls
        .filter((call) => call.function.name === "web_search")
        .flatMap((call) => extractQueriesFromArgs(call.function.arguments)),
    ),
  );

  // Show every parallel search query on its own row immediately on frame 1.
  if (pendingQueries.length > 0) {
    context.onTraceUpdate(
      buildRunningWebSearchTrace(pendingQueries, collectedBatches),
    );
  }

  const handleBatchComplete = (newBatches: WebSearchApiResult[]) => {
    if (newBatches.length === 0) return;
    collectedBatches.push(...newBatches);
    const completedSet = new Set(
      collectedBatches.map((b) => b.query.trim().toLowerCase()),
    );
    const remaining = pendingQueries.filter(
      (q) => !completedSet.has(q.toLowerCase()),
    );
    if (remaining.length > 0) {
      context.onTraceUpdate(
        buildRunningWebSearchTrace(remaining, collectedBatches),
      );
      return;
    }
    const trace = mergeBatchesIntoTrace(collectedBatches);
    if (trace) context.onTraceUpdate(trace);
  };

  const messages = await Promise.all(
    toolCalls.map(async (call): Promise<AgentToolMessage> => {
      const name = call.function.name;
      try {
        if (name === "web_search") {
          const result = await runWebSearchTool(
            call.function.arguments,
            context,
            handleBatchComplete,
          );
          return {
            role: "tool",
            tool_call_id: call.id,
            name,
            content: result.content,
          };
        }

        if (name === "fetch_page") {
          const content = await runFetchPageTool(
            call.function.arguments,
            context,
          );
          return {
            role: "tool",
            tool_call_id: call.id,
            name,
            content,
          };
        }

        if (name === "search_memory") {
          const content = runSearchMemoryTool(call.function.arguments, context);
          return {
            role: "tool",
            tool_call_id: call.id,
            name,
            content,
          };
        }

        return {
          role: "tool",
          tool_call_id: call.id,
          name,
          content: JSON.stringify({ error: `Unknown tool: ${name}` }),
        };
      } catch (error) {
        if (context.signal.aborted) {
          throw error;
        }
        return {
          role: "tool",
          tool_call_id: call.id,
          name,
          content: JSON.stringify({
            error:
              error instanceof Error ? error.message : "Tool execution failed.",
          }),
        };
      }
    }),
  );

  const trace = mergeBatchesIntoTrace(collectedBatches);
  return { messages, batches: collectedBatches, trace };
}
