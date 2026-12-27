/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { getThinkingNeed } from "@/lib/chat/thinking-intent";
import { thinkingPlanRequestsResearch } from "@/lib/chat/research-plan";
import {
  evaluateWebSearchIntent,
  type HistoryMessage,
  type SearchIntentReason,
} from "@/lib/web-search/intent";

export type TurnRoutingInput = {
  query: string;
  recentUserMessages?: string[];
  conversationHistory?: HistoryMessage[];
  hasAttachments?: boolean;
  isRetry?: boolean;
  forceWebSearch?: boolean;
};

export type TurnRoutingDecision = {
  shouldThink: boolean;
  thinkReason: string | null;
  shouldSearch: boolean;
  searchReason: SearchIntentReason;
  searchQueries: string[];
};

const TRIVIAL_TURN_REGEX =
  /^\s*(?:hi(?:\s+there)?|hello(?:\s+there)?|hey(?:\s+there)?|greetings|good\s+(?:morning|afternoon|evening|day)|howdy|sup|yo|thank\s+you(?:\s+so\s+much)?|thanks(?:\s+a\s+lot)?|ty|ok|okay|k|cool|nice|great|got\s+it|understood|sounds\s+good|bye|goodbye|see\s+you)\s*[!.?]*\s*$/i;

const RESEARCH_SYNTHESIS_REGEX =
  /\b(?:compare|comparison|vs\.?|versus|trade[- ]?offs?|analy[sz]e|evaluate|what\s+changed|pros?\s+and\s+cons?|differences?\s+between|recommend|breakdown|deep\s+dive|implications|impact\s+of|summari[sz]e\s+(?:the\s+)?(?:changes|updates|key\s+differences|release)|release\s+notes|better\s+for)\b/i;

const PROOF_OR_DERIVATION_REGEX =
  /\b(?:prove(?:\s+that)?|formal\s+proof|mathematical\s+induction|derive(?:\s+the)?|theorem|lemma|counterexample|time\s+and\s+space\s+complexity|asymptotic|big[- ]o\s+proof|recurrence\s+relation|expected\s+value|bayes'?s?\s+theorem|conditional\s+probability|dynamic\s+programming)\b/i;

const DEBUGGING_OR_DIAGNOSIS_REGEX =
  /\b(?:stack\s+trace|typeerror|referenceerror|syntaxerror|rangeerror|eaddrinuse|econnrefused|hydration\s+(?:failed|error|mismatch)|deadlock|race\s+condition|memory\s+leak|segfault|null\s+pointer|root\s+cause|why\s+(?:is|does|did)\s+.{1,60}\s+(?:fail|crash|break|hang|loop|leak|timeout|throw|mismatch)|intermittent\s+bug|flaky\s+test|regression)\b/i;

const ARCHITECTURE_DESIGN_REGEX =
  /\b(?:system\s+design|architect(?:ure)?\s+(?:for|plan|review|diagram)|distributed\s+system|database\s+schema|event[- ]driven|state\s+machine|zero[- ]downtime\s+migration|capacity\s+plan|threat\s+model|failure\s+modes?|scalability\s+plan|rate\s+limit(?:er|ing)\s+design)\b/i;

const CODE_BLOCK_REVIEW_REGEX = /```[\s\S]+```/.source;

const CODE_REVIEW_INTENT_REGEX =
  /\b(?:debug|fix|review|refactor|optimi[sz]e|audit|explain\s+why|find\s+the\s+bug|security|performance|complexity)\b/i;

const ATTACHMENT_ANALYSIS_REGEX =
  /\b(?:analy[sz]e|summari[sz]e|compare|extract|audit|review|explain|debug|find|check|verify|read|translate|convert|critique)\b/i;

const WORD_MATH_PROBLEM_REGEX =
  /\b(?:how\s+many|what\s+is\s+the\s+(?:probability|minimum|maximum|optimal|shortest|expected|total|remaining|number\s+of)|calculate\s+the|find\s+all\s+solutions)\b/i;

function evaluateAutonomousThinking(
  query: string,
  hasAttachments: boolean,
  shouldSearch: boolean,
): { shouldThink: boolean; reason: string | null } {
  const trimmed = query.replace(/\s+/g, " ").trim();
  if (!trimmed) {
    return { shouldThink: false, reason: null };
  }

  if (TRIVIAL_TURN_REGEX.test(trimmed) && !hasAttachments) {
    return { shouldThink: false, reason: null };
  }

  const explicitNeed = getThinkingNeed(trimmed);
  if (explicitNeed) {
    return { shouldThink: true, reason: explicitNeed };
  }

  if (shouldSearch && RESEARCH_SYNTHESIS_REGEX.test(trimmed)) {
    return {
      shouldThink: true,
      reason: "Combining live web evidence with structured comparison.",
    };
  }

  if (PROOF_OR_DERIVATION_REGEX.test(trimmed)) {
    return {
      shouldThink: true,
      reason: "Multi-step mathematical or algorithmic reasoning.",
    };
  }

  if (DEBUGGING_OR_DIAGNOSIS_REGEX.test(trimmed)) {
    return {
      shouldThink: true,
      reason: "Diagnosing a technical failure or root cause.",
    };
  }

  if (ARCHITECTURE_DESIGN_REGEX.test(trimmed)) {
    return {
      shouldThink: true,
      reason: "Structuring a system or architecture decision.",
    };
  }

  if (
    new RegExp(CODE_BLOCK_REVIEW_REGEX).test(query) &&
    CODE_REVIEW_INTENT_REGEX.test(trimmed)
  ) {
    return {
      shouldThink: true,
      reason: "Analyzing provided code carefully.",
    };
  }

  if (
    WORD_MATH_PROBLEM_REGEX.test(trimmed) &&
    (trimmed.match(/\d+/g)?.length ?? 0) >= 2 &&
    trimmed.length >= 60
  ) {
    return {
      shouldThink: true,
      reason: "Working through a multi-step quantitative problem.",
    };
  }

  if (
    hasAttachments &&
    (ATTACHMENT_ANALYSIS_REGEX.test(trimmed) || trimmed.length >= 25)
  ) {
    return {
      shouldThink: true,
      reason: "Reviewing attached files carefully.",
    };
  }

  return { shouldThink: false, reason: null };
}

/**
 * Pure per-turn autonomous router.
 *
 * Always enables Thinking before replying so every response is reasoned
 * through for quality before the user sees it (with the Thinking panel
 * auto-collapsing once the answer starts). Simultaneously decides whether
 * live web search is needed so current info, news, prices, releases, and
 * follow-up refresh requests are grounded automatically without requiring
 * the user to mention "web search" or "thinking".
 */
export function routeTurnCapabilities(
  input: TurnRoutingInput,
): TurnRoutingDecision {
  const trimmed = input.query.trim();
  const hasAttachments = Boolean(input.hasAttachments);

  const searchIntent = evaluateWebSearchIntent(trimmed, {
    recentUserMessages: input.recentUserMessages,
    conversationHistory: input.conversationHistory,
    force: input.forceWebSearch,
  });

  if (!trimmed) {
    return {
      shouldThink: false,
      thinkReason: null,
      shouldSearch: false,
      searchReason: searchIntent.reason,
      searchQueries: [],
    };
  }

  const thinking = evaluateAutonomousThinking(
    trimmed,
    hasAttachments,
    searchIntent.shouldSearch,
  );

  return {
    shouldThink: true,
    thinkReason:
      thinking.reason ?? "Reasoning through the request before replying.",
    shouldSearch: searchIntent.shouldSearch,
    searchReason: searchIntent.reason,
    searchQueries: searchIntent.queries,
  };
}

/**
 * Decides whether a Thinking stage-1 plan should trigger silent mid-turn
 * web research before generating the final answer.
 */
export function shouldRunSilentPlanResearch(
  plan: string,
  userQuery: string,
  alreadySearched: boolean,
): boolean {
  if (alreadySearched) return false;
  return thinkingPlanRequestsResearch(plan, userQuery);
}
