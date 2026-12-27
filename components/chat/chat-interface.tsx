/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowDownIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { useChatSession } from "@/hooks/use-chat-session";
import { Role } from "@/lib/types";
import { ChatComposerHost } from "./chat-composer-host";
import { usePromptQueue } from "@/hooks/use-prompt-queue";
import type { ChatAttachment } from "@/lib/chat/attachments";
import { ChatThread } from "./chat-thread";
import { ChatThreadViewport } from "./chat-thread-viewport";
import { useGlobalKeyPress } from "@/hooks/useGlobalKeyPress";
import { useTranslation } from "@/hooks/use-translation";
import { useSettings } from "@/contexts/settings-context";
import { useThinkingMode } from "@/hooks/use-thinking-mode";
import { useWebSearchMode } from "@/hooks/use-web-search-mode";
import { PageShell } from "@/components/layout/page-shell";
import { useRotatingChatStatus } from "@/hooks/use-rotating-chat-status";
import {
  useChatComposerClipboard,
  useChatComposerSpeech,
} from "@/hooks/use-chat-composer";

interface ChatInterfaceProps {
  conversationId?: string;
  storageKey?: string;
  className?: string;
}

export default function ChatInterface({
  conversationId: initialConversationId,
  storageKey = "preferredModel",
  className,
}: ChatInterfaceProps = {}) {
  const { t, locale } = useTranslation();
  const { apiKeys } = useSettings();
  const { thinkingEnabled: isThinking, setThinkingEnabled: setIsThinking } =
    useThinkingMode("aibot_thinking_enabled");
  const { webSearchEnabled: webSearchOn, setWebSearchEnabled: setWebSearchOn } =
    useWebSearchMode();

  const {
    model,
    setModel,
    query,
    setQuery,
    messages,
    isLoading,
    attachments,
    setAttachments,
    handleSend,
    retryWithWebSearch,
    confirmWebSearchPrompt,
    confirmThinkingPrompt,
    stopHelpers,
  } = useChatSession({
    conversationId: initialConversationId,
    storageKey,
    viewMode: "direct",
    webSearchEnabled: webSearchOn,
    onWebSearchChange: setWebSearchOn,
    onThinkingChange: setIsThinking,
  });

  const handleRetryWithWebSearch = useCallback(
    async (messageId: string, userQuery: string) => {
      setWebSearchOn(true);
      await retryWithWebSearch(messageId, userQuery);
    },
    [setWebSearchOn, retryWithWebSearch],
  );
  const isSearchingWeb =
    webSearchOn &&
    isLoading &&
    messages.length > 0 &&
    messages[messages.length - 1]?.role === Role.User;

  const loadingStatus = useRotatingChatStatus(
    isLoading,
    isThinking,
    t,
    isSearchingWeb,
  );
  const { isListening, onSpeechToggle } = useChatComposerSpeech(
    setQuery,
    t,
    locale,
    { openaiKey: apiKeys.openai },
  );
  const handleCopy = useChatComposerClipboard();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [showScrollButton, setShowScrollButton] = useState(false);

  const messagesLengthRef = useRef<number>(messages.length);
  useEffect(() => {
    messagesLengthRef.current = messages.length;
  }, [messages.length]);

  const scrollRafRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior,
      });
      return;
    }

    messagesEndRef.current?.scrollIntoView({ behavior });
  }, []);

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;

    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;

      const container = scrollContainerRef.current;
      if (!container) return;

      const { scrollTop, scrollHeight, clientHeight } = container;
      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
      const isBottom = distanceFromBottom < 100;

      const hasMessages = messagesLengthRef.current > 0;
      const next = !isBottom && hasMessages;

      setShowScrollButton((prev) => (prev === next ? prev : next));
    });
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container) {
      container.addEventListener("scroll", handleScroll, { passive: true });
      return () => container.removeEventListener("scroll", handleScroll);
    }
  }, [handleScroll]);

  const isEmptyChat = messages.length === 0;

  useEffect(() => {
    if (isEmptyChat) return;
    scrollToBottom("auto");
  }, [messages.length, isEmptyChat, scrollToBottom]);

  useEffect(() => {
    if (isEmptyChat) return;
    const id = window.requestAnimationFrame(() => {
      textareaRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [isEmptyChat]);

  useGlobalKeyPress({
    inputRef: textareaRef,
    onKeyPress: (key: string) => setQuery((prev) => prev + key),
    disabled: isLoading,
    loading: isLoading,
  });

  const promptQueue = usePromptQueue(isLoading, (item) =>
    handleSend(item.prompt, item.attachments, undefined, isThinking),
  );

  const handleCreateChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) {
      promptQueue.enqueue(query, attachments);
      setQuery("");
      setAttachments([]);
      return;
    }
    handleSend(undefined, undefined, undefined, isThinking);
  };

  const chatInputProps = {
    query,
    setQuery,
    textareaRef,
    onSubmit: handleCreateChat,
    isLoading,
    onStop: stopHelpers.stop,
    onSendWhileLoading: (
      prompt: string,
      queuedAttachments: ChatAttachment[],
    ) => {
      void handleSend(prompt, queuedAttachments, undefined, isThinking, true);
    },
    attachments,
    setAttachments,
    isListening,
    onSpeechToggle,
    isThinking,
    onThinkingChange: setIsThinking,
    webSearchEnabled: webSearchOn,
    onWebSearchChange: setWebSearchOn,
    model,
    onModelChange: setModel,
    modelStorageKey: storageKey,
    showModelSelector: true as const,
    placeholder: isListening
      ? t("composer.placeholder.listening")
      : isEmptyChat
        ? t("composer.placeholder")
        : t("composer.placeholder.followup"),
  };

  return (
    <PageShell
      className={cn(
        "relative h-full min-h-0 w-full flex-col bg-background",
        className,
      )}
    >
      {isEmptyChat ? (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-y-auto overscroll-contain px-3 pb-[max(1.5rem,10vh)] pt-[max(1rem,env(safe-area-inset-top))] sm:px-4">
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="w-full max-w-3xl"
          >
            <p className="chat-welcome-line mx-auto mb-5 max-w-xl text-balance px-2 text-center sm:mb-6">
              {t("chat.welcome.greeting")}
            </p>

            <ChatComposerHost
              {...chatInputProps}
              variant="hero"
              className="w-full"
            />
          </motion.div>
        </div>
      ) : (
        <>
          <ChatThreadViewport scrollRef={scrollContainerRef} variant="thread">
            <div className="flex flex-col gap-1">
              <ChatThread
                messages={messages}
                onCopy={handleCopy}
                onModelSelect={setModel}
                isLoading={isLoading}
                loadingStatus={loadingStatus}
                endRef={messagesEndRef}
                onRetryWithWebSearch={handleRetryWithWebSearch}
                onConfirmWebSearchPrompt={confirmWebSearchPrompt}
                onConfirmThinkingPrompt={confirmThinkingPrompt}
              />
            </div>
          </ChatThreadViewport>

          <AnimatePresence>
            {showScrollButton && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute bottom-[calc(7.5rem+env(safe-area-inset-bottom,0px))] right-3 z-20 rounded-full bg-primary p-2 text-primary-foreground shadow-lg transition-colors hover:bg-primary/90 sm:bottom-28 sm:right-6"
                onClick={() => scrollToBottom()}
              >
                <ArrowDownIcon className="size-5" />
              </motion.button>
            )}
          </AnimatePresence>

          <ChatComposerHost
            {...chatInputProps}
            variant="thread"
            onQueue={promptQueue.enqueue}
            queuedPrompts={promptQueue.queue}
            onRemoveQueuedPrompt={promptQueue.remove}
            onSendQueuedPromptNow={(item) => {
              promptQueue.remove(item.id);
              void handleSend(
                item.prompt,
                item.attachments,
                undefined,
                isThinking,
                true,
              );
            }}
            className="shrink-0"
          />
        </>
      )}
    </PageShell>
  );
}
