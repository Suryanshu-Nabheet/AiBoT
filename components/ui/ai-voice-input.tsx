/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { Microphone, Pause, SpeakerHigh } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { IconTooltip } from "@/components/ui/icon-tooltip";

interface AIVoiceInputProps {
  onStart: () => void;
  onStop: () => void;
  isListening: boolean;
  isProcessing: boolean;
  isSpeaking: boolean;
  /** Normalized microphone amplitude from Web Audio AnalyserNode (0..1). */
  audioLevel?: number;
  /** Live recognized speech preview while listening. */
  liveTranscript?: string;
  /** Optional subtitle describing active engine (e.g. "Whisper" / "Live speech"). */
  engineLabel?: string;
}

const BAR_WEIGHTS = [
  0.32, 0.5, 0.68, 0.85, 0.96, 0.78, 1.0, 0.88, 0.94, 0.72, 0.92, 0.76, 0.6,
  0.48, 0.38, 0.28,
];

export function AIVoiceInput({
  onStart,
  onStop,
  isListening,
  isProcessing,
  isSpeaking,
  audioLevel = 0,
  liveTranscript = "",
  engineLabel,
}: AIVoiceInputProps) {
  const isActive = isListening || isSpeaking;

  const handleClick = () => {
    if (isActive) {
      onStop();
    } else {
      onStart();
    }
  };

  const statusText = isSpeaking
    ? "Speaking..."
    : isListening
      ? "Listening..."
      : "Click to speak";

  return (
    <div className="flex w-full max-w-full flex-col items-center justify-center px-2 py-2 sm:py-4">
      <div className="relative mx-auto flex w-full max-w-xl flex-col items-center gap-4">
        <IconTooltip label={statusText}>
          <button
            className={cn(
              "group z-50 flex size-20 items-center justify-center rounded-2xl transition-all sm:size-24",
              isActive
                ? "cursor-pointer bg-transparent shadow-none"
                : "cursor-pointer border border-border bg-card shadow-md hover:bg-muted/60",
            )}
            type="button"
            onClick={handleClick}
            disabled={isProcessing}
            aria-label={isActive ? "Stop" : "Start Microphone"}
          >
            {isActive ? (
              <div className="relative flex items-center justify-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary transition-colors hover:bg-primary/20">
                  {isSpeaking ? (
                    <SpeakerHigh
                      className="size-8 animate-pulse"
                      weight="fill"
                    />
                  ) : (
                    <Pause className="size-6" weight="fill" />
                  )}
                </div>
              </div>
            ) : (
              <Microphone
                className="h-10 w-10 text-foreground transition-colors"
                weight="fill"
              />
            )}
          </button>
        </IconTooltip>

        {/* Audio-reactive equalizer bars */}
        <div
          className="flex h-12 w-64 items-center justify-center gap-1.5"
          aria-hidden="true"
        >
          {BAR_WEIGHTS.map((weight, i) => {
            const level = isSpeaking
              ? 0.45 + weight * 0.45
              : Math.max(0.14, Math.min(1, audioLevel * 1.6 * weight + 0.12));
            const heightPct = isActive ? Math.round(level * 100) : 12;

            return (
              <div
                key={i}
                className={cn(
                  "w-1.5 rounded-full transition-[height,background-color] duration-100",
                  isActive ? "bg-primary" : "bg-muted-foreground/25",
                )}
                style={{ height: `${heightPct}%` }}
              />
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-1.5 text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            {statusText}
          </p>
          {engineLabel && !isActive && (
            <span className="text-[11px] font-medium text-muted-foreground/70">
              {engineLabel}
            </span>
          )}
          {liveTranscript && isListening && (
            <p className="mt-2 max-w-md text-balance text-sm leading-relaxed text-foreground/90">
              {liveTranscript}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
