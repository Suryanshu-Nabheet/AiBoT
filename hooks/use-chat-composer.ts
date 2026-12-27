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

export type StopSpeechOptions = {
  /**
   * When true (e.g., on message send/queue/unmount), abort immediately and
   * discard any late recognition/Whisper transcript so the cleared input box
   * is never repopulated after sending.
   */
  discard?: boolean;
};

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
  const discardPendingRef = useRef(false);
  const mountedRef = useRef(true);

  const stopMediaTracks = useCallback(() => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
  }, []);

  const resetTranscriptRefs = useCallback(() => {
    baseQueryRef.current = "";
    lastTranscriptRef.current = "";
  }, []);

  const stopSpeech = useCallback(
    (stopOptions?: StopSpeechOptions) => {
      const discard = Boolean(stopOptions?.discard);
      discardPendingRef.current = discard;

      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        if (discard) {
          recognition.onstart = null;
          recognition.onresult = null;
          recognition.onend = null;
          recognition.onerror = null;
          try {
            recognition.abort();
          } catch {
            // Ignore cleanup errors when already stopped.
          }
        } else {
          try {
            recognition.stop();
          } catch {
            // Ignore cleanup errors when already stopped.
          }
        }
      }

      const recorder = mediaRecorderRef.current;
      if (recorder) {
        if (discard) {
          recorder.ondataavailable = null;
          recorder.onerror = null;
          recorder.onstop = null;
          audioChunksRef.current = [];
          mediaRecorderRef.current = null;
        }
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // Ignore cleanup errors when already stopped.
          }
        }
      }

      if (discard || !recorder) {
        stopMediaTracks();
      }

      resetTranscriptRefs();
      if (mountedRef.current) {
        setIsListening(false);
      }
    },
    [resetTranscriptRefs, stopMediaTracks],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopSpeech({ discard: true });
    };
  }, [stopSpeech]);

  const startWhisperRecording = useCallback(
    async (openaiKey: string) => {
      discardPendingRef.current = false;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!mountedRef.current || discardPendingRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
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
        if (event.data.size > 0 && !discardPendingRef.current) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstart = () => {
        if (!mountedRef.current || discardPendingRef.current) return;
        setIsListening(true);
        toast.info(t("toast.speech.listening"));
      };

      recorder.onerror = () => {
        if (mountedRef.current) setIsListening(false);
        stopMediaTracks();
        mediaRecorderRef.current = null;
        audioChunksRef.current = [];
      };

      recorder.onstop = async () => {
        if (mountedRef.current) setIsListening(false);
        stopMediaTracks();
        const shouldDiscard = discardPendingRef.current || !mountedRef.current;
        const blob = new Blob(audioChunksRef.current, {
          type: mimeType || "audio/webm",
        });
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        if (shouldDiscard || blob.size < 256) return;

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
          if (!mountedRef.current || discardPendingRef.current) return;
          const data = (await res.json()) as { text?: string };
          const text = (data.text ?? "").trim();
          if (text) {
            setQuery((prev) => joinTranscriptSegments(prev, text));
          }
        } catch (error) {
          if (discardPendingRef.current) return;
          console.error("Whisper dictation error:", error);
          toast.error("Could not transcribe audio. Please try again.");
        }
      };

      recorder.start();
    },
    [locale, setQuery, stopMediaTracks, t],
  );

  const onSpeechToggle = useCallback(() => {
    if (
      isListening ||
      recognitionRef.current ||
      (mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive")
    ) {
      stopSpeech({ discard: false });
      return;
    }

    discardPendingRef.current = false;

    const openaiKey = options?.openaiKey?.trim();
    if (
      openaiKey &&
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
      typeof MediaRecorder !== "undefined"
    ) {
      void startWhisperRecording(openaiKey).catch(() => {
        if (!discardPendingRef.current) {
          toast.error("Microphone access denied.");
        }
        if (mountedRef.current) setIsListening(false);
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
      if (!mountedRef.current || discardPendingRef.current) {
        try {
          recognition.abort();
        } catch {
          // Ignore abort errors.
        }
        return;
      }
      setIsListening(true);
      toast.info(t("toast.speech.listening"));
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      resetTranscriptRefs();
      if (mountedRef.current) setIsListening(false);
    };

    recognition.onerror = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      resetTranscriptRefs();
      if (mountedRef.current) setIsListening(false);
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      if (!mountedRef.current || discardPendingRef.current) return;
      const { combined } = assembleSpeechTranscript(event.results);
      if (!combined || combined === lastTranscriptRef.current) return;
      lastTranscriptRef.current = combined;
      setQuery(joinTranscriptSegments(baseQueryRef.current, combined));
    };

    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      resetTranscriptRefs();
      if (mountedRef.current) setIsListening(false);
      toast.error(t("toast.speech.unsupported"));
    }
  }, [
    isListening,
    locale,
    options?.openaiKey,
    resetTranscriptRefs,
    setQuery,
    startWhisperRecording,
    stopMediaTracks,
    stopSpeech,
    t,
  ]);

  return { isListening, onSpeechToggle, stopSpeech };
}
