import type {
  WebSearchApiResult,
  WebSearchBrand,
  WebSearchStep,
  WebSearchTrace,
} from "@/lib/web-search/types";

function labelForSearchStep(brand?: WebSearchBrand): string {
  switch (brand) {
    case "x":
      return "Searched X for";
    case "reddit":
      return "Searched Reddit for";
    case "github":
      return "Searched GitHub for";
    case "youtube":
      return "Searched YouTube for";
    default:
      return "Searched the web for";
  }
}

function buildQueryStep(batch: WebSearchApiResult): WebSearchStep {
  const hasExplicitBrandInQuery =
    /\b(?:youtube|reddit|github|twitter|x\.com)\b/i.test(batch.query);
  const allSameBrand =
    batch.results.length > 0 &&
    batch.results.every(
      (r) =>
        r.brand && r.brand === batch.results[0]?.brand && r.brand !== "generic",
    );

  const topBrand =
    (hasExplicitBrandInQuery || allSameBrand) &&
    batch.results[0]?.brand &&
    batch.results[0].brand !== "generic"
      ? batch.results[0].brand
      : undefined;
  const label = labelForSearchStep(topBrand);
  const stepBrand = label === "Searched the web for" ? undefined : topBrand;
  return {
    kind: "query",
    label,
    query: batch.query,
    brand: stepBrand,
    meta:
      batch.status === "error"
        ? (batch.errorMessage ?? "Search unavailable")
        : batch.results.length === 1
          ? "1 result"
          : batch.results.length > 1
            ? `${batch.results.length} results`
            : "No results",
    sources: batch.results.slice(0, 12),
  };
}

export function buildWebSearchTraceFromResults(
  batches: WebSearchApiResult[],
  status: WebSearchTrace["status"] = "complete",
  errorMessage?: string,
): WebSearchTrace {
  const totalResults = batches.reduce((n, b) => n + b.results.length, 0);
  const searchCount = batches.filter((b) => b.query.trim()).length;

  const steps: WebSearchStep[] = [
    {
      kind: "summary",
      label: searchCount === 1 ? "Ran 1 search" : `Ran ${searchCount} searches`,
      meta:
        errorMessage ??
        (totalResults > 0
          ? `${totalResults} source${totalResults === 1 ? "" : "s"}`
          : undefined),
    },
  ];

  for (const batch of batches) {
    if (!batch.query.trim()) continue;
    steps.push(buildQueryStep(batch));
  }

  return {
    status,
    steps,
    queriedAt: new Date().toISOString(),
    ...(errorMessage ? { errorMessage } : {}),
  };
}

/**
 * Build a live trace while one or more parallel search queries are in flight.
 * Each query renders on its own row instead of being concatenated into one
 * long string, and completed sibling queries show their sources right away.
 */
export function buildRunningWebSearchTrace(
  queryOrQueries: string | string[],
  completedBatches: WebSearchApiResult[] = [],
): WebSearchTrace {
  const rawList = Array.isArray(queryOrQueries)
    ? queryOrQueries
    : [queryOrQueries];
  const pendingQueries = Array.from(
    new Set(rawList.map((q) => q.trim()).filter(Boolean)),
  );
  const completedList = completedBatches.filter((b) => b.query.trim());
  const completedSet = new Set(
    completedList.map((b) => b.query.trim().toLowerCase()),
  );
  const remainingPending = pendingQueries.filter(
    (q) => !completedSet.has(q.toLowerCase()),
  );

  const totalCount = completedList.length + remainingPending.length;
  const label =
    totalCount > 1
      ? `Searching the web (${totalCount} queries)…`
      : "Searching the web…";
  const meta =
    totalCount > 1 && completedList.length > 0
      ? `${completedList.length}/${totalCount} done`
      : undefined;

  const steps: WebSearchStep[] = [
    { kind: "summary", label, ...(meta ? { meta } : {}) },
    ...completedList.map(buildQueryStep),
    ...remainingPending.map((query) => ({
      kind: "query" as const,
      label: "Searching for",
      query,
      meta: "In progress",
    })),
  ];

  return {
    status: "running",
    queriedAt: new Date().toISOString(),
    steps,
  };
}
