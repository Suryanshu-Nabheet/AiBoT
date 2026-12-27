/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useState } from "react";
import SyntaxHighlighter from "react-syntax-highlighter";
import {
  atomOneDark,
  atomOneLight,
} from "react-syntax-highlighter/dist/esm/styles/hljs";
import { Check, Copy, Download, WrapText, Eye, Code2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LANGUAGE_EXTENSIONS: Record<string, string> = {
  javascript: "js",
  js: "js",
  jsx: "jsx",
  typescript: "ts",
  ts: "ts",
  tsx: "tsx",
  python: "py",
  py: "py",
  bash: "sh",
  sh: "sh",
  shell: "sh",
  zsh: "sh",
  json: "json",
  html: "html",
  htm: "html",
  svg: "svg",
  css: "css",
  scss: "scss",
  sql: "sql",
  yaml: "yaml",
  yml: "yml",
  markdown: "md",
  md: "md",
  rust: "rs",
  go: "go",
  java: "java",
  cpp: "cpp",
  c: "c",
  csv: "csv",
  xml: "xml",
};

const ASCII_DIAGRAM_REGEX = /[↓↑→←↔⇄⇒⇐│─┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬►▼▲◄]/;

export function isAsciiDiagramText(text: string): boolean {
  const lines = text.split("\n");
  if (lines.length < 2) return false;
  return ASCII_DIAGRAM_REGEX.test(text);
}

function downloadTextFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function RichCodeBlock({
  code,
  language,
  resolvedTheme = "dark",
  onCopy,
}: {
  code: string;
  language?: string;
  resolvedTheme?: string;
  onCopy?: (content: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const normalizedLang = (language ?? "").trim().toLowerCase();
  const isHtml = normalizedLang === "html" || normalizedLang === "htm";
  const isSvg = normalizedLang === "svg";
  const isDiff = normalizedLang === "diff";
  const canPreview = isHtml || isSvg;
  const [mode, setMode] = useState<"code" | "preview">(
    isSvg ? "preview" : "code",
  );
  const isAscii =
    (!normalizedLang ||
      normalizedLang === "text" ||
      normalizedLang === "txt" ||
      normalizedLang === "ascii") &&
    isAsciiDiagramText(code);

  const lines = code.split("\n");
  const isDark = resolvedTheme === "dark";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      onCopy?.(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy code");
    }
  };

  const handleDownload = () => {
    const ext = LANGUAGE_EXTENSIONS[normalizedLang] ?? "txt";
    downloadTextFile(
      code,
      `snippet.${ext}`,
      isSvg
        ? "image/svg+xml"
        : isHtml
          ? "text/html"
          : "text/plain;charset=utf-8",
    );
    toast.success(`Downloaded snippet.${ext}`);
  };

  if (isDiff) {
    let additions = 0;
    let deletions = 0;
    for (const line of lines) {
      if (line.startsWith("+") && !line.startsWith("+++")) additions += 1;
      if (line.startsWith("-") && !line.startsWith("---")) deletions += 1;
    }

    return (
      <div className="my-3.5 overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-3 py-1.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-foreground/85">diff</span>
            <span className="font-mono text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              +{additions}
            </span>
            <span className="font-mono text-[11px] font-medium text-red-600 dark:text-red-400">
              -{deletions}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleCopy}
            className="size-7 rounded-md text-muted-foreground hover:text-foreground"
            aria-label={copied ? "Copied diff" : "Copy diff"}
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>
        </div>
        <div className="overflow-x-auto py-1 font-mono text-[12px] leading-[1.6]">
          {lines.map((line, i) => {
            const isAdd = line.startsWith("+") && !line.startsWith("+++");
            const isDel = line.startsWith("-") && !line.startsWith("---");
            const isHunk = line.startsWith("@@");
            return (
              <div
                key={i}
                className={cn(
                  "whitespace-pre px-3",
                  isAdd &&
                    "bg-emerald-500/12 text-emerald-900 dark:text-emerald-200",
                  isDel && "bg-red-500/12 text-red-900 dark:text-red-200",
                  isHunk && "bg-blue-500/10 text-blue-700 dark:text-blue-300",
                )}
              >
                {line || " "}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (isAscii) {
    return (
      <div className="my-3.5 overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs">
        <div className="flex items-center justify-between border-b border-border/60 bg-muted/35 px-3 py-1.5 text-xs">
          <span className="font-medium text-muted-foreground">Diagram</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleCopy}
            className="size-7 rounded-md text-muted-foreground hover:text-foreground"
            aria-label={copied ? "Copied diagram" : "Copy diagram"}
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>
        </div>
        <pre className="m-0 overflow-x-auto bg-transparent p-4 font-mono text-[12.5px] leading-[1.55] text-foreground">
          {code}
        </pre>
      </div>
    );
  }

  const previewDoc = isSvg
    ? `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:${isDark ? "#09090b" : "#ffffff"};padding:16px;box-sizing:border-box;">${code}</body></html>`
    : code;

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-3 py-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11.5px] font-medium text-foreground/85">
            {normalizedLang || "text"}
          </span>
          <span className="hidden text-[11px] tabular-nums text-muted-foreground sm:inline">
            {lines.length} {lines.length === 1 ? "line" : "lines"}
          </span>
          {canPreview && (
            <div className="ml-1 inline-flex rounded-md border border-border/60 bg-background/70 p-0.5">
              <button
                type="button"
                onClick={() => setMode("code")}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  mode === "code"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Code2 className="size-3" />
                Code
              </button>
              <button
                type="button"
                onClick={() => setMode("preview")}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  mode === "preview"
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Eye className="size-3" />
                Preview
              </button>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {mode === "code" && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setWrapped((v) => !v)}
              className={cn(
                "size-7 rounded-md text-muted-foreground hover:text-foreground",
                wrapped && "bg-muted text-foreground",
              )}
              title={wrapped ? "Disable line wrap" : "Wrap long lines"}
              aria-label={wrapped ? "Disable line wrap" : "Wrap long lines"}
              aria-pressed={wrapped}
            >
              <WrapText className="size-3.5" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleDownload}
            className="size-7 rounded-md text-muted-foreground hover:text-foreground"
            title="Download file"
            aria-label="Download file"
          >
            <Download className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleCopy}
            className="size-7 rounded-md text-muted-foreground hover:text-foreground"
            title={copied ? "Copied!" : "Copy code"}
            aria-label={copied ? "Copied code" : "Copy code"}
          >
            {copied ? (
              <Check className="size-3.5 text-emerald-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </Button>
        </div>
      </div>
      {canPreview && mode === "preview" ? (
        <div className="bg-background p-2">
          {/* Strictly sandboxed (no scripts, no same-origin access) for safe preview. */}
          <iframe
            title={isSvg ? "SVG preview" : "HTML preview"}
            sandbox=""
            srcDoc={previewDoc}
            className="min-h-[220px] w-full rounded-lg border border-border/50 bg-white dark:bg-zinc-950"
          />
        </div>
      ) : (
        <SyntaxHighlighter
          language={normalizedLang || "text"}
          style={isDark ? atomOneDark : atomOneLight}
          customStyle={{
            margin: 0,
            padding: "0.875rem 1rem",
            backgroundColor: "transparent",
            fontSize: "0.8rem",
            lineHeight: "1.55",
          }}
          wrapLongLines={wrapped}
        >
          {code}
        </SyntaxHighlighter>
      )}
    </div>
  );
}
