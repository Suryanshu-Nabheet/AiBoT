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

const MDN_SEARCH_API = "https://developer.mozilla.org/api/v1/search";
const MDN_TIMEOUT_MS = 3_500;

interface MdnDoc {
  mdn_url?: string;
  title?: string;
  summary?: string;
}

/**
 * Purely keyless MDN Web Docs search provider.
 * Reliable on Vercel serverless IPs for web platform, JS, TS, CSS, HTML, and API docs.
 */
export async function searchMdn(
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
  const timeout = setTimeout(() => controller.abort(), MDN_TIMEOUT_MS);

  try {
    const url = `${MDN_SEARCH_API}?${new URLSearchParams({
      q: trimmed,
      locale: "en-US",
      size: String(Math.min(6, maxResults)),
    })}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal,
      cache: "no-store",
    });
    if (!response.ok) return { query: trimmed, results: [] };

    const data = (await response.json()) as { documents?: MdnDoc[] };
    const results: WebSearchSource[] = [];
    const seen = new Set<string>();

    for (const doc of data.documents ?? []) {
      if (results.length >= maxResults) break;
      const title = doc.title?.trim();
      const rel = doc.mdn_url?.trim();
      if (!title || !rel) continue;
      const href = rel.startsWith("http")
        ? rel
        : `https://developer.mozilla.org${rel}`;
      const snippet = doc.summary?.replace(/\s+/g, " ").trim();

      pushUniqueResult(
        results,
        seen,
        sourceFromHref(href, `${title} · MDN`, snippet || undefined),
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
