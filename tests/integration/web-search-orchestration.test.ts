import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WebSearchApiResult } from "@/lib/web-search/types";

const searchTavily = vi.fn<() => Promise<WebSearchApiResult>>();
const searchBing = vi.fn<() => Promise<WebSearchApiResult>>();
const searchBrave = vi.fn<() => Promise<WebSearchApiResult>>();
const searchDuckDuckGo = vi.fn<() => Promise<WebSearchApiResult>>();
const searchGoogleNews = vi.fn<() => Promise<WebSearchApiResult>>();
const searchWikipediaEn = vi.fn<() => Promise<WebSearchApiResult>>();
const searchGitHub = vi.fn<() => Promise<WebSearchApiResult>>();
const searchHackerNews = vi.fn<() => Promise<WebSearchApiResult>>();
const searchStackExchange = vi.fn<() => Promise<WebSearchApiResult>>();
const searchMdn = vi.fn<() => Promise<WebSearchApiResult>>();

vi.mock("@/lib/server/web-search/tavily", () => ({ searchTavily }));
vi.mock("@/lib/server/web-search/bing", () => ({ searchBing }));
vi.mock("@/lib/server/web-search/brave", () => ({ searchBrave }));
vi.mock("@/lib/server/web-search/duckduckgo", () => ({ searchDuckDuckGo }));
vi.mock("@/lib/server/web-search/google-news", () => ({ searchGoogleNews }));
vi.mock("@/lib/server/web-search/wikipedia", () => ({ searchWikipediaEn }));
vi.mock("@/lib/server/web-search/github", () => ({ searchGitHub }));
vi.mock("@/lib/server/web-search/hackernews", () => ({ searchHackerNews }));
vi.mock("@/lib/server/web-search/stackexchange", () => ({
  searchStackExchange,
}));
vi.mock("@/lib/server/web-search/mdn", () => ({ searchMdn }));

describe("searchWeb orchestration", () => {
  beforeEach(() => {
    searchTavily.mockReset();
    searchBing.mockReset();
    searchBrave.mockReset();
    searchDuckDuckGo.mockReset();
    searchGoogleNews.mockReset();
    searchWikipediaEn.mockReset();
    searchGitHub.mockReset();
    searchHackerNews.mockReset();
    searchStackExchange.mockReset();
    searchMdn.mockReset();
    searchTavily.mockResolvedValue({ query: "", results: [] });
    searchDuckDuckGo.mockResolvedValue({ query: "", results: [] });
    searchBing.mockResolvedValue({ query: "", results: [] });
    searchBrave.mockResolvedValue({ query: "", results: [] });
    searchGoogleNews.mockResolvedValue({ query: "", results: [] });
    searchWikipediaEn.mockResolvedValue({ query: "", results: [] });
    searchGitHub.mockResolvedValue({ query: "", results: [] });
    searchHackerNews.mockResolvedValue({ query: "", results: [] });
    searchStackExchange.mockResolvedValue({ query: "", results: [] });
    searchMdn.mockResolvedValue({ query: "", results: [] });
  });

  it("orchestrates Tavily hits with highest priority and rich snippets", async () => {
    searchTavily.mockResolvedValue({
      query: "patna weather",
      results: [
        {
          title: "Patna Weather Today",
          href: "https://indiatoday.in/weather/patna",
          domain: "indiatoday.in",
          brand: "generic",
          snippet: "Patna temperature 24C with partly cloudy skies.",
        },
      ],
    });

    const { searchWeb } = await import("@/lib/server/web-search/search");
    const batch = await searchWeb("patna weather", 5);

    expect(batch.results).toHaveLength(1);
    expect(batch.results[0]?.title).toBe("Patna Weather Today");
    expect(batch.results[0]?.domain).toBe("indiatoday.in");
    expect(searchTavily).toHaveBeenCalledOnce();
  });

  it("keeps fast provider results when another provider stalls", async () => {
    searchTavily.mockResolvedValue({
      query: "react",
      results: [
        {
          title: "React",
          href: "https://react.dev/",
          domain: "react.dev",
          brand: "generic",
          snippet: "The library for building web user interfaces.",
        },
      ],
    });
    searchBrave.mockImplementation(
      () => new Promise<WebSearchApiResult>(() => undefined),
    );

    vi.useFakeTimers();
    try {
      const { searchWeb } = await import("@/lib/server/web-search/search");
      const resultPromise = searchWeb("react", 5);
      await vi.advanceTimersByTimeAsync(10_001);
      const batch = await resultPromise;

      expect(batch.results[0]?.href).toBe("https://react.dev/");
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns DuckDuckGo hits when they pass quality filters", async () => {
    searchDuckDuckGo.mockResolvedValue({
      query: "react",
      results: [
        {
          title: "React",
          href: "https://react.dev/",
          domain: "react.dev",
          brand: "generic",
        },
      ],
    });

    const { searchWeb } = await import("@/lib/server/web-search/search");
    const batch = await searchWeb("react", 5);

    expect(batch.results).toHaveLength(1);
    expect(batch.results[0]?.href).toBe("https://react.dev/");
    expect(searchDuckDuckGo).toHaveBeenCalledOnce();
  });

  it("merges Brave results when DuckDuckGo is empty", async () => {
    searchDuckDuckGo.mockResolvedValue({ query: "vue", results: [] });
    searchBrave.mockResolvedValue({
      query: "vue",
      results: [
        {
          title: "Vue.js",
          href: "https://vuejs.org/",
          domain: "vuejs.org",
          brand: "generic",
        },
      ],
    });

    const { searchWeb } = await import("@/lib/server/web-search/search");
    const batch = await searchWeb("vue", 5);

    expect(batch.results[0]?.href).toBe("https://vuejs.org/");
  });

  it("filters Bing noise and keeps Wikipedia for definitional queries", async () => {
    searchDuckDuckGo.mockResolvedValue({
      query: "what is webrtc",
      results: [],
    });
    searchBrave.mockResolvedValue({ query: "what is webrtc", results: [] });
    searchBing.mockResolvedValue({
      query: "what is webrtc",
      results: [
        {
          title: "&#214;vergripande analys",
          href: "https://www.lipus.se/x",
          domain: "lipus.se",
          brand: "generic",
        },
      ],
    });
    searchWikipediaEn.mockResolvedValue({
      query: "what is webrtc",
      results: [
        {
          title: "WebRTC",
          href: "https://en.wikipedia.org/wiki/WebRTC",
          domain: "wikipedia.org",
          brand: "wikipedia",
        },
      ],
    });

    const { searchWeb } = await import("@/lib/server/web-search/search");
    const batch = await searchWeb("what is webrtc", 5);

    expect(batch.results[0]?.href).toContain("wikipedia.org/wiki/WebRTC");
    expect(batch.results.some((r) => r.domain === "lipus.se")).toBe(false);
  });

  it("returns Google News hits on serverless when other providers are empty", async () => {
    searchDuckDuckGo.mockResolvedValue({ query: "nextjs news", results: [] });
    searchBrave.mockResolvedValue({ query: "nextjs news", results: [] });
    searchBing.mockResolvedValue({ query: "nextjs news", results: [] });
    searchWikipediaEn.mockResolvedValue({ query: "nextjs news", results: [] });
    searchGoogleNews.mockResolvedValue({
      query: "nextjs news",
      results: [
        {
          title: "Next.js 15 Release Announcement",
          href: "https://news.google.com/articles/123",
          domain: "vercel.com",
          brand: "generic",
          snippet:
            "Next.js 15 has been officially released with React 19 support.",
        },
      ],
    });

    const { searchWeb } = await import("@/lib/server/web-search/search");
    const batch = await searchWeb("nextjs news", 5);

    expect(batch.results).toHaveLength(1);
    expect(batch.results[0]?.title).toBe("Next.js 15 Release Announcement");
    expect(batch.results[0]?.domain).toBe("vercel.com");
  });

  it("marks total provider failure separately from a genuine empty result", async () => {
    for (const provider of [
      searchTavily,
      searchDuckDuckGo,
      searchBrave,
      searchBing,
      searchWikipediaEn,
      searchGoogleNews,
      searchGitHub,
      searchHackerNews,
      searchStackExchange,
      searchMdn,
    ]) {
      provider.mockRejectedValue(new Error("provider unavailable"));
    }

    const { searchWeb } = await import("@/lib/server/web-search/search");
    const result = await searchWeb("react", 5);

    expect(result.results).toEqual([]);
    expect(result.status).toBe("error");
    expect(result.errorMessage).toMatch(/unavailable/i);
  });
});
