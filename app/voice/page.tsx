/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { TextT, X, SpeakerHigh } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Message, Role } from "@/lib/types";
import { motion, AnimatePresence } from "framer-motion";
import { AIVoiceInput } from "@/components/ui/ai-voice-input";
import AITextLoading from "@/components/ui/ai-text-loading";
import AIVoiceOutput from "@/components/ui/ai-voice-output";
import { PageShell } from "@/components/layout/page-shell";
import { VOICE_MODEL_STORAGE_KEY } from "@/lib/voice/model";
import {
  assembleSpeechTranscript,
  cleanVoiceSpeechText,
  pickBestSpeechVoice,
} from "@/lib/voice/transcript";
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
  const [messages, setMessages] = useState<Message[]>([]);
  const [showTranscript, setShowTranscript] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);

  const { t, locale } = useTranslation();
  const { apiKeys, ollamaUrl } = useSettings();
  const { modelId } = useModel({
    storageKey: VOICE_MODEL_STORAGE_KEY,
    legacyStorageKey: "agent-voice-model",
  });

  const hasWhisperKey = Boolean(apiKeys.openai?.trim());
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const transcriptRef = useRef("");
  const messagesRef = useRef<Message[]>([]);
  const submittingRef = useRef(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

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
    if (messages.length === 0) return;
    try {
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
    setAudioLevel(0);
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
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);
      audioContextRef.current = ctx;

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i += 1) sum += buffer[i] ?? 0;
        const avg = sum / buffer.length / 255;
        setAudioLevel(Math.min(1, avg * 2.4));
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Equalizer metering is best-effort.
    }
  }, []);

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
      stopAudioMeter();
      synthRef.current?.cancel();
    };
  }, [stopAudioMeter]);

  const speakResponse = useCallback(
    (text: string) => {
      const synth = synthRef.current;
      if (!synth) return;
      synth.cancel();

      const cleanText = cleanVoiceSpeechText(text);
      if (!cleanText) return;

      const speakWithVoices = () => {
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = locale === "hi" ? "hi-IN" : "en-US";
        utterance.rate = 1.0;
        utterance.pitch = 1.0;

        const chosen = pickBestSpeechVoice(synth.getVoices(), locale);
        if (chosen) utterance.voice = chosen;

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        synth.speak(utterance);
      };

      if (synth.getVoices().length > 0) {
        speakWithVoices();
      } else {
        const handleVoices = () => {
          synth.removeEventListener("voiceschanged", handleVoices);
          speakWithVoices();
        };
        synth.addEventListener("voiceschanged", handleVoices);
        speakWithVoices();
      }
    },
    [locale],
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
          const systemPrompt = composeVoiceSystemPrompt(VOICE_SYSTEM_PROMPT, {
            id: modelId,
            name: ollamaModel,
          });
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
            options: { num_ctx: 8_192, num_predict: 1_024 },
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
          aiResponse = aiResponse.trim();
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
        speakResponse(aiResponse);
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
    [apiKeys, modelId, ollamaUrl, speakResponse],
  );

  const startListening = useCallback(async () => {
    if (synthRef.current?.speaking) {
      synthRef.current.cancel();
      setIsSpeaking(false);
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
    locale,
    processUserMessage,
    startAudioMeter,
    stopAudioMeter,
  ]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    if (isSpeaking || synthRef.current?.speaking) {
      synthRef.current?.cancel();
      setIsSpeaking(false);
    }
  }, [isSpeaking]);

  return (
    <PageShell className="relative bg-background font-sans text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/[0.06] via-background to-background" />

      <div className="relative z-50 flex w-full shrink-0 items-start justify-between gap-3 p-4 sm:p-6">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            <SpeakerHigh className="size-6 text-primary" weight="bold" />
            <span>
              Ai <span className="text-primary">{t("models.voice")}</span>
            </span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "rounded-full transition-colors",
              showTranscript ? "bg-primary/10 text-primary" : "hover:bg-muted",
            )}
            onClick={() => setShowTranscript((v) => !v)}
            title={t("voice.toggleTranscript")}
            aria-label={t("voice.toggleTranscript")}
          >
            <TextT className="size-5" />
          </Button>
        </div>
      </div>

      <div className="relative z-10 flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-10">
        <div className="flex min-h-[220px] w-full max-w-xl items-center justify-center sm:min-h-[320px]">
          <AnimatePresence mode="wait">
            {isProcessing ? (
              <motion.div
                key="processing"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.25 }}
                className="w-full"
              >
                <AITextLoading
                  texts={["Transcribing...", "Thinking...", "Responding..."]}
                  interval={1800}
                />
              </motion.div>
            ) : isSpeaking ? (
              <motion.div
                key="speaking"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.25 }}
                className="w-full"
              >
                <AIVoiceOutput isSpeaking={isSpeaking} onStop={stopListening} />
              </motion.div>
            ) : (
              <motion.div
                key="listening"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.25 }}
                className="w-full"
              >
                <AIVoiceInput
                  onStart={() => void startListening()}
                  onStop={stopListening}
                  isListening={isListening}
                  isProcessing={false}
                  isSpeaking={isSpeaking}
                  audioLevel={audioLevel}
                  liveTranscript={liveTranscript}
                  engineLabel={
                    hasWhisperKey
                      ? "Whisper HD (OpenAI)"
                      : "Live Speech Recognition"
                  }
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {showTranscript && (
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="absolute inset-y-0 right-0 z-[60] flex w-full max-w-full flex-col border-l border-border bg-background/95 shadow-2xl backdrop-blur-xl md:w-[min(400px,100vw)]"
          >
            <div className="flex items-center justify-between border-b border-border p-4">
              <h3 className="text-lg font-semibold text-foreground">
                {t("voice.transcript")}
              </h3>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowTranscript(false)}
              >
                <X className="size-5" />
              </Button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1 rounded-xl border p-3 text-sm",
                    msg.role === Role.User
                      ? "ml-4 border-primary/20 bg-primary/10 text-foreground sm:ml-8"
                      : "mr-4 border-border bg-card text-foreground sm:mr-8",
                  )}
                >
                  <span className="text-[10px] font-bold uppercase opacity-60">
                    {msg.role}
                  </span>
                  <p className="leading-relaxed">{msg.content}</p>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </PageShell>
  );
}
