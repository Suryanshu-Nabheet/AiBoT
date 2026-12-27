import "server-only";

import type { LookupAddress } from "node:dns";
import { lookup } from "node:dns/promises";
import { request as httpRequest, type RequestOptions } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { stripHtml } from "@/lib/server/web-search/common";
import { fetchGitHubPageText } from "@/lib/server/web-search/github";

const PAGE_TIMEOUT_MS = 8_000;
const JINA_TIMEOUT_MS = 4_500;
const DNS_TIMEOUT_MS = 1_500;
const MAX_HTML_BYTES = 350_000;
const MAX_EXCERPT_CHARS = 2_400;
const MIN_READABLE_BODY_CHARS = 120;

const FETCH_HEADERS = {
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
  "Accept-Language": "en-US,en;q=0.9",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

export function isSafePublicHttpUrl(href: string): boolean {
  try {
    const url = new URL(href);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    if (url.port && url.port !== "80" && url.port !== "443") return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal")
    ) {
      return false;
    }
    return isIP(host) ? isPublicAddress(host) : true;
  } catch {
    return false;
  }
}

function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  }

  // Only allow globally routable unicast IPv6 (2000::/3). This deliberately
  // excludes mapped IPv4, unique-local, link-local, multicast and special-use.
  const normalized = address.toLowerCase();
  return (
    /^[23][0-9a-f]{3}:/i.test(normalized) && !normalized.startsWith("2001:db8:")
  );
}

async function resolvePublicAddresses(
  hostname: string,
  signal: AbortSignal,
): Promise<LookupAddress[] | null> {
  const literalFamily = isIP(hostname);
  if (literalFamily) {
    return isPublicAddress(hostname)
      ? [{ address: hostname, family: literalFamily }]
      : null;
  }
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  try {
    const addresses = await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => {
        const rejectLookup = () => reject(new Error("DNS lookup timed out"));
        onAbort = rejectLookup;
        timeout = setTimeout(rejectLookup, DNS_TIMEOUT_MS);
        signal.addEventListener("abort", rejectLookup, { once: true });
      }),
    ]);
    return addresses.length > 0 &&
      addresses.every(({ address }) => isPublicAddress(address))
      ? addresses
      : null;
  } catch {
    return null;
  } finally {
    if (timeout) clearTimeout(timeout);
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
}

function pinnedLookup(
  addresses: LookupAddress[],
): NonNullable<RequestOptions["lookup"]> {
  return (hostname, options, callback) => {
    const requestedFamily =
      typeof options === "object" && options !== null
        ? options.family
        : typeof options === "number"
          ? options
          : 0;
    const candidates = requestedFamily
      ? addresses.filter((entry) => entry.family === requestedFamily)
      : addresses;

    if (typeof options === "object" && options !== null && options.all) {
      callback(null, candidates);
      return;
    }

    const address = candidates[0] ?? addresses[0];
    if (!address) {
      callback(new Error(`No validated address for ${hostname}`), "", 0);
      return;
    }
    callback(null, address.address, address.family);
  };
}

type PageResponse = {
  status: number;
  headers: import("node:http").IncomingHttpHeaders;
  body: string;
};

function requestPublicPage(
  url: URL,
  addresses: LookupAddress[],
  signal: AbortSignal,
): Promise<PageResponse> {
  return new Promise((resolve, reject) => {
    const requester = url.protocol === "https:" ? httpsRequest : httpRequest;
    const request = requester(
      url,
      {
        method: "GET",
        headers: FETCH_HEADERS,
        lookup: pinnedLookup(addresses),
        signal,
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const contentType = String(
          response.headers["content-type"] ?? "",
        ).toLowerCase();
        if (
          (contentType &&
            !contentType.includes("text/html") &&
            !contentType.includes("text/plain") &&
            !contentType.includes("application/xhtml+xml") &&
            !contentType.includes("application/json")) ||
          (status >= 300 && status < 400)
        ) {
          response.destroy();
          resolve({ status, headers: response.headers, body: "" });
          return;
        }

        const chunks: Buffer[] = [];
        let bytes = 0;
        response.on("data", (chunk: Buffer | string) => {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          const remaining = MAX_HTML_BYTES - bytes;
          const bounded = buffer.subarray(0, remaining);
          chunks.push(bounded);
          bytes += bounded.byteLength;
          if (
            bounded.byteLength < buffer.byteLength ||
            bytes >= MAX_HTML_BYTES
          ) {
            response.destroy();
          }
        });
        response.on("end", () =>
          resolve({
            status,
            headers: response.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
        response.on("error", (error) => {
          // A size-limited response is intentionally destroyed after a prefix.
          if (bytes >= MAX_HTML_BYTES) {
            resolve({
              status,
              headers: response.headers,
              body: Buffer.concat(chunks).toString("utf8"),
            });
          } else {
            reject(error);
          }
        });
      },
    );
    request.setTimeout(PAGE_TIMEOUT_MS, () =>
      request.destroy(new Error("Source page request timed out")),
    );
    request.on("error", reject);
    request.end();
  });
}

function getMetaContent(html: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const forward = new RegExp(
    `<meta[^>]+(?:name|property)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    "i",
  );
  const reverse = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${escaped}["']`,
    "i",
  );
  const raw = html.match(forward)?.[1] ?? html.match(reverse)?.[1];
  return raw ? decodeEntities(raw.trim()) : undefined;
}

function extractPageMetadata(html: string): string | undefined {
  const title =
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ??
    getMetaContent(html, "og:title") ??
    getMetaContent(html, "twitter:title");
  const description =
    getMetaContent(html, "description") ??
    getMetaContent(html, "og:description") ??
    getMetaContent(html, "twitter:description");

  const jsonLdParts: string[] = [];
  for (const match of html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    const raw = match[1]?.trim();
    if (!raw || raw.length > 20_000) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Record<string, unknown>;
        for (const field of [
          "name",
          "headline",
          "jobTitle",
          "description",
          "alternateName",
        ]) {
          const val = rec[field];
          if (typeof val === "string" && val.trim()) {
            jsonLdParts.push(val.trim());
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
    if (jsonLdParts.length >= 6) break;
  }

  const parts = Array.from(
    new Set(
      [
        title ? decodeEntities(stripHtml(title)) : "",
        description ?? "",
        ...jsonLdParts,
      ].filter(Boolean),
    ),
  );
  return parts.length > 0 ? parts.join(" — ") : undefined;
}

function isBlockedOrShellText(text: string): boolean {
  if (text.length < MIN_READABLE_BODY_CHARS) return true;
  return /just a moment\.\.\.|enable javascript and cookies|checking your browser|access denied|attention required!\s*\|\s*cloudflare|sign in to linkedin|join now to see/i.test(
    text.slice(0, 600),
  );
}

async function fetchViaJinaReader(
  href: string,
  externalSignal?: AbortSignal,
): Promise<string | undefined> {
  if (!isSafePublicHttpUrl(href)) return undefined;
  if (externalSignal?.aborted) return undefined;

  const controller = new AbortController();
  const signal = externalSignal
    ? AbortSignal.any([controller.signal, externalSignal])
    : controller.signal;
  const timer = setTimeout(() => controller.abort(), JINA_TIMEOUT_MS);

  try {
    const res = await fetch(`https://r.jina.ai/${href}`, {
      headers: {
        Accept: "text/plain",
        "X-Return-Format": "text",
      },
      signal,
      cache: "no-store",
    });
    if (!res.ok) return undefined;
    const text = (await res.text()).replace(/\s+/g, " ").trim();
    if (!text || isBlockedOrShellText(text)) return undefined;
    return trimExcerpt(text);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function htmlToReadableText(html: string): string {
  const withoutNoise = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const articleMatch = withoutNoise.match(/<article[\s\S]*?<\/article>/i);
  const mainMatch = withoutNoise.match(/<main[\s\S]*?<\/main>/i);
  const chunk = articleMatch?.[0] ?? mainMatch?.[0] ?? withoutNoise;

  return stripHtml(chunk);
}

function trimExcerpt(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= MAX_EXCERPT_CHARS) return normalized;
  return `${normalized.slice(0, MAX_EXCERPT_CHARS).trim()}…`;
}

export async function fetchPageExcerpt(
  href: string,
  externalSignal?: AbortSignal,
): Promise<string | undefined> {
  if (!isSafePublicHttpUrl(href)) return undefined;
  if (externalSignal?.aborted) return undefined;

  // Use GitHub's structured REST API for public profiles and repositories.
  const githubText = await fetchGitHubPageText(href, externalSignal);
  if (githubText) return trimExcerpt(githubText);

  const controller = new AbortController();
  const signal = externalSignal
    ? AbortSignal.any([controller.signal, externalSignal])
    : controller.signal;
  const timeout = setTimeout(() => controller.abort(), PAGE_TIMEOUT_MS);

  let finalPublicUrl = href;
  try {
    let currentUrl = new URL(href);
    let response: PageResponse | undefined;

    for (let redirectCount = 0; redirectCount <= 3; redirectCount += 1) {
      if (!isSafePublicHttpUrl(currentUrl.toString())) return undefined;
      finalPublicUrl = currentUrl.toString();
      const addresses = await resolvePublicAddresses(
        currentUrl.hostname.replace(/^\[|\]$/g, ""),
        signal,
      );
      if (!addresses) return undefined;

      const pageResponse = await requestPublicPage(
        currentUrl,
        addresses,
        signal,
      );
      if (pageResponse.status < 300 || pageResponse.status >= 400) {
        response = pageResponse;
        break;
      }
      const location = pageResponse.headers.location;
      if (!location || redirectCount === 3) return undefined;
      currentUrl = new URL(location, currentUrl);
    }

    if (response && response.status >= 200 && response.status < 300) {
      const html = response.body;
      const metadata = extractPageMetadata(html);
      const body = htmlToReadableText(html);
      const combined = [metadata, body].filter(Boolean).join(" ").trim();
      if (combined && !isBlockedOrShellText(combined)) {
        return trimExcerpt(combined);
      }
      // Fall back to Jina Reader for JS-rendered SPAs/portfolios, but still keep
      // any readable text or extracted meta/JSON-LD if Jina is unavailable.
      const jina = await fetchViaJinaReader(finalPublicUrl, externalSignal);
      if (jina) return jina;
      if (combined) return trimExcerpt(combined);
      if (metadata && metadata.length >= 25) return trimExcerpt(metadata);
      return undefined;
    }

    // If direct fetch was blocked (403/429/999/etc.), try Jina Reader once for public pages.
    if (!externalSignal?.aborted && isSafePublicHttpUrl(finalPublicUrl)) {
      return await fetchViaJinaReader(finalPublicUrl, externalSignal);
    }
    return undefined;
  } catch {
    if (!externalSignal?.aborted && isSafePublicHttpUrl(finalPublicUrl)) {
      return await fetchViaJinaReader(finalPublicUrl, externalSignal);
    }
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}
