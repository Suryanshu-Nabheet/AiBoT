/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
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

const GITHUB_API = "https://api.github.com";
const GITHUB_TIMEOUT_MS = 4_500;

const GITHUB_HEADERS: Record<string, string> = {
  Accept: "application/vnd.github+json",
  "User-Agent": "AiBoT/1.0",
  ...(process.env.GITHUB_TOKEN?.trim()
    ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN.trim()}` }
    : {}),
};

interface GitHubUserSummary {
  login?: string;
  html_url?: string;
  name?: string | null;
  bio?: string | null;
  company?: string | null;
  blog?: string | null;
  location?: string | null;
  public_repos?: number;
  followers?: number;
}

interface GitHubRepoSummary {
  name?: string;
  full_name?: string;
  html_url?: string;
  description?: string | null;
  stargazers_count?: number;
  language?: string | null;
  homepage?: string | null;
  topics?: string[];
  updated_at?: string;
}

function formatUserBio(user: GitHubUserSummary): string {
  const parts: string[] = [];
  if (user.name) parts.push(user.name);
  if (user.bio) parts.push(user.bio.replace(/\s+/g, " ").trim());
  const meta: string[] = [];
  if (user.company) meta.push(`Company: ${user.company}`);
  if (user.location) meta.push(`Location: ${user.location}`);
  if (user.blog) meta.push(`Website: ${user.blog}`);
  if (typeof user.public_repos === "number")
    meta.push(`Public repos: ${user.public_repos}`);
  if (typeof user.followers === "number")
    meta.push(`Followers: ${user.followers}`);
  if (meta.length > 0) parts.push(meta.join(" · "));
  return parts.join(" — ");
}

async function fetchJsonWithTimeout<T>(
  url: string,
  signal?: AbortSignal,
): Promise<T | null> {
  const controller = new AbortController();
  const combined = signal
    ? AbortSignal.any([controller.signal, signal])
    : controller.signal;
  const timer = setTimeout(() => controller.abort(), GITHUB_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: GITHUB_HEADERS,
      signal: combined,
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch clean structured text for a public GitHub profile or repository URL.
 * Works reliably on Vercel serverless where GitHub HTML pages are noisy or throttled.
 */
export async function fetchGitHubPageText(
  href: string,
  signal?: AbortSignal,
): Promise<string | undefined> {
  let parsed: URL;
  try {
    parsed = new URL(href);
  } catch {
    return undefined;
  }
  if (!/^(?:www\.)?github\.com$/i.test(parsed.hostname)) return undefined;

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length === 0) return undefined;

  const RESERVED = new Set([
    "search",
    "explore",
    "topics",
    "trending",
    "features",
    "pricing",
    "about",
    "login",
    "signup",
    "settings",
    "orgs",
    "marketplace",
  ]);
  const owner = segments[0]!;
  if (RESERVED.has(owner.toLowerCase())) return undefined;

  if (segments.length === 1) {
    const [user, repos] = await Promise.all([
      fetchJsonWithTimeout<GitHubUserSummary>(
        `${GITHUB_API}/users/${encodeURIComponent(owner)}`,
        signal,
      ),
      fetchJsonWithTimeout<GitHubRepoSummary[]>(
        `${GITHUB_API}/users/${encodeURIComponent(owner)}/repos?sort=updated&per_page=8`,
        signal,
      ),
    ]);
    if (!user?.login) return undefined;
    const lines = [
      `GitHub Profile: ${user.name ? `${user.name} (@${user.login})` : `@${user.login}`}`,
      formatUserBio(user),
    ].filter(Boolean);
    if (Array.isArray(repos) && repos.length > 0) {
      lines.push("Recent repositories:");
      for (const repo of repos.slice(0, 6)) {
        if (!repo.name) continue;
        const details = [
          repo.description?.trim(),
          repo.language ? `[${repo.language}]` : "",
          typeof repo.stargazers_count === "number" && repo.stargazers_count > 0
            ? `${repo.stargazers_count} stars`
            : "",
          repo.homepage ? `Live: ${repo.homepage}` : "",
        ]
          .filter(Boolean)
          .join(" ");
        lines.push(`- ${repo.name}${details ? `: ${details}` : ""}`);
      }
    }
    return lines.join("\n").slice(0, 2_200);
  }

  const repoName = segments[1]!.replace(/\.git$/i, "");
  const repo = await fetchJsonWithTimeout<GitHubRepoSummary>(
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`,
    signal,
  );
  if (!repo?.full_name) return undefined;
  const parts = [
    `GitHub Repository: ${repo.full_name}`,
    repo.description?.trim(),
    repo.language ? `Language: ${repo.language}` : "",
    typeof repo.stargazers_count === "number"
      ? `Stars: ${repo.stargazers_count}`
      : "",
    repo.homepage ? `Homepage: ${repo.homepage}` : "",
    repo.topics?.length ? `Topics: ${repo.topics.join(", ")}` : "",
    repo.updated_at ? `Updated: ${repo.updated_at.slice(0, 10)}` : "",
  ].filter(Boolean);
  return parts.join("\n").slice(0, 2_200);
}

/**
 * Keyless GitHub search provider (users + repositories).
 * Reliable on Vercel serverless IPs with zero CAPTCHA or bot tarpits.
 */
export async function searchGitHub(
  query: string,
  maxResults = 5,
  externalSignal?: AbortSignal,
): Promise<WebSearchApiResult> {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length > 100) {
    return { query: trimmed, results: [] };
  }

  const controller = new AbortController();
  const signal = externalSignal
    ? AbortSignal.any([controller.signal, externalSignal])
    : controller.signal;
  const timeout = setTimeout(() => controller.abort(), GITHUB_TIMEOUT_MS);

  try {
    const [usersRes, reposRes] = await Promise.all([
      fetchJsonWithTimeout<{ items?: GitHubUserSummary[] }>(
        `${GITHUB_API}/search/users?q=${encodeURIComponent(trimmed)}&per_page=3`,
        signal,
      ),
      fetchJsonWithTimeout<{ items?: GitHubRepoSummary[] }>(
        `${GITHUB_API}/search/repositories?q=${encodeURIComponent(trimmed)}&per_page=4`,
        signal,
      ),
    ]);

    const results: WebSearchSource[] = [];
    const seen = new Set<string>();

    const topUsers = (usersRes?.items ?? []).slice(0, 2);
    const enrichedUsers = await Promise.all(
      topUsers.map((u) =>
        u.login
          ? fetchJsonWithTimeout<GitHubUserSummary>(
              `${GITHUB_API}/users/${encodeURIComponent(u.login)}`,
              signal,
            )
          : Promise.resolve(null),
      ),
    );

    for (const user of enrichedUsers) {
      if (!user?.login || !user.html_url) continue;
      const title = user.name
        ? `${user.name} (${user.login}) · GitHub`
        : `${user.login} · GitHub`;
      const snippet = formatUserBio(user) || `GitHub profile for ${user.login}`;
      pushUniqueResult(
        results,
        seen,
        sourceFromHref(user.html_url, title, snippet),
        maxResults,
      );
    }

    for (const repo of reposRes?.items ?? []) {
      if (results.length >= maxResults) break;
      if (!repo.full_name || !repo.html_url) continue;
      const details = [
        repo.description?.trim(),
        repo.language ? `[${repo.language}]` : "",
        typeof repo.stargazers_count === "number" && repo.stargazers_count > 0
          ? `${repo.stargazers_count} stars`
          : "",
        repo.homepage ? `Site: ${repo.homepage}` : "",
      ]
        .filter(Boolean)
        .join(" ");
      pushUniqueResult(
        results,
        seen,
        sourceFromHref(
          repo.html_url,
          `${repo.full_name} · GitHub`,
          details || `Public GitHub repository ${repo.full_name}`,
        ),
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
