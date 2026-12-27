/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import React, { type ReactNode } from "react";
import {
  AlertTriangle,
  Info,
  Lightbulb,
  OctagonAlert,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

type CalloutKind = "note" | "tip" | "important" | "warning" | "caution";

const CALLOUT_STYLES: Record<
  CalloutKind,
  {
    label: string;
    Icon: React.ElementType;
    container: string;
    accent: string;
  }
> = {
  note: {
    label: "Note",
    Icon: Info,
    container:
      "border-blue-500/25 bg-blue-500/[0.06] dark:border-blue-400/25 dark:bg-blue-400/[0.08]",
    accent: "text-blue-600 dark:text-blue-400",
  },
  tip: {
    label: "Tip",
    Icon: Lightbulb,
    container:
      "border-emerald-500/25 bg-emerald-500/[0.06] dark:border-emerald-400/25 dark:bg-emerald-400/[0.08]",
    accent: "text-emerald-600 dark:text-emerald-400",
  },
  important: {
    label: "Important",
    Icon: Sparkles,
    container:
      "border-violet-500/25 bg-violet-500/[0.06] dark:border-violet-400/25 dark:bg-violet-400/[0.08]",
    accent: "text-violet-600 dark:text-violet-400",
  },
  warning: {
    label: "Warning",
    Icon: AlertTriangle,
    container:
      "border-amber-500/30 bg-amber-500/[0.08] dark:border-amber-400/30 dark:bg-amber-400/[0.09]",
    accent: "text-amber-700 dark:text-amber-400",
  },
  caution: {
    label: "Caution",
    Icon: OctagonAlert,
    container:
      "border-red-500/25 bg-red-500/[0.06] dark:border-red-400/30 dark:bg-red-400/[0.09]",
    accent: "text-red-600 dark:text-red-400",
  },
};

function extractFirstText(node: ReactNode): string {
  if (typeof node === "string") return node.trim() ? node : "";
  if (Array.isArray(node)) {
    for (const child of node) {
      const text = extractFirstText(child);
      if (text) return text;
    }
  }
  if (React.isValidElement<{ children?: ReactNode }>(node)) {
    return extractFirstText(node.props.children);
  }
  return "";
}

function stripCalloutMarker(node: ReactNode, marker: string): ReactNode {
  let stripped = false;
  let dropNextBreak = false;
  const walk = (current: ReactNode): ReactNode => {
    if (stripped && !dropNextBreak) return current;
    if (typeof current === "string") {
      if (dropNextBreak && !current.trim()) return "";
      if (!stripped) {
        const idx = current.indexOf(marker);
        if (idx !== -1) {
          stripped = true;
          const rest = current.slice(idx + marker.length).replace(/^\s+/, "");
          if (!rest) dropNextBreak = true;
          return rest;
        }
      }
      if (dropNextBreak && current.trim()) {
        dropNextBreak = false;
      }
      return current;
    }
    if (Array.isArray(current)) {
      return current.map(walk);
    }
    if (React.isValidElement<{ children?: ReactNode }>(current)) {
      if (dropNextBreak && current.type === "br") {
        dropNextBreak = false;
        return null;
      }
      return React.cloneElement(current, {
        ...current.props,
        children: walk(current.props.children),
      });
    }
    return current;
  };
  return walk(node);
}

/**
 * Automatically upgrades GitHub-style admonition blockquotes (`> [!TIP]`,
 * `> [!WARNING]`, `> [!NOTE]`, `> [!IMPORTANT]`, `> [!CAUTION]`) into sleek
 * callout cards while keeping ordinary blockquotes minimal.
 */
export function CalloutBlockquote({ children }: { children: ReactNode }) {
  const firstText = extractFirstText(children).trimStart();
  const match = firstText.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i);

  if (!match) {
    return (
      <blockquote className="my-3 rounded-r-lg border-l-2 border-border bg-muted/30 py-1.5 pl-3 pr-2 italic text-muted-foreground">
        {children}
      </blockquote>
    );
  }

  const kind = match[1].toLowerCase() as CalloutKind;
  const config = CALLOUT_STYLES[kind];
  const Icon = config.Icon;
  const cleaned = stripCalloutMarker(children, match[0]);

  return (
    <aside
      data-callout={kind}
      className={cn(
        "my-3.5 rounded-xl border px-3.5 py-3 text-sm not-italic",
        config.container,
      )}
    >
      <div
        className={cn(
          "mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide",
          config.accent,
        )}
      >
        <Icon className="size-3.5 shrink-0" />
        <span>{config.label}</span>
      </div>
      <div className="text-foreground/90 [&>p]:mb-1.5 [&>p:last-child]:mb-0">
        {cleaned}
      </div>
    </aside>
  );
}
