/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ChartType = "bar" | "line" | "area" | "pie";

type ChartSpec = {
  type?: ChartType;
  title?: string;
  subtitle?: string;
  xKey?: string;
  series?: { key: string; label?: string; color?: string }[];
  data: Record<string, string | number>[];
};

const PALETTE = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ef4444",
  "#06b6d4",
];

function parseChartSpec(raw: string): ChartSpec | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Partial<ChartSpec>;
    if (!Array.isArray(obj.data) || obj.data.length === 0) return null;
    const first = obj.data[0];
    if (!first || typeof first !== "object") return null;
    return {
      type: obj.type ?? "bar",
      title: typeof obj.title === "string" ? obj.title : undefined,
      subtitle: typeof obj.subtitle === "string" ? obj.subtitle : undefined,
      xKey: typeof obj.xKey === "string" ? obj.xKey : undefined,
      series: Array.isArray(obj.series) ? obj.series : undefined,
      data: obj.data,
    };
  } catch {
    return null;
  }
}

export function ChartBlock({
  source,
  isGenerating = false,
  resolvedTheme = "dark",
}: {
  source: string;
  isGenerating?: boolean;
  resolvedTheme?: string;
}) {
  const spec = useMemo(() => parseChartSpec(source), [source]);
  const [overrideType, setOverrideType] = useState<ChartType | null>(null);

  if (!spec) {
    if (isGenerating) {
      return (
        <div className="my-3.5 rounded-xl border border-border/70 bg-card p-5 text-xs text-muted-foreground animate-pulse">
          Building interactive chart…
        </div>
      );
    }
    return (
      <pre className="my-3.5 overflow-x-auto rounded-xl border border-border/70 bg-card p-3 font-mono text-xs text-muted-foreground">
        {source}
      </pre>
    );
  }

  const keys = Object.keys(spec.data[0] ?? {});
  const xKey =
    spec.xKey && keys.includes(spec.xKey)
      ? spec.xKey
      : (keys.find((k) => typeof spec.data[0]?.[k] === "string") ?? keys[0]);
  const numericKeys = keys.filter(
    (k) => k !== xKey && spec.data.some((row) => typeof row[k] === "number"),
  );
  const series =
    spec.series && spec.series.length > 0
      ? spec.series.map((s, idx) => ({
          key: s.key,
          label: s.label ?? s.key,
          color: s.color ?? PALETTE[idx % PALETTE.length],
        }))
      : numericKeys.map((key, idx) => ({
          key,
          label: key,
          color: PALETTE[idx % PALETTE.length],
        }));

  if (series.length === 0) return null;

  const activeType: ChartType = overrideType ?? spec.type ?? "bar";
  const isDark = resolvedTheme === "dark";
  const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";
  const tickColor = isDark ? "#a1a1aa" : "#52525b";
  const tooltipStyle = {
    backgroundColor: isDark ? "#18181b" : "#ffffff",
    borderColor: isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)",
    borderRadius: "10px",
    fontSize: "12px",
    color: isDark ? "#f4f4f5" : "#18181b",
  };

  const downloadCsv = () => {
    const header = [xKey, ...series.map((s) => s.key)];
    const rows = spec.data.map((row) =>
      header
        .map((k) => `"${String(row[k] ?? "").replace(/"/g, '""')}"`)
        .join(","),
    );
    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(spec.title ?? "chart").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Exported chart data as CSV");
  };

  const switchableTypes: ChartType[] =
    series.length === 1
      ? ["bar", "line", "area", "pie"]
      : ["bar", "line", "area"];

  return (
    <div
      data-testid="rich-chart-block"
      className="my-4 overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 bg-muted/25 px-4 py-3">
        <div className="min-w-0">
          {spec.title ? (
            <h4 className="text-[13.5px] font-semibold text-foreground">
              {spec.title}
            </h4>
          ) : (
            <h4 className="text-[13px] font-semibold text-foreground">Chart</h4>
          )}
          {spec.subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {spec.subtitle}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-border/60 bg-background/80 p-0.5">
            {switchableTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setOverrideType(type)}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[11px] font-medium capitalize transition-colors",
                  activeType === type
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {type}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={downloadCsv}
            className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
            title="Download CSV"
            aria-label="Download chart CSV"
          >
            <Download className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="h-[260px] w-full p-3 sm:h-[290px] sm:p-4">
        <ResponsiveContainer width="100%" height="100%">
          {activeType === "pie" && series.length === 1 ? (
            <PieChart>
              <Pie
                data={spec.data}
                dataKey={series[0].key}
                nameKey={xKey}
                innerRadius="46%"
                outerRadius="76%"
                paddingAngle={2}
              >
                {spec.data.map((_, idx) => (
                  <Cell key={idx} fill={PALETTE[idx % PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
            </PieChart>
          ) : activeType === "line" ? (
            <LineChart data={spec.data}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis
                dataKey={xKey}
                tick={{ fill: tickColor, fontSize: 11 }}
                stroke={gridColor}
              />
              <YAxis
                tick={{ fill: tickColor, fontSize: 11 }}
                stroke={gridColor}
              />
              <Tooltip contentStyle={tooltipStyle} />
              {series.length > 1 && (
                <Legend wrapperStyle={{ fontSize: "12px" }} />
              )}
              {series.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              ))}
            </LineChart>
          ) : activeType === "area" ? (
            <AreaChart data={spec.data}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis
                dataKey={xKey}
                tick={{ fill: tickColor, fontSize: 11 }}
                stroke={gridColor}
              />
              <YAxis
                tick={{ fill: tickColor, fontSize: 11 }}
                stroke={gridColor}
              />
              <Tooltip contentStyle={tooltipStyle} />
              {series.length > 1 && (
                <Legend wrapperStyle={{ fontSize: "12px" }} />
              )}
              {series.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  fill={s.color}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              ))}
            </AreaChart>
          ) : (
            <BarChart data={spec.data}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
              <XAxis
                dataKey={xKey}
                tick={{ fill: tickColor, fontSize: 11 }}
                stroke={gridColor}
              />
              <YAxis
                tick={{ fill: tickColor, fontSize: 11 }}
                stroke={gridColor}
              />
              <Tooltip contentStyle={tooltipStyle} />
              {series.length > 1 && (
                <Legend wrapperStyle={{ fontSize: "12px" }} />
              )}
              {series.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.label}
                  fill={s.color}
                  radius={[5, 5, 0, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
