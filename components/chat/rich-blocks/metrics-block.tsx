/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useMemo } from "react";
import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

type MetricItem = {
  label: string;
  value: string | number;
  delta?: string;
  trend?: "up" | "down" | "flat";
  note?: string;
};

function parseMetrics(raw: string): MetricItem[] | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === "object" &&
          Array.isArray((parsed as { items?: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : null;
    if (!list || list.length === 0) return null;
    const valid = list.filter(
      (m): m is MetricItem =>
        Boolean(m) &&
        typeof m === "object" &&
        typeof (m as MetricItem).label === "string" &&
        (typeof (m as MetricItem).value === "string" ||
          typeof (m as MetricItem).value === "number"),
    );
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

export function MetricsBlock({
  source,
  isGenerating = false,
}: {
  source: string;
  isGenerating?: boolean;
}) {
  const items = useMemo(() => parseMetrics(source), [source]);

  if (!items) {
    if (isGenerating) {
      return (
        <div className="my-3.5 rounded-xl border border-border/70 bg-card p-4 text-xs text-muted-foreground animate-pulse">
          Preparing metrics…
        </div>
      );
    }
    return (
      <pre className="my-3.5 overflow-x-auto rounded-xl border border-border/70 bg-card p-3 font-mono text-xs text-muted-foreground">
        {source}
      </pre>
    );
  }

  return (
    <div
      data-testid="rich-metrics-block"
      className={cn(
        "my-4 grid gap-2.5",
        items.length === 1
          ? "grid-cols-1"
          : items.length === 2
            ? "grid-cols-1 sm:grid-cols-2"
            : "grid-cols-2 sm:grid-cols-3",
      )}
    >
      {items.map((item, idx) => {
        const TrendIcon =
          item.trend === "up"
            ? TrendingUp
            : item.trend === "down"
              ? TrendingDown
              : Minus;
        return (
          <div
            key={idx}
            className="rounded-xl border border-border/50 bg-transparent px-4 py-3"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground/85">
              {item.label}
            </p>
            <p className="mt-1 text-xl font-semibold tracking-tight text-foreground tabular-nums">
              {item.value}
            </p>
            {(item.delta || item.note) && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                {item.delta ? (
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 font-medium tabular-nums",
                      item.trend === "up" &&
                        "text-emerald-700 dark:text-emerald-400/90",
                      item.trend === "down" &&
                        "text-red-700 dark:text-red-400/90",
                      (!item.trend || item.trend === "flat") &&
                        "text-muted-foreground",
                    )}
                  >
                    <TrendIcon className="size-3" />
                    {item.delta}
                  </span>
                ) : null}
                {item.note ? (
                  <span className="text-muted-foreground">{item.note}</span>
                ) : null}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
