/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  AudioLines,
  Check,
  Copy,
  Loader2,
  MessageSquareText,
  Mic,
  RotateCcw,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/ui/icon-tooltip";
import {
  VoicePoweredOrb,
  type VoiceOrbState,
} from "@/components/ui/voice-powered-orb";
import { PageShell } from "@/components/layout/page-shell";
import { cn } from "@/lib/utils";
import { Message, Role } from "@/lib/types";
import { VOICE_MODEL_STORAGE_KEY } from "@/lib/voice/model";
import {
  assembleSpeechTranscript,
  cleanVoiceSpeechText,
  pickBestSpeechVoice,
} from "@/lib/voice/transcript";
import {
  normalizeSpokenText,
  splitIntoSpokenSentences,
} from "@/lib/voice/spoken-response";
import { useModel } from "@/hooks/use-model";
import { useSettings } from "@/contexts/settings-context";
import { sanitizeCustomKeysForRequest } from "@/lib/chat/sanitize-custom-keys";
import { postOllamaChat } from "@/lib/chat/ollama-url";
import { deltaFromOllamaLine } from "@/lib/chat/stream-delta";
import { VOICE_SYSTEM_PROMPT, composeVoiceSystemPrompt } from "@/lib/prompts";
import { useTranslation } from "@/hooks/use-translation";

type BrowserSpeechConstructor = new () => SpeechRecognition;

function getSpeechRecognitionCtor(): BrowserSpeechConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: BrowserSpeechConstructor;
    webkitSpeechRecognition?: BrowserSpeechConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function VoicePage() {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const [messages, setMessages] = useState<Message[]>([]);
  const [showTranscript, setShowTranscript] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { t, locale } = useTranslation();
  const { apiKeys, ollamaUrl } = useSettings();
  const { modelId } = useModel({
    storageKey: VOICE_MODEL_STORAGE_KEY,
    legacyStorageKey: "agent-voice-model",
  });

  const synthRef = useRef<SpeechSynthesis | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsObjectUrlRef = useRef<string | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const speechTokenRef = useRef(0);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioLevelRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const transcriptRef = useRef("");
  const messagesRef = useRef<Message[]>([]);
  const submittingRef = useRef(false);
  const transcriptScrollRef = useRef<HTMLDivElement>(null);

  const orbState: VoiceOrbState = isProcessing
    ? "thinking"
    : isSpeaking
      ? "speaking"
      : isListening
        ? "listening"
        : "idle";

  const latestAssistantText = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === Role.Assistant) return messages[i].content;
    }
    return "";
  }, [messages]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (!showTranscript) return;
    const container = transcriptScrollRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [showTranscript, messages.length]);

  // Restore saved voice messages after hydration.
  useEffect(() => {
    try {
      const savedMessages = window.sessionStorage.getItem("voice-messages");
      if (!savedMessages) return;
      const parsed: unknown = JSON.parse(savedMessages);
      if (
        Array.isArray(parsed) &&
        parsed.every(
          (message) =>
            message &&
            typeof message === "object" &&
            (message.role === Role.User || message.role === Role.Assistant) &&
            typeof message.content === "string",
        )
      ) {
        setMessages(parsed as Message[]);
      } else {
        window.sessionStorage.removeItem("voice-messages");
      }
    } catch (error) {
      console.warn("Could not restore saved voice messages", error);
    }
  }, []);

  useEffect(() => {
    try {
      if (messages.length === 0) {
        window.sessionStorage.removeItem("voice-messages");
        return;
      }
      window.sessionStorage.setItem("voice-messages", JSON.stringify(messages));
    } catch (error) {
      console.warn("Could not save voice messages", error);
    }
  }, [messages]);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    audioLevelRef.current = 0;
  }, []);

  const startAudioMeter = useCallback((stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      audioContextRef.current = ctx;

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) sum += buffer[i] ?? 0;
        const avg = sum / buffer.length / 255;
        audioLevelRef.current = Math.min(1, avg * 2.8);
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Audio metering is best-effort.
    }
  }, []);

  const stopSpeechPlayback = useCallback(() => {
    speechTokenRef.current += 1;
    ttsAbortRef.current?.abort();
    ttsAbortRef.current = null;
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = "";
      ttsAudioRef.current = null;
    }
    if (ttsObjectUrlRef.current) {
      URL.revokeObjectURL(ttsObjectUrlRef.current);
      ttsObjectUrlRef.current = null;
    }
    activeUtteranceRef.current = null;
    synthRef.current?.cancel();
    stopAudioMeter();
    setIsSpeaking(false);
  }, [stopAudioMeter]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    synthRef.current = window.speechSynthesis ?? null;
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors.
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      stopSpeechPlayback();
    };
  }, [stopSpeechPlayback]);

  const speakWithBrowserVoice = useCallback(
    (cleanText: string, token: number) => {
      const synth = synthRef.current;
      if (!synth) return;

      const chunks = splitIntoSpokenSentences(cleanText);
      if (chunks.length === 0) return;

      const playQueue = () => {
        if (speechTokenRef.current !== token) return;
        const chosen = pickBestSpeechVoice(synth.getVoices(), locale);
        let index = 0;

        const playNext = () => {
          if (speechTokenRef.current !== token) return;
          if (index >= chunks.length) {
            activeUtteranceRef.current = null;
            setIsSpeaking(false);
            return;
          }
          const utterance = new SpeechSynthesisUtterance(chunks[index]);
          utterance.lang =
            chosen?.lang || (locale === "hi" ? "hi-IN" : "en-GB");
          // Calm, poised, warm Jarvis-like pacing rather than rushed default TTS.
          utterance.rate = locale === "hi" ? 0.98 : 0.96;
          utterance.pitch = locale === "hi" ? 1.0 : 0.94;
          if (chosen) utterance.voice = chosen;

          activeUtteranceRef.current = utterance;
          utterance.onstart = () => {
            if (speechTokenRef.current === token) setIsSpeaking(true);
          };
          utterance.onend = () => {
            if (speechTokenRef.current !== token) return;
            index += 1;
            playNext();
          };
          utterance.onerror = () => {
            if (speechTokenRef.current !== token) return;
            activeUtteranceRef.current = null;
            setIsSpeaking(false);
          };
          synth.speak(utterance);
        };

        playNext();
      };

      if (synth.getVoices().length > 0) {
        playQueue();
      } else {
        const handleVoices = () => {
          synth.removeEventListener("voiceschanged", handleVoices);
          playQueue();
        };
        synth.addEventListener("voiceschanged", handleVoices);
        playQueue();
      }
    },
    [locale],
  );

  const speakResponse = useCallback(
    async (text: string) => {
      stopSpeechPlayback();
      const token = speechTokenRef.current;
      const cleanText = cleanVoiceSpeechText(text);
      if (!cleanText) return;

      const openaiKey = apiKeys.openai?.trim();
      if (openaiKey) {
        const controller = new AbortController();
        ttsAbortRef.current = controller;
        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: cleanText, locale, openaiKey }),
            signal: controller.signal,
          });
          if (speechTokenRef.current !== token) return;
          if (res.ok) {
            const blob = await res.blob();
            if (speechTokenRef.current !== token) return;
            const url = URL.createObjectURL(blob);
            ttsObjectUrlRef.current = url;
            const audio = new Audio(url);
            audio.crossOrigin = "anonymous";
            ttsAudioRef.current = audio;

            // Feed real output audio waveform into the cloud orb.
            try {
              const AudioCtx =
                window.AudioContext ||
                (
                  window as Window & {
                    webkitAudioContext?: typeof AudioContext;
                  }
                ).webkitAudioContext;
              if (AudioCtx) {
                const ctx = new AudioCtx();
                const src = ctx.createMediaElementSource(audio);
                const analyser = ctx.createAnalyser();
                analyser.fftSize = 256;
                analyser.smoothingTimeConstant = 0.72;
                src.connect(analyser);
                analyser.connect(ctx.destination);
                audioContextRef.current = ctx;

                const buffer = new Uint8Array(analyser.frequencyBinCount);
                const tick = () => {
                  if (speechTokenRef.current !== token) return;
                  analyser.getByteFrequencyData(buffer);
                  let sum = 0;
                  for (let i = 0; i < buffer.length; i += 1) {
                    sum += buffer[i] ?? 0;
                  }
                  const avg = sum / buffer.length / 255;
                  audioLevelRef.current = Math.min(1, avg * 3.0);
                  rafRef.current = window.requestAnimationFrame(tick);
                };
                rafRef.current = window.requestAnimationFrame(tick);
              }
            } catch {
              // Playback still works cleanly without waveform metering.
            }

            audio.onplay = () => {
              if (speechTokenRef.current === token) setIsSpeaking(true);
            };
            audio.onended = () => {
              if (speechTokenRef.current === token) stopSpeechPlayback();
            };
            audio.onerror = () => {
              if (speechTokenRef.current === token) {
                stopSpeechPlayback();
                speakWithBrowserVoice(cleanText, token);
              }
            };
            await audio.play();
            return;
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") return;
          // Fall through cleanly to local browser voice.
        } finally {
          if (ttsAbortRef.current === controller) ttsAbortRef.current = null;
        }
      }

      if (speechTokenRef.current === token) {
        speakWithBrowserVoice(cleanText, token);
      }
    },
    [apiKeys.openai, locale, speakWithBrowserVoice, stopSpeechPlayback],
  );

  const processUserMessage = useCallback(
    async (rawText: string) => {
      const normalizedText = rawText.trim();
      if (!normalizedText || submittingRef.current) return;
      submittingRef.current = true;
      setIsProcessing(true);
      setLiveTranscript("");
      transcriptRef.current = "";

      const userMsg: Message = {
        id: `voice-user-${Date.now()}`,
        role: Role.User,
        content: normalizedText,
      };
      const conversation = [...messagesRef.current, userMsg].slice(-30);
      setMessages((prev) => [...prev, userMsg]);

      try {
        let aiResponse = "";

        if (modelId.startsWith("ollama/")) {
          const ollamaModel = modelId.replace("ollama/", "");
          const systemPrompt = composeVoiceSystemPrompt(
            VOICE_SYSTEM_PROMPT,
            { id: modelId, name: ollamaModel },
            undefined,
            {
              userQuery: normalizedText,
              locale: locale === "hi" ? "hi" : "en",
            },
          );
          const res = await postOllamaChat(ollamaUrl, {
            model: ollamaModel,
            messages: [
              { role: "system", content: systemPrompt },
              ...conversation.map((m) => ({
                role: m.role,
                content: m.content,
              })),
            ],
            stream: true,
            think: false,
            options: { num_ctx: 8_192, num_predict: 650 },
          });
          if (!res.ok || !res.body) {
            throw new Error("Local Ollama voice request failed.");
          }
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (true) {
            const { done, value } = await reader.read();
            buffer += decoder.decode(value, { stream: !done });
            const lines = buffer.split("\n");
            buffer = done ? "" : (lines.pop() ?? "");
            for (const line of lines) {
              const delta = deltaFromOllamaLine(line);
              if (delta) aiResponse += delta;
            }
            if (done) break;
          }
          const tail = deltaFromOllamaLine(buffer);
          if (tail) aiResponse += tail;
          aiResponse = normalizeSpokenText(aiResponse) || aiResponse.trim();
        } else {
          const res = await fetch("/api/voice", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: conversation.map((m) => ({
                role: m.role,
                content: m.content,
              })),
              model: modelId,
              locale,
              customKeys: sanitizeCustomKeysForRequest(apiKeys),
            }),
          });
          if (!res.ok) {
            let detail = "Failed to get response";
            try {
              const err = await res.json();
              detail =
                (typeof err?.message === "string" && err.message) || detail;
            } catch {
              /* ignore */
            }
            throw new Error(detail);
          }
          const data = (await res.json()) as { content?: string };
          aiResponse = (data.content ?? "").trim();
        }

        if (!aiResponse) {
          throw new Error("The voice service returned an empty response.");
        }

        const aiMsg: Message = {
          id: `voice-ai-${Date.now()}`,
          role: Role.Assistant,
          content: aiResponse,
        };
        setMessages((prev) => [...prev, aiMsg]);
        void speakResponse(aiResponse);
      } catch (error) {
        console.error("Voice mode error:", error);
        toast.error(
          error instanceof Error ? error.message : "Failed to get response.",
        );
      } finally {
        setIsProcessing(false);
        submittingRef.current = false;
      }
    },
    [apiKeys, locale, modelId, ollamaUrl, speakResponse],
  );

  const startListening = useCallback(async () => {
    if (isSpeaking || synthRef.current?.speaking || ttsAudioRef.current) {
      stopSpeechPlayback();
    }

    transcriptRef.current = "";
    setLiveTranscript("");

    const openaiKey = apiKeys.openai?.trim();
    if (
      openaiKey &&
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;
        startAudioMeter(stream);
        audioChunksRef.current = [];

        const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/webm")
            ? "audio/webm"
            : "";
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) audioChunksRef.current.push(event.data);
        };

        recorder.onstart = () => setIsListening(true);
        recorder.onerror = () => {
          setIsListening(false);
          stopAudioMeter();
          mediaRecorderRef.current = null;
          toast.error("Recording error. Please try again.");
        };

        recorder.onstop = async () => {
          setIsListening(false);
          stopAudioMeter();
          const blob = new Blob(audioChunksRef.current, {
            type: mimeType || "audio/webm",
          });
          audioChunksRef.current = [];
          mediaRecorderRef.current = null;
          if (blob.size < 256) return;

          setIsProcessing(true);
          try {
            const formData = new FormData();
            formData.append("audio", blob, "voice.webm");
            formData.append("openaiKey", openaiKey);
            formData.append("language", locale === "hi" ? "hi" : "en");

            const res = await fetch("/api/transcribe", {
              method: "POST",
              body: formData,
            });
            if (!res.ok) throw new Error("Whisper transcription failed");
            const data = (await res.json()) as { text?: string };
            const text = (data.text ?? "").trim();
            setIsProcessing(false);
            if (text) {
              void processUserMessage(text);
            } else {
              toast.message("Didn't catch that. Try speaking again.");
            }
          } catch (error) {
            setIsProcessing(false);
            console.error("Whisper transcription error:", error);
            toast.error("Could not transcribe audio. Please try again.");
          }
        };

        recorder.start();
        return;
      } catch {
        stopAudioMeter();
        toast.error("Microphone access denied.");
        return;
      }
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      toast.error("Browser doesn't support speech recognition.");
      return;
    }

    try {
      if (typeof navigator.mediaDevices?.getUserMedia === "function") {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;
        startAudioMeter(stream);
      }
    } catch {
      toast.error("Microphone access denied.");
      return;
    }

    const recognition = new SpeechCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = locale === "hi" ? "hi-IN" : "en-US";
    recognitionRef.current = recognition;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const { combined } = assembleSpeechTranscript(event.results);
      transcriptRef.current = combined;
      setLiveTranscript(combined);
    };
    recognition.onerror = () => {
      setIsListening(false);
      stopAudioMeter();
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      setIsListening(false);
      stopAudioMeter();
      recognitionRef.current = null;
      const finalText = transcriptRef.current.trim();
      if (finalText) {
        void processUserMessage(finalText);
      }
    };
    recognition.start();
  }, [
    apiKeys.openai,
    isSpeaking,
    locale,
    processUserMessage,
    startAudioMeter,
    stopAudioMeter,
    stopSpeechPlayback,
  ]);

  const stopActiveVoice = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    stopSpeechPlayback();
  }, [stopSpeechPlayback]);

  const handlePrimaryToggle = useCallback(() => {
    if (isProcessing) return;
    if (isListening || isSpeaking) {
      stopActiveVoice();
      return;
    }
    void startListening();
  }, [isListening, isProcessing, isSpeaking, startListening, stopActiveVoice]);

  const handleClearSession = useCallback(() => {
    stopActiveVoice();
    setMessages([]);
    setLiveTranscript("");
    transcriptRef.current = "";
  }, [stopActiveVoice]);

  const handleCopyMessage = useCallback(async (id: string, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (showTranscript) {
          setShowTranscript(false);
          return;
        }
        if (isListening || isSpeaking) {
          stopActiveVoice();
        }
        return;
      }

      if (event.code !== "Space") return;
      const target = event.target as HTMLElement | null;
      const isInteractive =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "BUTTON" ||
        target?.isContentEditable;
      if (isInteractive || showTranscript) return;
      event.preventDefault();
      handlePrimaryToggle();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handlePrimaryToggle,
    isListening,
    isSpeaking,
    showTranscript,
    stopActiveVoice,
  ]);

  const statusLabel =
    orbState === "listening"
      ? t("voice.listening")
      : orbState === "thinking"
        ? "Thinking…"
        : orbState === "speaking"
          ? t("voice.speaking")
          : t("voice.clickToSpeak");

  const captionText =
    orbState === "listening"
      ? liveTranscript
      : orbState === "speaking"
        ? latestAssistantText
        : "";

  return (
    <PageShell className="relative overflow-hidden bg-background font-sans text-foreground">
      {/* Subtle atmospheric backdrop */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 transition-opacity duration-700",
          "bg-[radial-gradient(circle_at_50%_46%,rgba(56,189,248,0.08)_0%,transparent_58%)]",
          "dark:bg-[radial-gradient(circle_at_50%_46%,rgba(56,189,248,0.12)_0%,transparent_58%)]",
          orbState !== "idle" && "opacity-100",
        )}
      />

      {/* Minimal floating top bar */}
      <div className="relative z-20 flex w-full shrink-0 items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-sky-500/10 text-sky-600 dark:bg-sky-400/12 dark:text-sky-400">
            <AudioLines className="size-4" strokeWidth={2} />
          </span>
          <h1 className="text-[15px] font-semibold tracking-tight text-foreground">
            {t("models.voice")}
          </h1>
        </div>

        <div className="flex items-center gap-1.5">
          {messages.length > 0 && (
            <IconTooltip label="New voice chat" side="bottom" align="end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleClearSession}
                aria-label="New voice chat"
                className="size-9 rounded-full text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
              >
                <RotateCcw className="size-4" />
              </Button>
            </IconTooltip>
          )}
        </div>
      </div>

      {/* Continuous center-stage living orb */}
      <div className="relative z-10 flex min-h-0 w-full flex-1 flex-col items-center justify-center px-6">
        <VoicePoweredOrb
          state={orbState}
          audioLevelRef={audioLevelRef}
          isDark={resolvedTheme !== "light"}
          onClick={handlePrimaryToggle}
          ariaLabel={
            isListening
              ? t("voice.aria.stop")
              : isSpeaking
                ? t("composer.stopSpeaking")
                : t("voice.aria.start")
          }
          className="w-[min(66vw,290px)] sm:w-[310px]"
        />

        {/* Fixed-height status + live caption area so the orb never jumps */}
        <div className="mt-5 flex min-h-[5.5rem] w-full max-w-lg flex-col items-center gap-2 text-center sm:mt-7">
          <p
            className={cn(
              "text-sm font-medium tracking-tight transition-colors duration-300",
              orbState === "thinking"
                ? "animate-pulse text-sky-600 dark:text-sky-300"
                : orbState === "listening"
                  ? "text-sky-700 dark:text-sky-300"
                  : orbState === "speaking"
                    ? "text-blue-700 dark:text-sky-300"
                    : "text-muted-foreground",
            )}
          >
            {statusLabel}
          </p>

          <AnimatePresence mode="wait">
            {captionText ? (
              <motion.p
                key={orbState}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="line-clamp-3 max-w-md text-balance text-sm leading-relaxed text-foreground/80"
              >
                {captionText}
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>
      </div>

      {/* Floating bottom control dock */}
      <div className="relative z-20 flex w-full shrink-0 items-center justify-center gap-5 px-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-4 sm:gap-7 sm:pb-10">
        <IconTooltip label={t("voice.toggleTranscript")} side="top">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setShowTranscript((v) => !v)}
            aria-label={t("voice.toggleTranscript")}
            className={cn(
              "relative size-12 rounded-full border border-border/70 bg-muted/60 text-foreground/80 transition-colors hover:bg-muted hover:text-foreground active:scale-95 dark:border-white/[0.1] dark:bg-white/[0.06] dark:hover:bg-white/[0.12]",
              showTranscript &&
                "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:border-sky-400/40 dark:bg-sky-400/15 dark:text-sky-300",
            )}
          >
            <MessageSquareText className="size-5" strokeWidth={1.85} />
            {messages.length > 0 && !showTranscript && (
              <span
                aria-hidden
                className="absolute right-2.5 top-2.5 size-1.5 rounded-full bg-sky-500"
              />
            )}
          </Button>
        </IconTooltip>

        <IconTooltip
          label={
            isProcessing
              ? "Thinking…"
              : isListening
                ? t("voice.aria.stop")
                : isSpeaking
                  ? t("composer.stopSpeaking")
                  : t("voice.aria.start")
          }
          side="top"
        >
          <button
            type="button"
            onClick={handlePrimaryToggle}
            disabled={isProcessing}
            aria-label={
              isListening
                ? t("voice.aria.stop")
                : isSpeaking
                  ? t("composer.stopSpeaking")
                  : t("voice.aria.start")
            }
            className={cn(
              "flex size-16 cursor-pointer items-center justify-center rounded-full shadow-lg transition-all duration-200 active:scale-95 disabled:cursor-wait disabled:opacity-80",
              isListening
                ? "bg-foreground text-background ring-4 ring-sky-500/25 hover:opacity-90"
                : isSpeaking
                  ? "bg-foreground text-background ring-4 ring-blue-500/25 hover:opacity-90"
                  : isProcessing
                    ? "bg-muted text-muted-foreground"
                    : "bg-sky-500 text-white hover:bg-sky-600",
            )}
          >
            {isProcessing ? (
              <Loader2 className="size-6 animate-spin" strokeWidth={2} />
            ) : isListening || isSpeaking ? (
              <Square className="size-5 fill-current" />
            ) : (
              <Mic className="size-6" strokeWidth={2} />
            )}
          </button>
        </IconTooltip>

        <IconTooltip label="Exit voice mode" side="top">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              stopActiveVoice();
              router.push("/");
            }}
            aria-label="Exit voice mode"
            className="size-12 rounded-full border border-border/70 bg-muted/60 text-foreground/80 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-500 active:scale-95 dark:border-white/[0.1] dark:bg-white/[0.06] dark:hover:bg-red-500/15 dark:hover:text-red-400"
          >
            <X className="size-5" strokeWidth={2} />
          </Button>
        </IconTooltip>
      </div>

      {/* Smooth zero-jitter slide-over transcript drawer */}
      <AnimatePresence>
        {showTranscript && (
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-0 right-0 z-[60] flex w-full max-w-full transform-gpu flex-col border-l border-border/60 bg-background shadow-2xl will-change-transform md:w-[min(390px,100vw)]"
          >
            <div className="flex items-center justify-between border-b border-border/50 px-4 py-3.5">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  {t("voice.transcript")}
                </h2>
                {messages.length > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {messages.length}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <IconTooltip label="Clear transcript" side="bottom">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={handleClearSession}
                      aria-label="Clear transcript"
                      className="size-8 rounded-full text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </IconTooltip>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowTranscript(false)}
                  aria-label="Close transcript"
                  className="size-8 rounded-full"
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            <div
              ref={transcriptScrollRef}
              className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            >
              {messages.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  Start speaking to see the transcript here.
                </p>
              ) : (
                messages.map((msg, index) => {
                  const isUser = msg.role === Role.User;
                  const msgKey = msg.id ?? `voice-msg-${index}`;
                  return (
                    <div
                      key={msgKey}
                      className={cn(
                        "group relative flex flex-col gap-1 rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                        isUser
                          ? "ml-8 bg-muted text-foreground"
                          : "mr-6 border border-border/50 bg-card text-foreground",
                      )}
                    >
                      <p className="whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      {!isUser && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyMessage(msgKey, msg.content)
                          }
                          aria-label={t("chat.message.copy")}
                          className="mt-0.5 inline-flex w-fit items-center gap-1 text-[11px] text-muted-foreground opacity-70 transition-opacity hover:text-foreground hover:opacity-100"
                        >
                          {copiedId === msgKey ? (
                            <Check className="size-3" />
                          ) : (
                            <Copy className="size-3" />
                          )}
                          <span>{copiedId === msgKey ? "Copied" : "Copy"}</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </PageShell>
  );
}
