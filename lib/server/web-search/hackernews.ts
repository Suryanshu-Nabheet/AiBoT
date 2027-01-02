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
} from "@/lib/server/web-search/common";
import type {
  WebSearchApiResult,
  WebSearchSource,
} from "@/lib/web-search/types";

const HN_ALGOLIA_URL = "https://hn.algolia.com/api/v1/search";
const HN_TIMEOUT_MS = 3_500;

interface HNHit {
  objectID?: string;
  title?: string | null;
  url?: string | null;
  story_text?: string | null;
  created_at?: string;
  points?: number | null;
  num_comments?: number | null;
}

/**
 * Keyless Hacker News Algolia search provider.
 * Reliable on Vercel serverless IPs for tech, software, AI, and release queries.
 */
export async function searchHackerNews(
  query: string,
  maxResults = 5,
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
  const timeout = setTimeout(() => controller.abort(), HN_TIMEOUT_MS);

  try {
    const url = `${HN_ALGOLIA_URL}?${new URLSearchParams({
      query: trimmed,
      hitsPerPage: String(Math.min(8, maxResults * 2)),
      tags: "story",
    })}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal,
      cache: "no-store",
    });
    if (!response.ok) return { query: trimmed, results: [] };

    const data = (await response.json()) as { hits?: HNHit[] };
    const results: WebSearchSource[] = [];
    const seen = new Set<string>();

    for (const hit of data.hits ?? []) {
      if (results.length >= maxResults) break;
      const title = hit.title?.trim();
      const href =
        hit.url?.trim() ||
        (hit.objectID
          ? `https://news.ycombinator.com/item?id=${hit.objectID}`
          : "");
      if (!title || !href.startsWith("http")) continue;

      const date = hit.created_at?.slice(0, 10);
      const stats = [
        date,
        typeof hit.points === "number" ? `${hit.points} pts` : "",
        typeof hit.num_comments === "number"
          ? `${hit.num_comments} comments`
          : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const excerpt = hit.story_text
        ? hit.story_text
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 260)
        : "";
      const snippet = [stats, excerpt].filter(Boolean).join(" — ");

      pushUniqueResult(
        results,
        seen,
        sourceFromHref(href, title, snippet || undefined),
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
