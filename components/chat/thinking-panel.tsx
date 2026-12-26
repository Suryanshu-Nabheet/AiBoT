/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import type { Components, Options } from "react-markdown";
import { ThinkingBar } from "@/components/core/thinking-bar";
import { AssistantMarkdown } from "@/components/chat/assistant-markdown";
import { cn } from "@/lib/utils";
import { chatMessageBodyClass } from "@/lib/chat/message-prose";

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
    <section
      aria-label={label}
      className={cn(
        "my-2 w-full max-w-full rounded-xl border border-border/60 bg-muted/25 px-3 py-1",
        className,
      )}
    >
      <ThinkingBar
        text={label}
        isExpanded={isExpanded}
        onClick={onToggle}
        shimmerLabel={isThinkingPhase}
        className="py-1.5 hover:bg-transparent"
      />
      {showBody && (
        <div
          className={cn(
            chatMessageBodyClass,
            "border-t border-border/40 py-2.5 text-muted-foreground",
          )}
        >
          <AssistantMarkdown
            content={thinkingContent}
            variant="thinking"
            remarkPlugins={remarkPlugins}
            rehypePlugins={rehypePlugins}
            components={markdownComponents}
            preprocess={preprocessMarkdown}
          />
        </div>
      )}
    </section>
  );
}
