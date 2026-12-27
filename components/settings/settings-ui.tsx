/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SettingsPageHeader({
  title,
  description,
  className,
}: {
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <header className={cn("mb-5 space-y-1 sm:mb-6", className)}>
      <h3 className="text-[17px] font-semibold tracking-tight text-foreground">
        {title}
      </h3>
      {description ? (
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
    </header>
  );
}

export function SettingsSectionLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "mb-2 px-0.5 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** Grouped card — rows divide with hairlines. */
export function SettingsCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-border/60 bg-card sm:rounded-xl",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SettingsRow({
  label,
  description,
  icon,
  children,
  stackOnMobile = false,
}: {
  label: string;
  description?: string;
  icon?: ReactNode;
  children?: ReactNode;
  stackOnMobile?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[54px] border-b border-border/40 px-3.5 py-3.5 last:border-b-0 sm:min-h-[52px] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 sm:py-3",
        stackOnMobile
          ? "flex-col items-stretch gap-3"
          : "items-center justify-between gap-3",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:gap-3">
        {icon ? (
          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted/65 text-muted-foreground sm:rounded-md">
            {icon}
          </div>
        ) : null}
        <div className="min-w-0 space-y-0.5">
          <p className="text-[13.5px] font-medium leading-snug text-foreground sm:text-[13px]">
            {label}
          </p>
          {description ? (
            <p className="text-[12px] leading-relaxed text-muted-foreground sm:leading-snug">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      {children ? (
        <div
          className={cn(
            stackOnMobile ? "w-full sm:w-auto sm:shrink-0" : "shrink-0",
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

export const settingsControlClass =
  "h-8 cursor-pointer rounded-lg border border-border/60 bg-background px-2.5 text-[12px] font-medium text-foreground outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/40";
