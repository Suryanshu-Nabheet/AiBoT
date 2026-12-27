"use client";

import { ArrowUp, Loader2, Mic, Square } from "lucide-react";
import { IconTooltip } from "@/components/ui/icon-tooltip";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n";
import type { ChatAttachment } from "@/lib/chat/attachments";
import type { StopSpeechOptions } from "@/hooks/use-chat-composer";

type Translate = (
  key: TranslationKey,
  vars?: Record<string, string | number>,
) => string;

interface ComposerPrimaryActionProps {
  t: Translate;
  isProcessingFiles: boolean;
  isLoading: boolean;
  isListening: boolean;
  voiceModifierHeld: boolean;
  hasDraft: boolean;
  query: string;
  onSpeechToggle?: () => void;
  onStopSpeech?: (options?: StopSpeechOptions) => void;
  onStop?: () => void;
  onSendWhileLoading?: (prompt: string, attachments: ChatAttachment[]) => void;
  attachments: ChatAttachment[];
  onClearDraft: () => void;
  onRefocus?: () => void;
}

const primaryButtonClass =
  "flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs transition-all hover:bg-primary/90 active:scale-95 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground/50 disabled:shadow-none disabled:active:scale-100 disabled:opacity-100 dark:disabled:bg-white/[0.08] dark:disabled:text-white/30";

export function ComposerPrimaryAction({
  t,
  isProcessingFiles,
  isLoading,
  isListening,
  voiceModifierHeld,
  hasDraft,
  query,
  onSpeechToggle,
  onStopSpeech,
  onStop,
  onSendWhileLoading,
  attachments,
  onClearDraft,
  onRefocus,
}: ComposerPrimaryActionProps) {
  const voiceButton = onSpeechToggle ? (
    <IconTooltip
      label={
        voiceModifierHeld && hasDraft
          ? t("composer.voice.modifierHint")
          : isListening
            ? t("composer.voice.stop")
            : t("composer.voice")
      }
    >
      <button
        type="button"
        onClick={onSpeechToggle}
        aria-label={
          isListening ? t("composer.voice.stop") : t("composer.voice")
        }
        className={cn(
          "relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors duration-150",
          isListening
            ? "animate-pulse border-red-500/30 bg-red-500/10 text-red-500 hover:bg-red-500/20"
            : "border-transparent bg-transparent text-muted-foreground/70 hover:border-border/70 hover:bg-muted/70 hover:text-foreground dark:hover:bg-white/[0.08]",
        )}
      >
        {isListening ? (
          <Square className="size-3.5 fill-current" aria-hidden="true" />
        ) : (
          <Mic className="size-[18px]" strokeWidth={2} aria-hidden="true" />
        )}
      </button>
    </IconTooltip>
  ) : null;

  let primaryControl: React.ReactNode;

  if (isLoading && hasDraft && onSendWhileLoading) {
    primaryControl = (
      <IconTooltip label={t("composer.sendNow")}>
        <button
          type="button"
          onClick={() => {
            onStopSpeech?.({ discard: true });
            onSendWhileLoading(query, attachments);
            onClearDraft();
            onRefocus?.();
          }}
          aria-label={t("composer.sendNow")}
          title={t("composer.sendNow")}
          className={primaryButtonClass}
        >
          <ArrowUp
            className="size-[19px]"
            strokeWidth={2.25}
            aria-hidden="true"
          />
        </button>
      </IconTooltip>
    );
  } else if (isLoading) {
    primaryControl = (
      <IconTooltip label={t("composer.stop")}>
        <button
          type="button"
          onClick={onStop}
          aria-label={t("composer.stop")}
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-red-500/25 bg-red-500/10 text-red-500 transition-all hover:bg-red-500/20 active:scale-95"
        >
          <Square className="size-3.5 fill-current" aria-hidden="true" />
        </button>
      </IconTooltip>
    );
  } else {
    primaryControl = (
      <IconTooltip
        label={`${t("composer.send")} · ${t("composer.voice.modifierHint")}`}
      >
        <button
          type="submit"
          disabled={isProcessingFiles || !hasDraft}
          aria-label={t("composer.send")}
          className={primaryButtonClass}
        >
          {isProcessingFiles ? (
            <Loader2
              className="size-[17px] animate-spin"
              strokeWidth={2.2}
              aria-hidden="true"
            />
          ) : (
            <ArrowUp
              className="size-[19px]"
              strokeWidth={2.25}
              aria-hidden="true"
            />
          )}
        </button>
      </IconTooltip>
    );
  }

  return (
    <>
      {voiceButton}
      {primaryControl}
    </>
  );
}
