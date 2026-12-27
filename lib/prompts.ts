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
- Give clear, accurate, direct answers matched to the question's depth.
- Honor explicit scope, format, and length requests exactly.
- Write clean Markdown: keep bold delimiters tight (\`**Term** (note)\`), leave a blank line before headings and lists, put every list item on its own line, and use tables when comparing options.
- Format math with standard LaTeX ($...$ inline, $$...$$ on its own line for display math). Keep code complete inside fenced blocks.
- When explaining a flow, protocol, architecture, or lifecycle, include a valid fenced \`mermaid\` diagram (one statement per line, simple labels, no HTML).
- Ground claims in any provided search results, documents, or context; cite matching URLs when search sources are attached and note uncertainty honestly.`;

/** @deprecated Use AIBOT_CHAT_BEHAVIOR + buildChatSystemPrompt */
export const AIBOT_SYSTEM_PROMPT = AIBOT_CHAT_BEHAVIOR;

export function buildChatSystemPrompt(options: {
  modelId: string;
  modelName?: string;
  locale?: Locale;
  thinkingStage?: ThinkingStage;
  documentWork?: boolean;
}): string {
  const model: ModelRef = {
    id: options.modelId,
    name: options.modelName ?? resolveModelLabel({ id: options.modelId }),
  };

  const stage = options.thinkingStage;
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

/** Voice uses the same platform + model + role stacking as chat. */
export function composeVoiceSystemPrompt(
  rolePrompt: string,
  model: ModelRef,
  extraBlocks?: string[],
): string {
  return composeSystemPromptWithIdentity(
    AIBOT_PLATFORM_CONTEXT,
    rolePrompt,
    model,
    extraBlocks,
  );
}
