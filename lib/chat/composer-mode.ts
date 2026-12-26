import { cn } from "@/lib/utils";

export type ComposerDock = "bottom" | "center";
export type ComposerDensity = "hero" | "thread";
export type ComposerLayoutContext = "chat" | "arena";

export function resolveComposerDensity(
  dock: ComposerDock,
  compact: boolean,
): ComposerDensity {
  if (dock === "bottom" && compact) return "thread";
  return "hero";
}

export function composerSurfaceClassName(
  density: ComposerDensity,
  hasQueuedInThread: boolean,
  layoutContext: ComposerLayoutContext = "chat",
) {
  const isThread = density === "thread";
  const isArena = layoutContext === "arena";
  const maxWidth = isArena
    ? isThread
      ? "max-w-[min(100%,56rem)]"
      : "max-w-4xl"
    : "max-w-3xl";
  return cn(
    "relative mx-auto w-full min-w-0 overflow-hidden border border-border/80 bg-card/95 text-foreground shadow-[0_2px_10px_rgb(0_0_0_/_0.04),0_1px_2px_rgb(0_0_0_/_0.02)] backdrop-blur-md transition-[border-radius,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:border-white/[0.11] dark:bg-[#0a0a0c]/95 dark:shadow-[0_6px_24px_rgb(0_0_0_/_0.5)]",
    maxWidth,
    isThread ? "rounded-[25px]" : "rounded-[24px]",
  );
}

export function composerFormClassName(
  density: ComposerDensity,
  hasQueuedInThread: boolean,
  hasAttachments: boolean,
) {
  void hasQueuedInThread;
  void hasAttachments;
  const isThread = density === "thread";
  return cn(
    "relative flex w-full max-w-full min-w-0 flex-col border-0 bg-transparent shadow-none",
    isThread ? "min-h-[48px]" : "gap-0",
  );
}

export function composerDockShellClassName(
  dock: ComposerDock,
  layoutContext: ComposerLayoutContext = "chat",
) {
  if (dock !== "bottom") return "px-0 pb-0 pt-0";

  const isArena = layoutContext === "arena";
  return cn(
    "bg-gradient-to-t from-background via-background to-transparent",
    isArena
      ? "px-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 sm:px-3 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pt-2"
      : "px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:px-4 sm:pb-[max(1rem,env(safe-area-inset-bottom))] sm:pt-3 md:pt-4",
  );
}
