/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { normalizeSpokenText } from "@/lib/voice/spoken-response";

export type SpeechResultLike = {
  isFinal?: boolean;
  0?: { transcript?: string };
};

/**
 * Deterministically assemble a single clean transcript from a browser
 * SpeechRecognitionResultList, eliminating duplicate cumulative results
 * (e.g. "Who Who is Who is Sur Who is Sury").
 */
export function assembleSpeechTranscript(
  results: ArrayLike<SpeechResultLike>,
): { finalText: string; interimText: string; combined: string } {
  const finalParts: string[] = [];
  const interimParts: string[] = [];

  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    const chunk = (result?.[0]?.transcript ?? "").replace(/\s+/g, " ").trim();
    if (!chunk) continue;

    if (result?.isFinal) {
      finalParts.push(chunk);
    } else {
      interimParts.push(chunk);
    }
  }

  const finalText = dedupeAdjacentOverlap(finalParts);
  const interimText = dedupeAdjacentOverlap(interimParts);
  const combined = joinTranscriptSegments(finalText, interimText);

  return { finalText, interimText, combined };
}

/** Merge two transcript segments without duplicating overlapping words. */
export function joinTranscriptSegments(base: string, addition: string): string {
  const left = base.trim();
  const right = addition.trim();
  if (!left) return right;
  if (!right) return left;

  const leftLower = left.toLowerCase();
  const rightLower = right.toLowerCase();
  if (rightLower.startsWith(leftLower)) return right;
  if (leftLower.endsWith(rightLower)) return left;

  const leftWords = left.split(/\s+/);
  const rightWords = right.split(/\s+/);
  const maxOverlap = Math.min(leftWords.length, rightWords.length, 12);
  for (let size = maxOverlap; size > 0; size -= 1) {
    const leftTail = leftWords.slice(-size).join(" ").toLowerCase();
    const rightHead = rightWords.slice(0, size).join(" ").toLowerCase();
    if (leftTail === rightHead) {
      const rest = rightWords.slice(size).join(" ");
      return rest ? `${left} ${rest}` : left;
    }
  }

  return `${left} ${right}`;
}

function dedupeAdjacentOverlap(parts: string[]): string {
  let acc = "";
  for (const part of parts) {
    acc = joinTranscriptSegments(acc, part);
  }
  return acc;
}

/** Strip Markdown, LaTeX, links, and symbols before passing text to SpeechSynthesis. */
export function cleanVoiceSpeechText(raw: string): string {
  return normalizeSpokenText(raw);
}

/**
 * Pick the warmest, crispest SpeechSynthesis voice available with zero API keys.
 * For English, strictly prioritizes original Marvel Jarvis-style British male
 * voices (en-GB), followed by natural US English voices — never Indian-accent
 * English voices.
 */
export function pickBestSpeechVoice(
  voices: SpeechSynthesisVoice[],
  locale: string,
): SpeechSynthesisVoice | undefined {
  const isHindi = locale === "hi";
  const langPrefix = isHindi ? "hi" : "en";
  const matching = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(langPrefix),
  );
  const pool = matching.length > 0 ? matching : voices;

  // Exclude Indian-accent English voices when speaking English.
  const englishPool = isHindi
    ? pool
    : pool.filter((v) => !v.lang.toLowerCase().startsWith("en-in"));
  const candidatePool = englishPool.length > 0 ? englishPool : pool;

  const preferredNames = isHindi
    ? [
        "Microsoft Madhur Online (Natural)",
        "Google हिन्दी",
        "Microsoft Swara Online (Natural)",
        "Lekha",
        "Neerja",
      ]
    : [
        // Original Marvel Jarvis-style refined British male voices
        "Daniel (Premium)",
        "Daniel (Enhanced)",
        "Oliver (Premium)",
        "Oliver (Enhanced)",
        "Arthur (Premium)",
        "Arthur (Enhanced)",
        "Malcolm (Enhanced)",
        "Microsoft Ryan Online (Natural)",
        "Google UK English Male",
        "Daniel",
        "Oliver",
        "Arthur",
        "Microsoft George",
        "Libby",
        // Natural neutral/US fallback voices
        "Microsoft Guy Online (Natural)",
        "Google US English",
        "Samantha (Enhanced)",
        "Samantha",
        "Aria",
        "Ava",
        "Natural",
        "Enhanced",
      ];

  const matchesVoiceName = (voiceName: string, target: string): boolean => {
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(
      voiceName,
    );
  };

  for (const target of preferredNames) {
    const found = candidatePool.find((v) => matchesVoiceName(v.name, target));
    if (found) return found;
  }

  return (
    candidatePool.find(
      (v) => v.lang.toLowerCase() === (isHindi ? "hi-in" : "en-gb"),
    ) ??
    candidatePool.find(
      (v) => v.lang.toLowerCase() === (isHindi ? "hi-in" : "en-us"),
    ) ??
    candidatePool[0]
  );
}
