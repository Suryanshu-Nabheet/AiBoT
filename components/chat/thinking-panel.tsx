/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import type { Components, Options } from "react-markdown";
import { ThinkingBar } from "@/components/core/thinking-bar";
import { AssistantMarkdown } from "@/components/chat/assistant-markdown";
import { cn } from "@/lib/utils";
import { chatMessageBodyClass } from "@/lib/chat/message-prose";

const PANEL_RAIL = "mb-0.5 border-l-2 border-border/55 py-1.5 pl-3 sm:pl-3.5";

/** Replace internal tool identifiers with natural language in the visible Thinking trace. */
export function humanizeThinkingToolNames(text: string): string {
  if (!text) return "";
  return text
    .replace(
      /(?:\bthe\s+)?(?:`web_search`|\bweb_search\b)(?:\s+tool\b)?/gi,
      "web search",
    )
    .replace(
      /(?:\bthe\s+)?(?:`fetch_page`|\bfetch_page\b)\s+tool\b/gi,
      "reading the page",
    )
    .replace(/(?:`fetch_page`|\bfetch_page\b)/gi, "page lookup")
    .replace(
      /(?:\bthe\s+)?(?:`search_memory`|\bsearch_memory\b)\s+tool\b/gi,
      "saved memory",
    )
    .replace(/(?:`search_memory`|\bsearch_memory\b)/gi, "memory search");
}

type ThinkingPanelProps = {
  thinkingContent: string;
  isExpanded: boolean;
  onToggle: () => void;
  isStreaming?: boolean;
  /** Shimmer the bar label until the main answer has started. */
  isThinkingPhase?: boolean;
  label: string;
  remarkPlugins: Options["remarkPlugins"];
  rehypePlugins: Options["rehypePlugins"];
  markdownComponents: Components;
  preprocessMarkdown?: (text: string) => string;
  className?: string;
};

export function ThinkingPanel({
  thinkingContent,
  isExpanded,
  onToggle,
  label,
  remarkPlugins,
  rehypePlugins,
  markdownComponents,
  preprocessMarkdown,
  className,
  isStreaming = false,
  isThinkingPhase = false,
}: ThinkingPanelProps) {
  const hasBody = thinkingContent.trim().length > 0;
  const showBody = isExpanded && hasBody;
  void isStreaming;

  return (
    <div aria-label={label} className={cn("w-full max-w-full", className)}>
      <ThinkingBar
        text={label}
        isExpanded={isExpanded}
        onClick={onToggle}
        shimmerLabel={isThinkingPhase}
      />
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-out motion-reduce:transition-none",
          showBody
            ? "visible grid-rows-[1fr] opacity-100"
            : "invisible grid-rows-[0fr] opacity-0",
        )}
        aria-hidden={!showBody}
      >
        <div className="min-h-0 overflow-hidden">
          <div className={cn(chatMessageBodyClass, PANEL_RAIL)}>
            <AssistantMarkdown
              content={humanizeThinkingToolNames(thinkingContent)}
              variant="thinking"
              remarkPlugins={remarkPlugins}
              rehypePlugins={rehypePlugins}
              components={markdownComponents}
              preprocess={preprocessMarkdown}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
