/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import "server-only";

import {
  pushUniqueResult,
  sourceFromHref,
  stripHtml,
} from "@/lib/server/web-search/common";
import type {
  WebSearchApiResult,
  WebSearchSource,
} from "@/lib/web-search/types";

const STACKEXCHANGE_API = "https://api.stackexchange.com/2.3/search/advanced";
const SE_TIMEOUT_MS = 3_500;

interface StackExchangeItem {
  title?: string;
  link?: string;
  score?: number;
  answer_count?: number;
  is_answered?: boolean;
  tags?: string[];
  last_activity_date?: number;
}

/**
 * Purely keyless Stack Overflow search provider via StackExchange public API.
 * Reliable on Vercel serverless IPs with zero API keys.
 */
export async function searchStackExchange(
  query: string,
  maxResults = 4,
  externalSignal?: AbortSignal,
): Promise<WebSearchApiResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { query: "", results: [] };
  }

  const controller = new AbortController();
  const signal = externalSignal
    ? AbortSignal.any([controller.signal, externalSignal])
    : controller.signal;
  const timeout = setTimeout(() => controller.abort(), SE_TIMEOUT_MS);

  try {
    const url = `${STACKEXCHANGE_API}?${new URLSearchParams({
      order: "desc",
      sort: "relevance",
      q: trimmed,
      site: "stackoverflow",
      pagesize: String(Math.min(6, maxResults)),
    })}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal,
      cache: "no-store",
    });
    if (!response.ok) return { query: trimmed, results: [] };

    const data = (await response.json()) as { items?: StackExchangeItem[] };
    const results: WebSearchSource[] = [];
    const seen = new Set<string>();

    for (const item of data.items ?? []) {
      if (results.length >= maxResults) break;
      const href = item.link?.trim();
      const title = item.title ? stripHtml(item.title) : "";
      if (!href || !title || !href.startsWith("http")) continue;

      const date = item.last_activity_date
        ? new Date(item.last_activity_date * 1000).toISOString().slice(0, 10)
        : "";
      const meta = [
        date,
        item.is_answered ? "Answered" : "",
        typeof item.score === "number" ? `${item.score} votes` : "",
        typeof item.answer_count === "number"
          ? `${item.answer_count} answers`
          : "",
        item.tags?.length ? `Tags: ${item.tags.slice(0, 4).join(", ")}` : "",
      ]
        .filter(Boolean)
        .join(" · ");

      pushUniqueResult(
        results,
        seen,
        sourceFromHref(href, title, meta || undefined),
        maxResults,
      );
    }

    return { query: trimmed, results };
  } catch {
    return { query: trimmed, results: [] };
  } finally {
    clearTimeout(timeout);
  }
}
