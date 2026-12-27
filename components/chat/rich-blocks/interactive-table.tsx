/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import React, { useMemo, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type SortState = { col: number; dir: "asc" | "desc" } | null;

function extractText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractText).join("");
  if (React.isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return "";
}

function parseTableChildren(children: ReactNode): {
  headers: ReactNode[];
  headerTexts: string[];
  rows: { cells: ReactNode[]; texts: string[] }[];
} {
  const headers: ReactNode[] = [];
  const headerTexts: string[] = [];
  const rows: { cells: ReactNode[]; texts: string[] }[] = [];

  React.Children.forEach(children, (section) => {
    if (!React.isValidElement<{ children?: ReactNode }>(section)) return;
    const tag = typeof section.type === "string" ? section.type : "";
    const rowNodes = React.Children.toArray(section.props.children);

    for (const tr of rowNodes) {
      if (!React.isValidElement<{ children?: ReactNode }>(tr)) continue;
      const cellNodes = React.Children.toArray(tr.props.children).filter((c) =>
        React.isValidElement(c),
      ) as React.ReactElement<{ children?: ReactNode }>[];
      if (tag === "thead") {
        for (const cell of cellNodes) {
          headers.push(cell.props.children);
          headerTexts.push(extractText(cell.props.children).trim());
        }
      } else {
        rows.push({
          cells: cellNodes.map((cell) => cell.props.children),
          texts: cellNodes.map((cell) =>
            extractText(cell.props.children).trim(),
          ),
        });
      }
    }
  });

  return { headers, headerTexts, rows };
}

function compareCells(a: string, b: string): number {
  const numA = Number(a.replace(/[$,%\s,]/g, ""));
  const numB = Number(b.replace(/[$,%\s,]/g, ""));
  if (a !== "" && b !== "" && Number.isFinite(numA) && Number.isFinite(numB)) {
    return numA - numB;
  }
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function InteractiveTable({ children }: { children: ReactNode }) {
  const parsed = useMemo(() => parseTableChildren(children), [children]);
  const [sort, setSort] = useState<SortState>(null);
  const [filter, setFilter] = useState("");
  const [copied, setCopied] = useState(false);

  const visibleRows = useMemo(() => {
    const query = filter.trim().toLowerCase();
    const filtered = query
      ? parsed.rows.filter((row) =>
          row.texts.some((cell) => cell.toLowerCase().includes(query)),
        )
      : parsed.rows;
    if (!sort) return filtered;
    return [...filtered].sort((a, b) => {
      const cmp = compareCells(
        a.texts[sort.col] ?? "",
        b.texts[sort.col] ?? "",
      );
      return sort.dir === "asc" ? cmp : -cmp;
    });
  }, [filter, parsed.rows, sort]);

  const toggleSort = (col: number) => {
    setSort((prev) => {
      if (!prev || prev.col !== col) return { col, dir: "asc" };
      if (prev.dir === "asc") return { col, dir: "desc" };
      return null;
    });
  };

  const toCsv = () => {
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const lines = [
      parsed.headerTexts.map(escape).join(","),
      ...visibleRows.map((row) => row.texts.map(escape).join(",")),
    ];
    return lines.join("\n");
  };

  const handleCopy = async () => {
    const tsv = [
      parsed.headerTexts.join("\t"),
      ...visibleRows.map((row) => row.texts.join("\t")),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      toast.success("Table copied");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy table");
    }
  };

  const handleDownload = () => {
    const blob = new Blob([toCsv()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "table.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Downloaded table.csv");
  };

  if (parsed.headers.length === 0) {
    return (
      <div className="my-4 overflow-x-auto rounded-xl border border-border/50 bg-transparent">
        <table className="m-0 w-full border-collapse text-sm">{children}</table>
      </div>
    );
  }

  const showSearch = parsed.rows.length >= 5;

  return (
    <div
      data-testid="interactive-table"
      className="my-4 overflow-hidden rounded-xl border border-border/50 bg-transparent"
    >
      <div className="flex items-center gap-2 border-b border-border/40 px-3 py-2">
        {showSearch ? (
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground/70" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter rows…"
              aria-label="Filter table rows"
              className={cn(
                "h-7 w-full rounded-lg border border-transparent bg-muted/45 pl-8 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground/65 hover:bg-muted/65 focus:border-border/70 focus:bg-background",
                filter ? "pr-7" : "pr-2.5",
              )}
            />
            {filter ? (
              <button
                type="button"
                onClick={() => setFilter("")}
                aria-label="Clear table filter"
                className="absolute right-1.5 inline-flex size-5 items-center justify-center rounded text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex-1" />
        )}
        <span className="shrink-0 pl-1 text-[11.5px] tabular-nums text-muted-foreground/80">
          {visibleRows.length} {visibleRows.length === 1 ? "row" : "rows"}
        </span>
        <div className="h-3.5 w-px shrink-0 bg-border/50" aria-hidden="true" />
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleDownload}
            className="size-7 rounded-lg text-muted-foreground/80 hover:bg-muted/60 hover:text-foreground"
            title="Download CSV"
            aria-label="Download table CSV"
          >
            <Download className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleCopy}
            className="size-7 rounded-lg text-muted-foreground/80 hover:bg-muted/60 hover:text-foreground"
            title={copied ? "Copied!" : "Copy table"}
            aria-label="Copy table"
          >
            {copied ? (
              <Check className="size-3.5 text-foreground" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="m-0 w-full border-collapse text-left text-[13px] leading-relaxed">
          <thead>
            <tr className="border-b border-border/50">
              {parsed.headers.map((header, col) => {
                const activeSort = sort?.col === col ? sort.dir : null;
                return (
                  <th
                    key={col}
                    className="whitespace-nowrap px-4 py-2.5 text-left text-[12px] font-medium text-muted-foreground"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(col)}
                      className="group inline-flex items-center gap-1.5 text-left transition-colors hover:text-foreground"
                    >
                      <span>{header}</span>
                      {activeSort === "asc" ? (
                        <ArrowUp className="size-3 shrink-0 text-foreground" />
                      ) : activeSort === "desc" ? (
                        <ArrowDown className="size-3 shrink-0 text-foreground" />
                      ) : (
                        <ArrowUpDown className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={parsed.headers.length}
                  className="px-4 py-6 text-center text-xs text-muted-foreground"
                >
                  No matching rows.
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowIdx) => (
                <tr
                  key={rowIdx}
                  className={cn(
                    "transition-colors hover:bg-muted/25",
                    rowIdx < visibleRows.length - 1 &&
                      "border-b border-border/35",
                  )}
                >
                  {row.cells.map((cell, cellIdx) => (
                    <td
                      key={cellIdx}
                      className={cn(
                        "px-4 py-2.5 align-top text-foreground/90",
                        cellIdx === 0 && "font-medium text-foreground",
                      )}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
