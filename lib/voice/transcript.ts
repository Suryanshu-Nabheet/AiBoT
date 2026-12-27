/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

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

/** Strip Markdown syntax before passing text to SpeechSynthesis. */
export function cleanVoiceSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~#>]/g, "")
    .replace(/\n+/g, ". ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Pick the highest-quality local SpeechSynthesis voice for the requested locale. */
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

  const preferredNames = isHindi
    ? ["Google हिन्दी", "Lekha", "Neerja"]
    : [
        "Google US English",
        "Samantha",
        "Aria",
        "Ava",
        "Zira",
        "Natural",
        "Enhanced",
      ];

  for (const target of preferredNames) {
    const found = pool.find((v) => v.name.includes(target));
    if (found) return found;
  }

  return (
    pool.find((v) => v.lang.toLowerCase() === (isHindi ? "hi-in" : "en-us")) ??
    pool[0]
  );
}
