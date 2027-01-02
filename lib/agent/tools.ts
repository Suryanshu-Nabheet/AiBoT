/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { localeReplyDirective, type Locale } from "@/lib/i18n";
import { DOCUMENT_WORK_INSTRUCTION } from "@/lib/chat/document-work";
import { resolveModelLabel } from "@/lib/prompts/identity";

export type AgentToolName = "web_search" | "fetch_page" | "search_memory";

export type AgentToolDefinition = {
  type: "function";
  function: {
    name: AgentToolName;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required: string[];
    };
  };
};

export type AgentToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    /** JSON-encoded arguments string (OpenAI standard). */
    arguments: string;
  };
};

export type AgentToolMessage = {
  role: "tool";
  tool_call_id: string;
  name: string;
  content: string;
};

export const MAX_AGENT_ROUNDS = 4;

/**
 * Standard OpenAI/Ollama tool definitions exposed to the model so it decides
 * on its own when and how to search the web, read a page, or look up memory —
 * calling multiple independent tools in parallel when useful.
 */
export const AGENT_TOOLS: AgentToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "web_search",
      description:
        "Search the live web and news for up-to-date information, recent events, releases, prices, live data, documentation, or any fact you are uncertain about or that may have changed after your training data. Pass 1 to 3 concise, distinct search queries to run in parallel.",
      parameters: {
        type: "object",
        properties: {
          queries: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: 3,
            description:
              "Concise keyword search queries. Include the current year when looking for recent news or updates.",
          },
        },
        required: ["queries"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "fetch_page",
      description:
        "Fetch and read the main text of a specific public http/https web page URL (for example a link returned by web_search or shared by the user) when you need deeper details than a snippet provides.",
      parameters: {
        type: "object",
        properties: {
          url: {
            type: "string",
            description: "The full public http or https URL to read.",
          },
        },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_memory",
      description:
        "Search the user's saved profile memories, response preferences/rules, and prior browser-local chats when past personal context might make your answer more helpful.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "Topic or keywords to look up in saved memories and past conversations.",
          },
        },
        required: ["query"],
      },
    },
  },
];

export function parseToolArguments<T extends Record<string, unknown>>(
  raw: unknown,
): T {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as T;
  }
  if (typeof raw !== "string" || !raw.trim()) {
    return {} as T;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as T)
      : ({} as T);
  } catch {
    return {} as T;
  }
}

export type ToolCallChunk = {
  index?: number;
  id?: string;
  type?: string;
  function?: {
    name?: string;
    arguments?: unknown;
  };
};

/**
 * Accumulate streaming OpenAI-style `delta.tool_calls` chunks or complete
 * Ollama `message.tool_calls` objects into an ordered map keyed by index.
 */
export function mergeToolCallChunks(
  target: Map<number, AgentToolCall>,
  chunks: ToolCallChunk[],
  fallbackStartIndex = target.size,
): void {
  chunks.forEach((chunk, offset) => {
    const idx =
      typeof chunk.index === "number" && Number.isFinite(chunk.index)
        ? chunk.index
        : fallbackStartIndex + offset;
    const existing = target.get(idx);
    const incomingArgs = chunk.function?.arguments;
    const incomingArgsString =
      typeof incomingArgs === "string"
        ? incomingArgs
        : incomingArgs && typeof incomingArgs === "object"
          ? JSON.stringify(incomingArgs)
          : "";

    if (!existing) {
      target.set(idx, {
        id: chunk.id || `call_${idx}_${Date.now()}`,
        type: "function",
        function: {
          name: chunk.function?.name ?? "",
          arguments: incomingArgsString,
        },
      });
      return;
    }

    target.set(idx, {
      id: chunk.id || existing.id,
      type: "function",
      function: {
        name: existing.function.name || chunk.function?.name || "",
        arguments:
          typeof incomingArgs === "object" && incomingArgs !== null
            ? incomingArgsString
            : existing.function.arguments + incomingArgsString,
      },
    });
  });
}

export function finalizeToolCalls(
  map: Map<number, AgentToolCall>,
): AgentToolCall[] {
  return [...map.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, call]) => call)
    .filter((call) => call.function.name.trim().length > 0);
}

/**
 * Clean, minimal system prompt for the model-driven agent harness.
 * Contains no keyword routing rules — the model itself decides whether to
 * answer directly or invoke tools in parallel.
 */
export function buildAgentSystemPrompt(options: {
  modelId: string;
  locale?: Locale;
  documentWork?: boolean;
  includeIdentity?: boolean;
  includeTools?: boolean;
}): string {
  const today = new Date().toISOString().slice(0, 10);
  const parts: string[] = [
    `You are AiBoT, a helpful AI assistant built by Suryanshu Nabheet. Today is ${today}.`,
  ];

  if (options.includeIdentity) {
    parts.push(
      `This turn runs on ${resolveModelLabel({ id: options.modelId })}.`,
    );
  }

  if (options.includeTools !== false) {
    parts.push(
      "You have access to tools: `web_search`, `fetch_page`, and `search_memory`. " +
        "Decide for yourself what the request needs — answer directly when you already know it reliably, " +
        "or call one or more independent tools in parallel when current information, verification, page details, or prior user context would improve your answer. " +
        "If tool results are stale, sparse, or incomplete, refine your queries and call again. " +
        "Base factual claims on tool outputs, note dates when relevant, and cite source URLs. " +
        "When mentioning these steps in visible reasoning, use plain language (such as web search, reading a page, or checking memory) instead of internal tool names.",
    );
  }

  parts.push(
    "Write in a clear, direct, professional tone without emojis. " +
      "For richer, clearer answers when helpful (never forced), you can use fenced `mermaid` diagrams (instead of ASCII arrows; keep labels simple with no emojis and quote labels containing colons or parentheses), " +
      'interactive `chart` JSON (`{"type":"bar|line|area|pie","title":"...","data":[...]}`), `metrics` JSON cards, ' +
      '`steps` JSON checklists, `quiz` JSON checks (`{"title":"...","questions":[{"question":"...","options":[...],"answer":0,"explanation":"..."}]}`), ' +
      "`diff` blocks, `svg`/`html` previews, Markdown tables, and GitHub callouts (`> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`).",
  );

  if (options.documentWork) {
    parts.push(DOCUMENT_WORK_INSTRUCTION);
  }

  if (options.locale && options.locale !== "en") {
    parts.push(localeReplyDirective(options.locale));
  }

  return parts.join("\n\n");
}
