import { describe, expect, it } from "vitest";
import {
  buildRunningWebSearchTrace,
  buildWebSearchTraceFromResults,
} from "@/lib/web-search/trace";

describe("buildWebSearchTraceFromResults", () => {
  it("uses singular metadata for one source", () => {
    const trace = buildWebSearchTraceFromResults([
      {
        query: "current documentation",
        results: [
          {
            title: "Official docs",
            href: "https://docs.example.com",
            domain: "docs.example.com",
            brand: "generic",
            snippet: "A relevant source.",
          },
        ],
      },
    ]);

    expect(trace.steps[0]).toMatchObject({
      kind: "summary",
      label: "Ran 1 search",
      meta: "1 source",
    });
  });

  it("shows provider failures separately from searches with no matches", () => {
    const trace = buildWebSearchTraceFromResults(
      [
        {
          query: "latest React changes",
          results: [],
          status: "error",
          errorMessage: "Providers unavailable.",
        },
      ],
      "error",
      "Providers unavailable.",
    );

    expect(trace.status).toBe("error");
    expect(trace.steps[0]?.meta).toBe("Providers unavailable.");
    expect(trace.steps[1]?.meta).toBe("Providers unavailable.");
  });
});

describe("buildRunningWebSearchTrace", () => {
  it("renders each parallel query on its own row while running", () => {
    const trace = buildRunningWebSearchTrace([
      "AI basics definition",
      "current state of AI 2026",
      "types of machine learning",
    ]);

    expect(trace.status).toBe("running");
    expect(trace.steps[0]).toMatchObject({
      kind: "summary",
      label: "Searching the web (3 queries)…",
    });
    const querySteps = trace.steps.filter((s) => s.kind === "query");
    expect(querySteps).toHaveLength(3);
    expect(querySteps.map((s) => s.query)).toEqual([
      "AI basics definition",
      "current state of AI 2026",
      "types of machine learning",
    ]);
    for (const step of querySteps) {
      expect(step.label).toBe("Searching for");
      expect(step.meta).toBe("In progress");
    }
  });

  it("shows completed sibling queries alongside remaining in-progress queries", () => {
    const trace = buildRunningWebSearchTrace(
      ["query one", "query two"],
      [
        {
          query: "query one",
          status: "complete",
          results: [
            {
              title: "First result",
              href: "https://example.com/1",
              domain: "example.com",
              brand: "generic",
              snippet: "Snippet 1",
            },
          ],
        },
      ],
    );

    expect(trace.steps[0]).toMatchObject({
      kind: "summary",
      label: "Searching the web (2 queries)…",
      meta: "1/2 done",
    });
    expect(trace.steps[1]).toMatchObject({
      kind: "query",
      query: "query one",
      meta: "1 result",
    });
    expect(trace.steps[2]).toMatchObject({
      kind: "query",
      query: "query two",
      meta: "In progress",
    });
  });
});
