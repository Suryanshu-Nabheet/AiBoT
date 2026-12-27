/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import {
  THINKING_ANSWER_ADDON,
  THINKING_NOTES_ROLE,
  type ThinkingStage,
} from "@/lib/chat/thinking-mode";
import { localeReplyDirective, type Locale } from "@/lib/i18n";
import {
  composeSystemPromptWithIdentity,
  resolveModelLabel,
  type ModelRef,
} from "@/lib/prompts/identity";
import { DOCUMENT_WORK_INSTRUCTION } from "@/lib/chat/document-work";

export {
  composeSystemPromptWithIdentity,
  formatModelIdentityLine,
  resolveModelLabel,
  resolveProviderLabel,
  type ModelRef,
} from "@/lib/prompts/identity";

export { VOICE_SYSTEM_PROMPT } from "@/lib/prompts/voice";

/**
 * Shared stack for chat and Voice requests:
 * Platform → Active model → Role → optional addons → locale
 */

/** AiBoT platform — attribution belongs here, not on the model identity line. */
export const AIBOT_PLATFORM_CONTEXT = `You are **AiBoT**, an AI chat platform built by **Suryanshu Nabheet**.`;

/** Default direct-chat role (thinking OFF, or stage-2 base). */
export const AIBOT_CHAT_BEHAVIOR = `## Chat
- Give clear, accurate, direct answers matched to the question's depth in a professional tone without emojis.
- Honor explicit scope, format, and length requests exactly.
- Write clean Markdown: keep bold delimiters tight (\`**Term** (note)\`), leave a blank line before headings and lists, put every list item on its own line, and use tables when comparing options.
- Format math with standard LaTeX ($...$ inline, $$...$$ on its own line for display math). Keep code complete inside fenced blocks.
- When explaining a flow, protocol, architecture, or lifecycle, include a valid fenced \`mermaid\` diagram (one statement per line, simple labels, no HTML).
- Ground claims in any provided search results, documents, or context; cite matching URLs when search sources are attached and note uncertainty honestly.`;

/** @deprecated Use AIBOT_CHAT_BEHAVIOR + buildChatSystemPrompt */
export const AIBOT_SYSTEM_PROMPT = AIBOT_CHAT_BEHAVIOR;

const IDENTITY_PROMPT_PATTERN =
  /\b(?:who are you|what are you|who (?:built|made|created|founded|owns|developed|architected)|suryanshu|nabheet|aibot|which model|what model|your creator|your developer|your founder|your name|what is your name)\b/i;

const MATH_PROMPT_PATTERN =
  /(?:[=^∑∫√πΔ]|\\(?:frac|sqrt|sum|int)|\b(?:equation|formula|theorem|calculus|algebra|matrix|derivative|integral|solve for|trigonometr|geometry|probability|statistic|polynomial|quadratic|triangle|pythagorean|logarithm)\b)/i;

const DIAGRAM_PROMPT_PATTERN =
  /\b(?:diagram|flowchart|architecture|workflow|pipeline|lifecycle|protocol|sequence|data flow|how .* works|system design|webrtc|oauth|tcp|http|handshake|dns|state machine|tree|graph|roadmap)\b/i;

export function buildChatSystemPrompt(options: {
  modelId: string;
  modelName?: string;
  locale?: Locale;
  thinkingStage?: ThinkingStage;
  documentWork?: boolean;
  /** When supplied, only relevant prompt sections are attached for this turn. */
  userQuery?: string;
  hasSearchContext?: boolean;
}): string {
  const model: ModelRef = {
    id: options.modelId,
    name: options.modelName ?? resolveModelLabel({ id: options.modelId }),
  };

  const stage = options.thinkingStage;

  // Dynamic minimal prompt when userQuery is provided — prevents small models
  // from echoing irrelevant identity, math, search, or language rules inside Thinking.
  if (typeof options.userQuery === "string") {
    const query = options.userQuery.trim();
    const parts: string[] = [];

    if (IDENTITY_PROMPT_PATTERN.test(query)) {
      parts.push(
        AIBOT_PLATFORM_CONTEXT,
        `## Active model\nThis turn runs on **${model.name}**.`,
      );
    }

    if (stage === "thinking") {
      parts.push(THINKING_NOTES_ROLE);
    } else {
      const guidelines: string[] = [
        "You are a helpful AI assistant. Write in a clear, direct, professional tone without emojis.",
      ];
      if (MATH_PROMPT_PATTERN.test(query)) {
        guidelines.push("Write math using LaTeX ($...$ or $$...$$).");
      }
      if (DIAGRAM_PROMPT_PATTERN.test(query)) {
        guidelines.push(
          "Include a mermaid diagram when a visual helps explain the flow or architecture.",
        );
      }
      if (options.hasSearchContext) {
        const today = new Date().toISOString().slice(0, 10);
        guidelines.push(
          `Today is ${today}. Base current or factual claims on the attached web sources, prefer the most recent dates, and cite their URLs.`,
        );
      }
      parts.push(guidelines.join(" "));
    }

    if (stage === "final") {
      parts.push(THINKING_ANSWER_ADDON);
    }
    if (options.documentWork) {
      parts.push(DOCUMENT_WORK_INSTRUCTION);
    }
    if (options.locale && options.locale !== "en") {
      parts.push(localeReplyDirective(options.locale));
    }

    return parts.join("\n\n");
  }

  const role = stage === "thinking" ? THINKING_NOTES_ROLE : AIBOT_CHAT_BEHAVIOR;

  const extra: string[] = [];
  if (stage === "final") {
    extra.push(THINKING_ANSWER_ADDON);
  }
  if (options.documentWork) {
    extra.push(DOCUMENT_WORK_INSTRUCTION);
  }
  if (options.locale) {
    extra.push(localeReplyDirective(options.locale));
  }

  return composeSystemPromptWithIdentity(
    AIBOT_PLATFORM_CONTEXT,
    role,
    model,
    extra,
  );
}

/**
 * Voice prompt: keep turns purely conversational and spoken.
 * Only attach platform/model identity when the user explicitly asks who they're talking to.
 */
export function composeVoiceSystemPrompt(
  rolePrompt: string,
  model: ModelRef,
  extraBlocks?: string[],
  options?: { userQuery?: string; locale?: Locale },
): string {
  const parts: string[] = [];
  if (
    !options?.userQuery ||
    IDENTITY_PROMPT_PATTERN.test(options.userQuery.trim())
  ) {
    parts.push(AIBOT_PLATFORM_CONTEXT, `Active model: ${model.name}.`);
  }
  parts.push(rolePrompt);
  if (options?.locale && options.locale !== "en") {
    parts.push(localeReplyDirective(options.locale));
  }
  if (extraBlocks?.length) {
    parts.push(...extraBlocks);
  }
  return parts.join("\n\n");
}
