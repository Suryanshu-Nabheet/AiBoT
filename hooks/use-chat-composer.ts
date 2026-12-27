"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { toast } from "sonner";
import type { TranslationKey } from "@/lib/i18n";
import {
  assembleSpeechTranscript,
  joinTranscriptSegments,
} from "@/lib/voice/transcript";

type Translate = (
  key: TranslationKey,
  vars?: Record<string, string | number>,
) => string;

type BrowserSpeechConstructor = new () => SpeechRecognition;

function getSpeechRecognitionCtor(): BrowserSpeechConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: BrowserSpeechConstructor;
    webkitSpeechRecognition?: BrowserSpeechConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useChatComposerClipboard() {
  return useCallback(async (content: string) => {
    await navigator.clipboard.writeText(content);
  }, []);
}

export function useChatComposerSpeech(
  setQuery: Dispatch<SetStateAction<string>>,
  t: Translate,
  locale: string,
  options?: { openaiKey?: string },
) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const baseQueryRef = useRef<string>("");
  const lastTranscriptRef = useRef<string>("");

  const stopMediaTracks = useCallback(() => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  }, []);

  useEffect(() => {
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
      stopMediaTracks();
    };
  }, [stopMediaTracks]);

  const startWhisperRecording = useCallback(
    async (openaiKey: string) => {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;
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

      recorder.onstart = () => {
        setIsListening(true);
        toast.info(t("toast.speech.listening"));
      };

      recorder.onerror = () => {
        setIsListening(false);
        stopMediaTracks();
        mediaRecorderRef.current = null;
      };

      recorder.onstop = async () => {
        setIsListening(false);
        stopMediaTracks();
        const blob = new Blob(audioChunksRef.current, {
          type: mimeType || "audio/webm",
        });
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        if (blob.size < 256) return;

        try {
          const formData = new FormData();
          formData.append("audio", blob, "dictation.webm");
          formData.append("openaiKey", openaiKey);
          formData.append("language", locale === "hi" ? "hi" : "en");

          const res = await fetch("/api/transcribe", {
            method: "POST",
            body: formData,
          });
          if (!res.ok) {
            throw new Error("Whisper transcription failed");
          }
          const data = (await res.json()) as { text?: string };
          const text = (data.text ?? "").trim();
          if (text) {
            setQuery((prev) => joinTranscriptSegments(prev, text));
          }
        } catch (error) {
          console.error("Whisper dictation error:", error);
          toast.error("Could not transcribe audio. Please try again.");
        }
      };

      recorder.start();
    },
    [locale, setQuery, stopMediaTracks, t],
  );

  const onSpeechToggle = useCallback(() => {
    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      }
      setIsListening(false);
      return;
    }

    const openaiKey = options?.openaiKey?.trim();
    if (
      openaiKey &&
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
      typeof MediaRecorder !== "undefined"
    ) {
      void startWhisperRecording(openaiKey).catch(() => {
        toast.error("Microphone access denied.");
        setIsListening(false);
        stopMediaTracks();
      });
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      toast.error(t("toast.speech.unsupported"));
      return;
    }

    const recognition = new SpeechCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = locale === "hi" ? "hi-IN" : "en-US";
    baseQueryRef.current = "";
    lastTranscriptRef.current = "";
    setQuery((prev) => {
      baseQueryRef.current = prev.trim();
      return prev;
    });

    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
      toast.info(t("toast.speech.listening"));
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      baseQueryRef.current = "";
      lastTranscriptRef.current = "";
    };

    recognition.onerror = () => {
      setIsListening(false);
      recognitionRef.current = null;
      baseQueryRef.current = "";
      lastTranscriptRef.current = "";
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const { combined } = assembleSpeechTranscript(event.results);
      if (!combined || combined === lastTranscriptRef.current) return;
      lastTranscriptRef.current = combined;
      setQuery(joinTranscriptSegments(baseQueryRef.current, combined));
    };

    recognition.start();
  }, [
    isListening,
    locale,
    options?.openaiKey,
    setQuery,
    startWhisperRecording,
    stopMediaTracks,
    t,
  ]);

  return { isListening, onSpeechToggle };
}
