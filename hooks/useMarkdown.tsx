/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @next/next/no-img-element -- Markdown images may use arbitrary assistant or user URLs. */

"use client";
import {
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Streamdown } from "streamdown";
import { toast } from "sonner";
import {
  CheckIcon as Check,
  CopyIcon as Copy,
  DownloadIcon as Download,
  Maximize2Icon as Maximize,
  MinusIcon as ZoomOut,
  PlusIcon as ZoomIn,
  RotateCcwIcon as ResetZoom,
  XIcon as Close,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { preprocessAssistantMarkdown } from "@/lib/chat/markdown-preprocess";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DiagramGenerationProgress } from "@/components/ui/diagram-generation-progress";
import { buildMermaidRepairCandidates } from "@/lib/chat/mermaid-repair";
import { useTranslation } from "@/hooks/use-translation";
import { RichCodeBlock } from "@/components/chat/rich-blocks/rich-code-block";
import { ChartBlock } from "@/components/chat/rich-blocks/chart-block";
import { InteractiveTable } from "@/components/chat/rich-blocks/interactive-table";
import { CalloutBlockquote } from "@/components/chat/rich-blocks/callout-block";
import {
  QuizBlock,
  StepsBlock,
} from "@/components/chat/rich-blocks/interactive-learning";
import { MetricsBlock } from "@/components/chat/rich-blocks/metrics-block";

interface MermaidDiagramProps {
  source: string;
  theme: "dark" | "default";
  isGenerating: boolean;
}

function addFlowchartClass(svgMarkup: string) {
  // Fix Mermaid 11 htmlLabels:false double-escaping of '&' -> '&amp;amp;' inside SVG text.
  const unescaped = svgMarkup.replace(/&amp;amp;/g, "&amp;");
  return unescaped.replace(/<svg\b([^>]*)>/i, (_tag, attributes: string) => {
    const classAttribute = attributes.match(/\sclass=(["'])(.*?)\1/i);
    if (!classAttribute) return `<svg class="flowchart"${attributes}>`;
    const classes = new Set(classAttribute[2].split(/\s+/).filter(Boolean));
    classes.add("flowchart");
    const nextAttributes = attributes.replace(
      classAttribute[0],
      ` class="${[...classes].join(" ")}"`,
    );
    return `<svg${nextAttributes}>`;
  });
}

function getMermaidInitConfig(theme: "dark" | "default") {
  const isDark = theme === "dark";
  return {
    securityLevel: "strict" as const,
    suppressErrorRendering: true,
    startOnLoad: false,
    theme: "base" as const,
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    htmlLabels: false,
    flowchart: {
      useMaxWidth: true,
      htmlLabels: false,
      padding: 18,
      nodeSpacing: 46,
      rankSpacing: 52,
      curve: "basis" as const,
    },
    mindmap: {
      useMaxWidth: true,
      padding: 20,
    },
    themeVariables: isDark
      ? {
          background: "#09090b",
          primaryColor: "#18181b",
          primaryTextColor: "#f4f4f5",
          primaryBorderColor: "#3f3f46",
          secondaryColor: "#27272a",
          secondaryTextColor: "#e4e4e7",
          secondaryBorderColor: "#52525b",
          tertiaryColor: "#1f2937",
          tertiaryTextColor: "#f3f4f6",
          lineColor: "#71717a",
          edgeLabelBackground: "#18181b",
          clusterBkg: "#111114",
          clusterBorder: "#3f3f46",
          titleColor: "#f4f4f5",
          nodeBorder: "#3f3f46",
          fontSize: "14px",
          // Clean muted mindmap branch palette with readable contrast
          cScale0: "#1e293b",
          cScaleLabel0: "#f8fafc",
          cScale1: "#1f2937",
          cScaleLabel1: "#f3f4f6",
          cScale2: "#172554",
          cScaleLabel2: "#dbeafe",
          cScale3: "#064e3b",
          cScaleLabel3: "#d1fae5",
          cScale4: "#3b0764",
          cScaleLabel4: "#f3e8ff",
          cScale5: "#451a03",
          cScaleLabel5: "#fef3c7",
        }
      : {
          background: "#ffffff",
          primaryColor: "#f8fafc",
          primaryTextColor: "#0f172a",
          primaryBorderColor: "#cbd5e1",
          secondaryColor: "#f1f5f9",
          secondaryTextColor: "#0f172a",
          secondaryBorderColor: "#94a3b8",
          tertiaryColor: "#eef2ff",
          tertiaryTextColor: "#1e293b",
          lineColor: "#64748b",
          edgeLabelBackground: "#ffffff",
          clusterBkg: "#f8fafc",
          clusterBorder: "#cbd5e1",
          titleColor: "#0f172a",
          nodeBorder: "#cbd5e1",
          fontSize: "14px",
          // Clean muted mindmap branch palette with strong contrast
          cScale0: "#0f172a",
          cScaleLabel0: "#ffffff",
          cScale1: "#e2e8f0",
          cScaleLabel1: "#0f172a",
          cScale2: "#dbeafe",
          cScaleLabel2: "#1e3a8a",
          cScale3: "#dcfce7",
          cScaleLabel3: "#14532d",
          cScale4: "#f3e8ff",
          cScaleLabel4: "#581c87",
          cScale5: "#fef3c7",
          cScaleLabel5: "#78350f",
        },
  };
}

/** Center mindmap circle labels, polish root contrast, and pad viewBox so text never clips. */
function preventSvgTextClipping(
  root: HTMLElement | null,
  theme: "dark" | "default",
) {
  const svg = root?.querySelector<SVGSVGElement>("svg");
  if (!svg) return;

  // Ensure text inside mindmap circle nodes is truly centered and fits inside the circle.
  svg.querySelectorAll<SVGGElement>("g.mindmap-node").forEach((group) => {
    const circle = group.querySelector<SVGCircleElement>("circle");
    const text = group.querySelector<SVGTextElement>("text");
    if (!circle) return;

    if (group.classList.contains("section-root")) {
      if (theme === "dark") {
        circle.style.fill = "#1e293b";
        circle.style.stroke = "#475569";
        circle.style.strokeWidth = "1.5px";
      } else {
        circle.style.stroke = "#64748b";
        circle.style.strokeWidth = "1px";
      }
    }

    if (!text) return;
    try {
      // Mermaid 11 htmlLabels:false renders text-anchor:start at x=0, shifting text rightward out of the circle.
      text.setAttribute("text-anchor", "middle");
      text.style.textAnchor = "middle";
      text.querySelectorAll("tspan.text-outer-tspan").forEach((tspan) => {
        tspan.setAttribute("x", "0");
      });
      if (theme === "dark") {
        text.style.fill = "#f8fafc";
      } else if (group.classList.contains("section-root")) {
        text.style.fill = "#0f172a";
      }

      const box = text.getBBox();
      const labelGroup = text.closest<SVGGElement>("g.label");
      if (labelGroup) {
        const offsetY = -(box.y + box.height / 2);
        labelGroup.setAttribute("transform", `translate(0, ${offsetY})`);
      }

      const needed = Math.ceil(Math.hypot(box.width, box.height) / 2) + 18;
      const current = Number(circle.getAttribute("r") || 0);
      if (needed > current) {
        circle.setAttribute("r", String(needed));
      }
    } catch {
      // ignore unmeasurable SVG elements
    }
  });

  // Add subtle breathing room around viewBox so top/bottom strokes never clip
  const rawViewBox = svg.getAttribute("viewBox");
  if (rawViewBox && !svg.dataset.padded) {
    const parts = rawViewBox.split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      const [x, y, w, h] = parts;
      const pad = 16;
      svg.setAttribute(
        "viewBox",
        `${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`,
      );
      svg.dataset.padded = "1";
    }
  }
}

function MermaidDiagram({ source, theme, isGenerating }: MermaidDiagramProps) {
  const { t } = useTranslation();
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("");
  const [zoom, setZoom] = useState(1);
  const [validatedSource, setValidatedSource] = useState<string | null>(null);
  const [renderedSvg, setRenderedSvg] = useState<string | null>(null);
  const [isValidating, setIsValidating] = useState(true);
  const [validationFailed, setValidationFailed] = useState(false);
  const diagramRef = useRef<HTMLDivElement>(null);
  const fullscreenDiagramRef = useRef<HTMLDivElement>(null);
  const fullscreenViewportRef = useRef<HTMLDivElement>(null);
  const hasAutoFitRef = useRef(false);
  const displaySource = validatedSource ?? source;

  useEffect(() => {
    let cancelled = false;

    if (isGenerating) {
      setIsValidating(true);
      setValidationFailed(false);
      setValidatedSource(null);
      setRenderedSvg(null);
      return () => {
        cancelled = true;
      };
    }

    setIsValidating(true);
    setValidationFailed(false);
    setValidatedSource(null);
    setRenderedSvg(null);
    void (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize(getMermaidInitConfig(theme));

        for (const candidate of buildMermaidRepairCandidates(source)) {
          try {
            const rendered = await mermaid.render(
              `aibot-preview-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              candidate,
            );
            if (!rendered.svg) continue;
            if (!cancelled) {
              setValidatedSource(candidate);
              setRenderedSvg(addFlowchartClass(rendered.svg));
            }
            return;
          } catch {
            // Try the normalized form before showing the preserved source.
          }
        }
        if (!cancelled) {
          console.warn("[Mermaid] Diagram failed to render after repairs", {
            source: source.slice(0, 500),
          });
          setValidationFailed(true);
        }
      } catch (error) {
        console.error("Could not validate Mermaid diagram", error);
        if (!cancelled) {
          console.warn("[Mermaid] Diagram failed to render after repairs", {
            source: source.slice(0, 500),
          });
          setValidationFailed(true);
        }
      } finally {
        if (!cancelled) setIsValidating(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isGenerating, source, theme]);

  const fitDiagram = useCallback(() => {
    const svg =
      fullscreenDiagramRef.current?.querySelector<SVGSVGElement>("svg");
    const viewport = fullscreenViewportRef.current;
    const viewBox = svg
      ?.getAttribute("viewBox")
      ?.split(/[\s,]+/)
      .map(Number);
    const width = viewBox?.[2];
    const height = viewBox?.[3];
    if (!width || !height || !viewport) return;

    const availableWidth = Math.max(1, viewport.clientWidth - 64);
    const availableHeight = Math.max(1, viewport.clientHeight - 64);
    setZoom(Math.min(1, availableWidth / width, availableHeight / height));
  }, []);

  useEffect(() => {
    if (!renderedSvg || isGenerating || isValidating) return;
    const id = window.requestAnimationFrame(() => {
      preventSvgTextClipping(diagramRef.current, theme);
    });
    return () => window.cancelAnimationFrame(id);
  }, [renderedSvg, isGenerating, isValidating, theme]);

  useEffect(() => {
    if (!fullscreen || !renderedSvg) return;

    const frame = window.requestAnimationFrame(() => {
      const root = fullscreenDiagramRef.current;
      preventSvgTextClipping(root, theme);
      const svg = root?.querySelector<SVGSVGElement>("svg");
      const viewBox = svg
        ?.getAttribute("viewBox")
        ?.split(/[\s,]+/)
        .map(Number);
      const width = viewBox?.[2];
      const height = viewBox?.[3];
      if (!svg || !width || !height) return;

      if (!hasAutoFitRef.current) {
        const viewport = fullscreenViewportRef.current;
        if (viewport) {
          const scale = Math.min(
            1,
            Math.max(1, viewport.clientWidth - 64) / width,
            Math.max(1, viewport.clientHeight - 64) / height,
          );
          hasAutoFitRef.current = true;
          setZoom(scale);
          svg.style.setProperty("width", `${width * scale}px`, "important");
          svg.style.setProperty("height", `${height * scale}px`, "important");
          return;
        }
      }

      svg.style.setProperty("width", `${width * zoom}px`, "important");
      svg.style.setProperty("height", `${height * zoom}px`, "important");
    });

    return () => window.cancelAnimationFrame(frame);
  }, [fullscreen, renderedSvg, zoom, theme]);

  const copyDiagram = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(displaySource);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = displaySource;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        textarea.remove();
        if (!copied) throw new Error("Clipboard copy was rejected");
      }
      setCopied(true);
      setStatus("Diagram source copied");
      toast.success("Diagram source copied");
      window.setTimeout(() => setCopied(false), 1600);
    } catch (error) {
      console.error("Failed to copy diagram source", error);
      setStatus("Could not copy diagram source");
      toast.error("Could not copy diagram source");
    }
  }, [displaySource]);

  const downloadPng = useCallback(async () => {
    const root = fullscreen ? fullscreenDiagramRef.current : diagramRef.current;
    const svg = root?.querySelector<SVGSVGElement>("svg");
    if (!svg) {
      setStatus("Diagram is still rendering");
      toast.error("Diagram is still rendering");
      return;
    }

    try {
      const mermaid = (await import("mermaid")).default;
      mermaid.initialize(getMermaidInitConfig(theme));
      const rendered = await mermaid.render(
        `aibot-diagram-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        displaySource,
      );
      if (!rendered.svg) throw new Error("Mermaid did not return an SVG");

      const viewBox = rendered.svg.match(/viewBox="([^"]+)"/i)?.[1];
      const [, , viewWidth, viewHeight] = viewBox?.split(/[\s,]+/) ?? [];
      const width = Math.ceil(Number(viewWidth));
      const height = Math.ceil(Number(viewHeight));
      if (!width || !height) throw new Error("Diagram has no exportable size");

      const scale = Math.min(
        2,
        16_384 / width,
        16_384 / height,
        Math.sqrt(100_000_000 / (width * height)),
      );
      const image = new Image();
      image.crossOrigin = "anonymous";
      const svgData = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(rendered.svg)))}`;
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () =>
          reject(new Error("The browser could not read the diagram SVG"));
        image.src = svgData;
      });

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.floor(width * scale));
      canvas.height = Math.max(1, Math.floor(height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("PNG canvas is unavailable");
      context.fillStyle = theme === "dark" ? "#09090b" : "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const png = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) =>
            blob
              ? resolve(blob)
              : reject(new Error("The browser could not encode the diagram")),
          "image/png",
        );
      });
      const downloadUrl = URL.createObjectURL(png);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "diagram.png";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      setStatus("PNG downloaded");
      toast.success("Diagram downloaded as PNG");
    } catch (error) {
      console.error("Failed to export Mermaid diagram as PNG", error);
      setStatus("Could not export PNG. Try copying the diagram source.");
      toast.error("Could not export diagram as PNG");
    }
  }, [displaySource, fullscreen, theme]);

  const renderDiagram = (
    ref: RefObject<HTMLDivElement | null>,
    expanded = false,
  ) => {
    if (isGenerating || isValidating) {
      return (
        <div className="w-full p-3">
          <DiagramGenerationProgress
            isGenerating
            label={
              isGenerating
                ? t("chat.diagram.building")
                : t("chat.diagram.checking")
            }
          />
        </div>
      );
    }

    return (
      <div
        ref={ref}
        className={`mermaid-fit w-full min-w-0 ${expanded ? "mermaid-fit-fullscreen m-auto" : ""}`}
      >
        {renderedSvg && (
          <div dangerouslySetInnerHTML={{ __html: renderedSvg }} />
        )}
      </div>
    );
  };

  if (validationFailed && !isGenerating && !isValidating) {
    return (
      <p className="my-2 text-sm text-muted-foreground" role="status">
        {t("chat.diagram.failed")}
      </p>
    );
  }

  const toolbar = (expanded = false) => (
    <div className="flex shrink-0 items-center justify-end gap-1 border-b border-border/60 bg-muted/20 px-2.5 py-1.5">
      <span className="mr-auto hidden font-sans text-xs text-muted-foreground md:block">
        {expanded
          ? "Zoom or scroll to inspect · Fit to view resets scale"
          : "Click diagram to zoom in"}
      </span>
      {expanded && (
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 rounded-lg"
            aria-label="Zoom out"
            title="Zoom out"
            disabled={zoom <= 0.15}
            onClick={() => setZoom((current) => Math.max(0.15, current - 0.25))}
          >
            <ZoomOut className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 rounded-lg"
            aria-label="Fit diagram to view"
            title="Fit diagram to view"
            onClick={fitDiagram}
          >
            <ResetZoom className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 rounded-lg"
            aria-label="Zoom in"
            title="Zoom in"
            disabled={zoom >= 2.5}
            onClick={() => setZoom((current) => Math.min(2.5, current + 0.25))}
          >
            <ZoomIn className="size-4" />
          </Button>
        </>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 rounded-lg"
        aria-label={copied ? "Diagram source copied" : "Copy diagram source"}
        title={copied ? "Copied" : "Copy diagram source"}
        onClick={copyDiagram}
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 rounded-lg"
        aria-label="Download diagram as PNG"
        title="Download PNG"
        disabled={!canOpenFullscreen}
        onClick={downloadPng}
      >
        <Download className="size-4" />
      </Button>
      {expanded ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 rounded-lg"
          aria-label="Close fullscreen diagram"
          title="Close fullscreen"
          onClick={() => {
            setZoom(1);
            hasAutoFitRef.current = false;
            setFullscreen(false);
          }}
        >
          <Close className="size-4" />
        </Button>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 rounded-lg"
          aria-label="View diagram fullscreen"
          title="View fullscreen"
          disabled={!canOpenFullscreen}
          onClick={() => {
            if (!canOpenFullscreen) return;
            hasAutoFitRef.current = false;
            setZoom(1);
            setFullscreen(true);
          }}
        >
          <Maximize className="size-4" />
        </Button>
      )}
    </div>
  );

  const canOpenFullscreen = !isGenerating && !isValidating && !validationFailed;

  return (
    <div className="my-4 min-w-0 max-w-full overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs">
      {toolbar()}
      <div
        className={cn(
          "flex min-h-24 w-full items-center justify-center overflow-auto p-4 sm:p-6",
          canOpenFullscreen ? "cursor-zoom-in" : "cursor-default",
        )}
        tabIndex={canOpenFullscreen ? 0 : -1}
        role="button"
        aria-disabled={!canOpenFullscreen}
        aria-label="Open diagram fullscreen"
        onClick={() => {
          if (!canOpenFullscreen) return;
          hasAutoFitRef.current = false;
          setZoom(1);
          setFullscreen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!canOpenFullscreen) return;
            hasAutoFitRef.current = false;
            setZoom(1);
            setFullscreen(true);
          }
        }}
      >
        {renderDiagram(diagramRef)}
      </div>
      <span className="sr-only" aria-live="polite">
        {status}
      </span>
      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent
          showCloseButton={false}
          className="flex h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-background p-0 sm:max-w-none"
          overlayClassName="bg-background/95 backdrop-blur-sm"
        >
          <DialogTitle className="sr-only">Diagram viewer</DialogTitle>
          {toolbar(true)}
          <div
            ref={fullscreenViewportRef}
            className="flex min-h-0 flex-1 overflow-auto p-3 sm:p-8"
            tabIndex={0}
            aria-label="Scrollable diagram canvas"
          >
            {renderDiagram(fullscreenDiagramRef, true)}
          </div>
          <span className="sr-only" aria-live="polite">
            {status}
          </span>
        </DialogContent>
      </Dialog>
    </div>
  );
}

interface UseMarkdownOptions {
  onCopy?: (content: string) => void;
  copied?: boolean;
  isWrapped?: boolean;
  toggleWrap?: () => void;
  resolvedTheme?: string;
  isGenerating?: boolean;
}

export const useMarkdown = (options: UseMarkdownOptions = {}) => {
  const { onCopy, resolvedTheme = "dark", isGenerating = false } = options;

  // Preprocessing function
  const preprocessMarkdown = useMemo(
    () => (text: string) => preprocessAssistantMarkdown(text),
    [],
  );

  // Markdown components
  const markdownComponents = useMemo(
    () => ({
      // Headers
      h1: ({ children }: any) => (
        <h1 className="text-lg font-bold mt-4 mb-2 text-inherit border-b border-border pb-1.5 first:mt-0">
          {children}
        </h1>
      ),
      h2: ({ children }: any) => (
        <h2 className="text-base font-semibold mt-4 mb-2 text-inherit first:mt-0">
          {children}
        </h2>
      ),
      h3: ({ children }: any) => (
        <h3 className="text-sm font-semibold mt-3 mb-1.5 text-inherit first:mt-0">
          {children}
        </h3>
      ),
      h4: ({ children }: any) => (
        <h4 className="text-sm font-medium mt-2 mb-1 text-inherit">
          {children}
        </h4>
      ),

      // Paragraphs
      p: ({ children }: any) => (
        <p className="mb-2 text-sm last:mb-0 leading-[1.65] text-inherit">
          {children}
        </p>
      ),

      // Lists
      ul: ({ children }: any) => (
        <ul className="mb-2.5 ml-0 list-disc space-y-1.5 pl-5 text-inherit marker:text-muted-foreground">
          {children}
        </ul>
      ),
      ol: ({ children }: any) => (
        <ol className="mb-2.5 ml-0 list-decimal space-y-2 pl-5 text-inherit marker:font-medium marker:text-muted-foreground">
          {children}
        </ol>
      ),
      li: ({ children }: any) => (
        <li className="pl-0.5 text-sm leading-[1.65] text-inherit [&>p]:mb-1 [&>p]:last:mb-0 [&>p]:text-sm">
          {children}
        </li>
      ),

      img: ({ src, alt }: any) => (
        <img
          src={src}
          alt={alt ?? "Image"}
          className="my-3 h-auto max-w-full rounded-xl border border-border"
          loading="lazy"
        />
      ),

      // Blockquotes & GitHub-style admonition callouts (> [!TIP], > [!WARNING], etc.)
      blockquote: ({ children }: any) => (
        <CalloutBlockquote>{children}</CalloutBlockquote>
      ),

      // Interactive checkboxes for GFM task lists (- [ ] / - [x])
      input: (props: any) => {
        if (props.type === "checkbox") {
          return (
            <input
              type="checkbox"
              defaultChecked={Boolean(props.checked)}
              className="mr-1.5 size-3.5 cursor-pointer rounded accent-primary align-middle"
            />
          );
        }
        return <input {...props} />;
      },

      // Code blocks — always unwrap <pre> around rich blocks (Mermaid, Chart, Quiz, Steps, Metrics, Code)
      pre({ children }: any) {
        if (isValidElement(children)) {
          const childProps = children.props as {
            role?: string;
            children?: ReactNode;
            className?: string;
            node?: { properties?: { className?: string[] } };
          };
          if (childProps.role === "status") {
            return children;
          }
          if (
            children.type === MermaidDiagram ||
            children.type === ChartBlock ||
            children.type === QuizBlock ||
            children.type === StepsBlock ||
            children.type === MetricsBlock ||
            children.type === RichCodeBlock
          ) {
            return children;
          }

          const codeText = String(childProps.children ?? "").replace(/\n$/, "");
          const classNames = [
            childProps.className,
            ...(childProps.node?.properties?.className ?? []),
          ]
            .filter(Boolean)
            .join(" ");
          const langMatch = /language-([\w-]+)/i.exec(classNames);
          const lang = langMatch?.[1]?.toLowerCase() ?? "";

          if (lang === "mermaid") {
            return (
              <MermaidDiagram
                source={codeText}
                theme={resolvedTheme === "dark" ? "dark" : "default"}
                isGenerating={isGenerating}
              />
            );
          }
          if (lang === "chart") {
            return (
              <ChartBlock
                source={codeText}
                isGenerating={isGenerating}
                resolvedTheme={resolvedTheme}
              />
            );
          }
          if (lang === "quiz") {
            return <QuizBlock source={codeText} isGenerating={isGenerating} />;
          }
          if (lang === "steps" || lang === "checklist") {
            return <StepsBlock source={codeText} isGenerating={isGenerating} />;
          }
          if (lang === "metrics" || lang === "kpi") {
            return (
              <MetricsBlock source={codeText} isGenerating={isGenerating} />
            );
          }

          const isMarkdownBlock =
            !lang &&
            /\*\*[^*\n]+\*\*/.test(codeText) &&
            /(?:^|\n)\s*(?:[-*]\s|\d+[.)]\s|#{1,6}\s)/.test(codeText);

          if (isMarkdownBlock) {
            return (
              <Streamdown mode="static" controls={false}>
                {codeText}
              </Streamdown>
            );
          }

          // Always render unfenced / indented / multi-line code blocks inside
          // RichCodeBlock (never as stacked inline pill strips!).
          return (
            <RichCodeBlock
              code={codeText}
              language={lang || "text"}
              resolvedTheme={resolvedTheme}
              onCopy={onCopy}
            />
          );
        }

        return (
          <pre className="my-3 max-w-full overflow-x-auto rounded-xl border border-border/70 bg-card p-3.5 font-mono text-xs leading-relaxed">
            {children}
          </pre>
        );
      },

      code(props: any) {
        const { children, className, node, ...rest } = props;
        const match = /language-([\w-]+)/i.exec(className ?? "");
        const lang = match?.[1]?.toLowerCase() ?? "";
        const codeContent = String(children).replace(/\n$/, "");
        const embeddedMermaid = codeContent.match(
          /^\s*(`{3,}|~{3,})\s*mermaid[^\n]*\n([\s\S]*?)(?:\n\s*(?:`{3,}|~{3,})\s*)?$/i,
        );
        const isMermaid = lang === "mermaid" || !!embeddedMermaid;
        const mermaidSource = embeddedMermaid?.[2] ?? codeContent;

        if (isMermaid) {
          return (
            <MermaidDiagram
              source={mermaidSource}
              theme={resolvedTheme === "dark" ? "dark" : "default"}
              isGenerating={isGenerating}
            />
          );
        }

        if (lang === "chart") {
          return (
            <ChartBlock
              source={codeContent}
              isGenerating={isGenerating}
              resolvedTheme={resolvedTheme}
            />
          );
        }

        if (lang === "quiz") {
          return <QuizBlock source={codeContent} isGenerating={isGenerating} />;
        }

        if (lang === "steps" || lang === "checklist") {
          return (
            <StepsBlock source={codeContent} isGenerating={isGenerating} />
          );
        }

        if (lang === "metrics" || lang === "kpi") {
          return (
            <MetricsBlock source={codeContent} isGenerating={isGenerating} />
          );
        }

        // Detect multi-line blocks even when no language tag is present.
        const isBlock = Boolean(match) || codeContent.includes("\n");
        void node;

        if (!isBlock) {
          return (
            <code
              className={cn(
                "rounded-md border border-border/60 bg-muted/70 px-1.5 py-0.5 font-mono text-[12px] text-foreground",
                className,
              )}
              {...rest}
            >
              {children}
            </code>
          );
        }

        return (
          <RichCodeBlock
            code={codeContent}
            language={lang || "text"}
            resolvedTheme={resolvedTheme}
            onCopy={onCopy}
          />
        );
      },

      // Text styling
      strong: ({ children }: any) => (
        <strong className="font-semibold text-foreground text-sm">
          {children}
        </strong>
      ),
      em: ({ children }: any) => (
        <em className="italic text-foreground text-sm">{children}</em>
      ),

      // Links
      a: ({ href, children }: any) => (
        <a
          className="text-primary underline underline-offset-2 hover:text-primary/80 transition-colors font-medium text-sm"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {children}
        </a>
      ),

      // Tables — upgraded automatically with sort, filter, copy, and CSV export
      table: ({ children }: any) => (
        <InteractiveTable>{children}</InteractiveTable>
      ),

      // Horizontal rule
      hr: () => (
        <hr className="my-6 border-0 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
      ),
    }),
    [onCopy, resolvedTheme, isGenerating],
  );

  // Remark and rehype plugins
  const remarkPlugins = useMemo<NonNullable<Options["remarkPlugins"]>>(
    () => [remarkGfm, remarkBreaks, remarkMath],
    [],
  );
  const rehypePlugins = useMemo<NonNullable<Options["rehypePlugins"]>>(
    () => [
      rehypeRaw,
      rehypeSanitize,
      [
        rehypeKatex,
        {
          throwOnError: false,
          errorColor: "inherit",
          strict: false,
          trust: true,
        },
      ] as any,
    ],
    [],
  );

  return {
    preprocessMarkdown,
    markdownComponents,
    remarkPlugins,
    rehypePlugins,
  };
};
