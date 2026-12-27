import "server-only";

import type {
  WebSearchApiResult,
  WebSearchSource,
} from "@/lib/web-search/types";
import {
  BROWSER_HEADERS,
  FETCH_TIMEOUT_MS,
  pushUniqueResult,
  sourceFromHref,
  stripHtml,
} from "@/lib/server/web-search/common";

const BRAVE_SEARCH = "https://search.brave.com/search";
const BRAVE_API_URL = "https://api.search.brave.com/res/v1/web/search";

interface BraveApiResponse {
  web?: {
    results?: Array<{
      title?: string;
      url?: string;
      description?: string;
      age?: string;
    }>;
  };
}

/** Parse Brave web SERP HTML (keyless; works from datacenter IPs). */
export function parseBraveSearchHtml(
  html: string,
  maxResults: number,
): WebSearchSource[] {
  const results: WebSearchSource[] = [];
  const seen = new Set<string>();

  const resultRe =
    /<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>[\s\S]*?<div class="title search-snippet-title[^"]*" title="([^"]+)"[^>]*>/gi;

  let match: RegExpExecArray | null;
  while (
    (match = resultRe.exec(html)) !== null &&
    results.length < maxResults
  ) {
    const href = match[1];
    const title = match[2].trim();
    if (!title || !href.startsWith("http")) continue;
    if (href.includes("search.brave.com") || href.includes("brave.com/api"))
      continue;

    const tail = html.slice(match.index, match.index + 2200);
    const snippetMatch = tail.match(
      /class="generic-snippet[\s\S]*?class="content[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
    );
    const snippet = snippetMatch ? stripHtml(snippetMatch[1]) : undefined;

    pushUniqueResult(
      results,
      seen,
      sourceFromHref(href, title, snippet || undefined),
      maxResults,
    );
  }

  return results;
}

/**
 * Brave web search provider.
 * Uses the official Brave Search API when `BRAVE_SEARCH_API_KEY` is set,
 * otherwise falls back to keyless Brave HTML parsing.
 */
export async function searchBrave(
  query: string,
  maxResults = 8,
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
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const apiKey = process.env.BRAVE_SEARCH_API_KEY?.trim();
    if (apiKey) {
      const apiUrl = `${BRAVE_API_URL}?${new URLSearchParams({
        q: trimmed,
        count: String(Math.min(20, maxResults)),
      })}`;
      const apiRes = await fetch(apiUrl, {
        headers: {
          Accept: "application/json",
          "X-Subscription-Token": apiKey,
        },
        signal,
        cache: "no-store",
      });
      if (apiRes.ok) {
        const data = (await apiRes.json()) as BraveApiResponse;
        const results: WebSearchSource[] = [];
        const seen = new Set<string>();
        for (const item of data.web?.results ?? []) {
          if (!item.url || !item.title) continue;
          const snippet = [item.age, item.description]
            .filter(Boolean)
            .join(" — ");
          pushUniqueResult(
            results,
            seen,
            sourceFromHref(item.url, item.title, snippet || undefined),
            maxResults,
          );
        }
        return { query: trimmed, results };
      }
    }

    const url = `${BRAVE_SEARCH}?${new URLSearchParams({
      q: trimmed,
      country: "US",
      search_lang: "en",
      source: "web",
    })}`;
    const response = await fetch(url, {
      headers: {
        ...BROWSER_HEADERS,
        Referer: "https://search.brave.com/",
      },
      signal,
      cache: "no-store",
    });

    if (!response.ok) {
      return { query: trimmed, results: [] };
    }

    const html = await response.text();
    const results = parseBraveSearchHtml(html, maxResults);
    return { query: trimmed, results };
  } catch {
    return { query: trimmed, results: [] };
  } finally {
    clearTimeout(timeout);
  }
}
