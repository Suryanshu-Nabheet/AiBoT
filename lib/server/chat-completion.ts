/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import "server-only";

import { buildChatSystemPrompt } from "@/lib/prompts";
import {
  buildAgentSystemPrompt,
  parseToolArguments,
  type AgentToolCall,
} from "@/lib/agent/tools";
import {
  buildChatMessagesForThinkingStage,
  type ThinkingStage,
} from "@/lib/chat/thinking-mode";
import {
  toAnthropicMultimodalContent,
  toOllamaMessage,
  type OpenAIContentPart,
} from "@/lib/chat/attachments";
import {
  anthropicToOpenAISSE,
  findProviderForModel,
  isPlatformModel,
  resolveProviderRoute,
} from "@/lib/chat/resolve-provider";
import { normalizeOllamaUrl } from "@/lib/chat/ollama-url";
import { getOllamaGenerationControls } from "@/lib/chat/ollama-generation-controls";
import { chatErrorResponseBody } from "@/lib/chat/chat-error";
import { inferChatKeySource } from "@/lib/chat/chat-key-context";
import type { Locale } from "@/lib/i18n";

export type ChatMessageInput = {
  role: "user" | "assistant" | "system" | "tool";
  content: string | OpenAIContentPart[] | unknown;
  tool_call_id?: string;
  name?: string;
  tool_calls?: AgentToolCall[];
};

export type ChatToolDefinitionInput = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

/** Convert markdown data-URL images into multimodal parts; pass arrays through. */
export function formatMessagesForProvider(messages: ChatMessageInput[]) {
  return messages.map((msg) => {
    if (Array.isArray(msg.content)) return msg;
    if (typeof msg.content !== "string") return msg;

    const imageRegex = /!\[.*?\]\((data:image\/.*?;base64,.*?)\)/g;
    if (!msg.content.match(imageRegex)) return msg;

    const contentParts: OpenAIContentPart[] = [];
    let lastIndex = 0;
    let match;
    imageRegex.lastIndex = 0;

    while ((match = imageRegex.exec(msg.content)) !== null) {
      if (match.index > lastIndex) {
        const text = msg.content.substring(lastIndex, match.index).trim();
        if (text) contentParts.push({ type: "text", text });
      }

      contentParts.push({
        type: "image_url",
        image_url: { url: match[1] },
      });

      lastIndex = imageRegex.lastIndex;
    }

    if (lastIndex < msg.content.length) {
      const text = msg.content.substring(lastIndex).trim();
      if (text) contentParts.push({ type: "text", text });
    }

    return { ...msg, content: contentParts };
  });
}

export function buildSystemPrompt(
  modelId: string,
  stage?: ThinkingStage,
  locale?: Locale,
  documentWork?: boolean,
) {
  return buildChatSystemPrompt({
    modelId,
    locale,
    thinkingStage: stage,
    documentWork,
  });
}

function messageTextContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part?.type === "text" ? part.text : ""))
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

function preserveMultimodalForThinking(
  content: unknown,
  rewrittenText: string,
): string | OpenAIContentPart[] {
  if (!Array.isArray(content)) return rewrittenText;
  const images = content.filter(
    (part) =>
      part &&
      typeof part === "object" &&
      (part as OpenAIContentPart).type === "image_url",
  ) as OpenAIContentPart[];
  if (images.length === 0) return rewrittenText;
  return [{ type: "text", text: rewrittenText }, ...images];
}

export function prepareMessagesForThinking(
  messages: ChatMessageInput[],
  stage?: ThinkingStage,
  priorReasoning?: string,
): ChatMessageInput[] {
  if (!stage) return messages;

  const history = messages.slice(0, -1).map((m) => ({
    role: m.role,
    content: messageTextContent(m.content),
  }));
  const last = messages[messages.length - 1];
  const userContent = messageTextContent(last?.content);
  const built = buildChatMessagesForThinkingStage({
    history,
    userContent,
    stage,
    priorReasoning,
  });

  // Keep vision parts on the final user turn so thinking models still see images.
  return built.map((m, index): ChatMessageInput => {
    const role = (
      m.role === "assistant" || m.role === "system" || m.role === "tool"
        ? m.role
        : "user"
    ) as ChatMessageInput["role"];
    if (index !== built.length - 1 || role !== "user") {
      return { role, content: m.content };
    }
    return {
      role,
      content: preserveMultimodalForThinking(last?.content, String(m.content)),
    };
  });
}

function toAnthropicMessagesWithTools(messages: ChatMessageInput[]) {
  const out: { role: "user" | "assistant"; content: unknown }[] = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    if (m.role === "tool" && m.tool_call_id) {
      const block = {
        type: "tool_result",
        tool_use_id: m.tool_call_id,
        content: messageTextContent(m.content),
      };
      const prev = out[out.length - 1];
      if (prev && prev.role === "user" && Array.isArray(prev.content)) {
        (prev.content as unknown[]).push(block);
      } else {
        out.push({ role: "user", content: [block] });
      }
      continue;
    }
    if (m.role === "assistant" && m.tool_calls?.length) {
      const blocks: unknown[] = [];
      const text = messageTextContent(m.content);
      if (text.trim()) blocks.push({ type: "text", text });
      for (const call of m.tool_calls) {
        blocks.push({
          type: "tool_use",
          id: call.id,
          name: call.function.name,
          input: parseToolArguments<Record<string, unknown>>(
            call.function.arguments,
          ),
        });
      }
      out.push({ role: "assistant", content: blocks });
      continue;
    }
    out.push({
      role: m.role === "assistant" ? "assistant" : "user",
      content: toAnthropicMultimodalContent(m.content),
    });
  }
  return out;
}

export type OpenUpstreamParams = {
  model: string;
  messages: ChatMessageInput[];
  tools?: ChatToolDefinitionInput[];
  thinkingStage?: ThinkingStage;
  priorReasoning?: string;
  documentWork?: boolean;
  systemInstruction?: string;
  locale?: Locale;
  customKeys?: Record<string, string | undefined>;
  openRouterKey?: string;
  siteUrl: string;
  siteName: string;
  /** Propagates client disconnects to the provider so generation can stop. */
  signal?: AbortSignal;
};

/** Opens a streaming upstream response (provider or Ollama). */
export async function openChatUpstreamStream(
  params: OpenUpstreamParams & { ollamaUrl?: string },
): Promise<{ response: Response; streamKind: "ollama" | "sse" }> {
  const {
    model: targetModel,
    messages,
    tools,
    thinkingStage,
    priorReasoning,
    documentWork,
    systemInstruction,
    locale,
    customKeys,
    openRouterKey,
    siteUrl,
    siteName,
    ollamaUrl,
    signal,
  } = params;
  const hasTools = Boolean(tools && tools.length > 0);
  const upstreamSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(285_000)])
    : AbortSignal.timeout(285_000);

  if (targetModel.startsWith("ollama/")) {
    const ollamaModelName = targetModel.replace("ollama/", "");
    const targetUrl = normalizeOllamaUrl(ollamaUrl);
    const stage = hasTools ? undefined : thinkingStage;
    const dynamicSystemPrompt = [
      hasTools
        ? buildAgentSystemPrompt({
            modelId: targetModel,
            locale,
            documentWork,
            includeTools: true,
          })
        : buildSystemPrompt(targetModel, stage, locale, documentWork),
      systemInstruction,
    ]
      .filter(Boolean)
      .join("\n\n");
    const optimized = formatMessagesForProvider(messages);
    const annotated = stage
      ? prepareMessagesForThinking(optimized, stage, priorReasoning)
      : optimized;

    const payload = {
      model: ollamaModelName,
      messages: [
        { role: "system", content: dynamicSystemPrompt },
        ...annotated.map((m) => {
          if (m.role === "tool") {
            return {
              role: "tool",
              content: messageTextContent(m.content),
              ...(m.name ? { tool_name: m.name } : {}),
            };
          }
          if (m.role === "assistant" && m.tool_calls?.length) {
            return {
              role: "assistant",
              content: messageTextContent(m.content),
              tool_calls: m.tool_calls.map((call) => ({
                function: {
                  name: call.function.name,
                  arguments: parseToolArguments<Record<string, unknown>>(
                    call.function.arguments,
                  ),
                },
              })),
            };
          }
          const ollama = toOllamaMessage(m.content);
          return {
            role: m.role,
            content: ollama.content,
            ...(ollama.images ? { images: ollama.images } : {}),
          };
        }),
      ],
      ...(hasTools ? { tools } : {}),
      stream: true,
      ...getOllamaGenerationControls(hasTools ? "native" : (stage ?? null)),
    };

    let response = await fetch(`${targetUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: upstreamSignal,
    });

    if (!response.ok && targetUrl.includes("localhost")) {
      const fallbackUrl = targetUrl.replace("localhost", "127.0.0.1");
      response = await fetch(`${fallbackUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: upstreamSignal,
      });
    }

    return { response, streamKind: "ollama" };
  }

  const selectedProvider = findProviderForModel(targetModel);
  const hasProviderKey =
    selectedProvider &&
    customKeys?.[selectedProvider as keyof typeof customKeys];
  if (
    !isPlatformModel(targetModel) &&
    !hasProviderKey &&
    !customKeys?.openrouter
  ) {
    return {
      response: new Response(
        JSON.stringify(
          chatErrorResponseBody(
            400,
            undefined,
            "byok_key_required",
            targetModel,
            customKeys,
          ),
        ),
        { status: 400 },
      ),
      streamKind: "sse",
    };
  }

  const route = resolveProviderRoute(targetModel, customKeys, {
    openRouterKey,
    siteUrl,
    siteName,
  });

  if (!route.authHeader) {
    const missingKeyCode =
      inferChatKeySource(targetModel, customKeys) === "platform"
        ? "platform_unavailable"
        : "byok_key_required";
    return {
      response: new Response(
        JSON.stringify(
          chatErrorResponseBody(
            401,
            undefined,
            missingKeyCode,
            targetModel,
            customKeys,
          ),
        ),
        { status: 401 },
      ),
      streamKind: "sse",
    };
  }

  const stage = hasTools ? undefined : thinkingStage;
  const optimizedMessages = formatMessagesForProvider(messages);
  const dynamicSystemPrompt = [
    hasTools
      ? buildAgentSystemPrompt({
          modelId: targetModel,
          locale,
          documentWork,
          includeTools: true,
        })
      : buildSystemPrompt(targetModel, stage, locale, documentWork),
    systemInstruction,
  ]
    .filter(Boolean)
    .join("\n\n");
  const annotated = stage
    ? prepareMessagesForThinking(optimizedMessages, stage, priorReasoning)
    : optimizedMessages;

  if (route.kind === "anthropic") {
    const anthropicMessages = toAnthropicMessagesWithTools(annotated);
    const anthropicTools = hasTools
      ? tools!.map((t) => ({
          name: t.function.name,
          description: t.function.description,
          input_schema: t.function.parameters,
        }))
      : undefined;

    const response = await fetch(route.url, {
      method: "POST",
      headers: {
        "x-api-key": route.authHeader,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: route.model,
        system: dynamicSystemPrompt,
        messages: anthropicMessages,
        ...(anthropicTools ? { tools: anthropicTools } : {}),
        max_tokens: 4096,
        stream: true,
      }),
      signal: upstreamSignal,
    });

    if (!response.ok || !response.body) {
      return { response, streamKind: "sse" };
    }

    return {
      response: new Response(anthropicToOpenAISSE(response.body), {
        status: response.status,
        headers: response.headers,
      }),
      streamKind: "sse",
    };
  }

  const payloadMessages = [
    { role: "system", content: dynamicSystemPrompt },
    ...annotated,
  ];

  const response = await fetch(route.url, {
    method: "POST",
    headers: {
      Authorization: route.authHeader,
      "Content-Type": "application/json",
      ...(route.extraHeaders || {}),
    },
    body: JSON.stringify({
      model: route.model,
      messages: payloadMessages,
      ...(hasTools ? { tools, tool_choice: "auto" } : {}),
      stream: true,
    }),
    signal: upstreamSignal,
  });

  return { response, streamKind: "sse" };
}
