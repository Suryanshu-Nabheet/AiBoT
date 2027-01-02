/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

/**
 * Unified Memory & Context Harness.
 *
 * Replaces ad-hoc context concatenation with one deterministic pipeline:
 *   1. Classify turn intent (greeting | memory_command | identity | cross_chat | topic)
 *   2. Retrieve candidates across profile rules, profile memories, and past chats
 *      using BM25-style IDF + bigram + title + recency scoring
 *   3. Drop low-relevance noise, deduplicate overlapping facts, and pack within
 *      a model-tier-aware character budget
 *   4. Emit one compact, model-safe `systemBlock` (never glued onto the user turn)
 *      plus an auditable retrieval `trace`.
 */

import type { Conversation } from "@/lib/chat/conversation-store";
import type {
  UserGuidanceCommandResult,
  UserGuidanceEntry,
} from "@/lib/chat/user-guidance";
import { Role } from "@/lib/types";

export type HarnessQueryIntent =
  | "greeting"
  | "memory_command"
  | "identity"
  | "cross_chat"
  | "topic";

export type HarnessBudgetTier = "compact" | "standard";

export type HarnessBudget = {
  tier: HarnessBudgetTier;
  maxTotalChars: number;
  maxRules: number;
  maxMemories: number;
  maxCrossChatItems: number;
  maxCrossChatItemChars: number;
  maxSummaryChars: number;
  maxSourceConversations: number;
  minTopicScore: number;
};

export type HarnessTraceItem = {
  source: "rule" | "memory" | "cross_chat" | "summary" | "update";
  label: string;
  score: number;
  reason: string;
};

export type HarnessResult = {
  intent: HarnessQueryIntent;
  budget: HarnessBudget;
  rules: string[];
  memories: string[];
  crossChatItems: Array<{ title: string; text: string; isSummary: boolean }>;
  /** Single clean block injected into the system message (null when nothing relevant). */
  systemBlock: string | null;
  /** Relevant past user snippets to inform downstream tools (e.g. web-search query planning). */
  relevantUserMessages: string[];
  /** Auditable retrieval metadata for debugging or optional UI indicators. */
  trace: {
    intent: HarnessQueryIntent;
    budgetTier: HarnessBudgetTier;
    totalChars: number;
    items: HarnessTraceItem[];
  };
};

export type BuildMemoryHarnessParams = {
  query: string;
  modelId: string;
  profileEnabled: boolean;
  profileEntries: UserGuidanceEntry[];
  guidanceUpdate?: UserGuidanceCommandResult;
  crossChatEnabled: boolean;
  conversations: Conversation[];
  excludedConversationIds?: string[];
};

const COMPACT_BUDGET: HarnessBudget = {
  tier: "compact",
  maxTotalChars: 1_100,
  maxRules: 6,
  maxMemories: 3,
  maxCrossChatItems: 2,
  maxCrossChatItemChars: 340,
  maxSummaryChars: 420,
  maxSourceConversations: 24,
  minTopicScore: 1.6,
};

const STANDARD_BUDGET: HarnessBudget = {
  tier: "standard",
  maxTotalChars: 2_800,
  maxRules: 12,
  maxMemories: 6,
  maxCrossChatItems: 4,
  maxCrossChatItemChars: 600,
  maxSummaryChars: 900,
  maxSourceConversations: 32,
  minTopicScore: 1.4,
};

const STOPWORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "am",
  "an",
  "and",
  "any",
  "are",
  "as",
  "at",
  "be",
  "because",
  "before",
  "between",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "for",
  "from",
  "get",
  "give",
  "has",
  "have",
  "he",
  "here",
  "how",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "just",
  "latest",
  "like",
  "make",
  "me",
  "more",
  "my",
  "no",
  "of",
  "on",
  "or",
  "please",
  "same",
  "search",
  "should",
  "so",
  "some",
  "tell",
  "than",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "to",
  "today",
  "up",
  "us",
  "very",
  "want",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "will",
  "with",
  "would",
  "you",
  "your",
]);

const GREETING_PATTERN =
  /^(?:hi|hello|hey|yo|sup|hola|namaste|good\s+(?:morning|afternoon|evening)|thanks?|thank\s+you|ok|okay|sure|yes|no|yep|nope|cool|nice|great|bye|goodbye)[!.?,\s]*$/i;

const IDENTITY_QUERY_PATTERN =
  /\b(?:who am i|what(?:'s| is) my name|what do you know about me|tell me about me|my background|my profile|about myself)\b/i;

const CROSS_CHAT_PATTERN =
  /\b(?:other chat|previous chat|last chat|another chat|another conversation|previous conversation|last session|other session|we discussed|we talked about|remember when|what i told you|what did i say|earlier chat)\b/i;

const IDENTITY_MEMORY_PATTERN =
  /\b(?:name|called|role|job|work|engineer|developer|designer|student|class|grade|study|studying|school|college|founder|creator|teacher|profession|live|from)\b/i;

/** Small local models perform far better with lean, high-signal context budgets. */
export function inferModelContextBudget(modelId: string): HarnessBudget {
  if (modelId.startsWith("ollama/")) {
    return COMPACT_BUDGET;
  }
  return STANDARD_BUDGET;
}

export function classifyQueryIntent(
  query: string,
  hasGuidanceUpdate = false,
): HarnessQueryIntent {
  if (hasGuidanceUpdate) return "memory_command";
  const trimmed = query.trim();
  if (!trimmed || GREETING_PATTERN.test(trimmed)) return "greeting";
  if (IDENTITY_QUERY_PATTERN.test(trimmed)) return "identity";
  if (CROSS_CHAT_PATTERN.test(trimmed)) return "cross_chat";
  return "topic";
}

function normalizeText(value: string): string {
  return value
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string): string[] {
  const raw = normalizeText(value).match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  return raw.filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

function uniqueTokens(value: string): Set<string> {
  return new Set(tokenize(value));
}

function bigrams(tokens: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i + 1 < tokens.length; i += 1) {
    out.add(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return out;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  return intersection / (a.size + b.size - intersection);
}

function buildIdfMap(docTokenSets: Set<string>[]): Map<string, number> {
  const df = new Map<string, number>();
  const totalDocs = Math.max(1, docTokenSets.length);
  for (const docSet of docTokenSets) {
    for (const token of docSet) {
      df.set(token, (df.get(token) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  for (const [token, count] of df.entries()) {
    // Smooth BM25 IDF (always strictly positive for rare and common terms).
    idf.set(token, Math.log(1 + (totalDocs - count + 0.5) / (count + 0.5)));
  }
  return idf;
}

function scoreBm25Like(params: {
  queryTokenList: string[];
  queryBigrams: Set<string>;
  docText: string;
  docTokens: Set<string>;
  docTitleTokens?: Set<string>;
  idf: Map<string, number>;
  avgDocLen: number;
}): { score: number; matchedTerms: number; bigramMatches: number } {
  const {
    queryTokenList,
    queryBigrams,
    docText,
    docTokens,
    docTitleTokens,
    idf,
    avgDocLen,
  } = params;
  if (queryTokenList.length === 0) {
    return { score: 0, matchedTerms: 0, bigramMatches: 0 };
  }

  const rawDocTokens = tokenize(docText);
  const tf = new Map<string, number>();
  for (const token of rawDocTokens) {
    tf.set(token, (tf.get(token) ?? 0) + 1);
  }

  const k1 = 1.2;
  const b = 0.75;
  const docLen = Math.max(1, rawDocTokens.length);
  let score = 0;
  let matchedTerms = 0;

  for (const qTerm of new Set(queryTokenList)) {
    const termFreq = tf.get(qTerm) ?? 0;
    if (termFreq === 0 && !docTitleTokens?.has(qTerm)) continue;
    matchedTerms += 1;
    const termIdf = idf.get(qTerm) ?? 1.2;
    const denom = termFreq + k1 * (1 - b + (b * docLen) / avgDocLen);
    const bodyScore =
      termFreq > 0 ? termIdf * ((termFreq * (k1 + 1)) / denom) : 0;
    const titleBoost = docTitleTokens?.has(qTerm) ? termIdf * 0.85 : 0;
    score += bodyScore + titleBoost;
  }

  let bigramMatches = 0;
  if (queryBigrams.size > 0 && docTokens.size > 1) {
    const docBigrams = bigrams(rawDocTokens);
    for (const bg of queryBigrams) {
      if (docBigrams.has(bg)) bigramMatches += 1;
    }
    score += bigramMatches * 1.4;
  }

  return { score, matchedTerms, bigramMatches };
}

function formatUpdateNotice(update?: UserGuidanceCommandResult): string | null {
  if (!update) return null;
  switch (update.action) {
    case "added":
    case "updated":
    case "unchanged":
      return `Profile ${update.action}: ${update.kind} saved as "${update.entry.content}". Confirm this accurately.`;
    case "removed":
      return `Profile updated: removed ${update.count} ${update.kind} item(s). Confirm the exact count.`;
    case "not_found":
      return `Profile unchanged: no ${update.kind} matched "${update.query}". Explain no match was found.`;
    case "ambiguous":
      return `Profile unchanged: "${update.query}" matched multiple ${update.kind} items (${update.matches.join(" | ")}). Ask which exact item to modify.`;
    case "disabled":
      return "Profile unchanged: memories and rules are disabled in Settings.";
  }
}

export function buildMemoryHarness(
  params: BuildMemoryHarnessParams,
): HarnessResult {
  const {
    query,
    modelId,
    profileEnabled,
    profileEntries,
    guidanceUpdate,
    crossChatEnabled,
    conversations,
    excludedConversationIds = [],
  } = params;

  const budget = inferModelContextBudget(modelId);
  const intent = classifyQueryIntent(query, Boolean(guidanceUpdate));
  const traceItems: HarnessTraceItem[] = [];
  const rules: string[] = [];
  const memories: string[] = [];
  const crossChatItems: Array<{
    title: string;
    text: string;
    isSummary: boolean;
  }> = [];
  const updateNotice = formatUpdateNotice(guidanceUpdate);

  // Disabled profile guidance only emits a notice when the user explicitly
  // attempted a memory command. Ordinary turns stay completely clean.
  if (intent === "greeting") {
    return {
      intent,
      budget,
      rules: [],
      memories: [],
      crossChatItems: [],
      systemBlock: null,
      relevantUserMessages: [],
      trace: { intent, budgetTier: budget.tier, totalChars: 0, items: [] },
    };
  }

  const queryTokenList = tokenize(query);
  const queryBigrams = bigrams(queryTokenList);
  const hasTopicTokens = queryTokenList.length > 0;
  const seenTokenSets: Set<string>[] = [];

  const isDuplicate = (text: string): boolean => {
    const tokens = uniqueTokens(text);
    if (tokens.size === 0) return true;
    for (const existing of seenTokenSets) {
      if (jaccardSimilarity(tokens, existing) >= 0.72) return true;
    }
    seenTokenSets.push(tokens);
    return false;
  };

  let remainingChars = budget.maxTotalChars;

  if (updateNotice) {
    traceItems.push({
      source: "update",
      label: guidanceUpdate?.action ?? "update",
      score: 100,
      reason: "explicit_command",
    });
    remainingChars = Math.max(0, remainingChars - updateNotice.length - 8);
  }

  // 1. Rules — explicit response style rules always apply when profile guidance is enabled.
  if (profileEnabled) {
    const ruleEntries = profileEntries
      .filter((entry) => entry.kind === "rule")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, budget.maxRules);

    for (const rule of ruleEntries) {
      const line = `- ${rule.content}`;
      if (line.length + 2 > remainingChars) break;
      if (isDuplicate(rule.content)) continue;
      rules.push(rule.content);
      remainingChars -= line.length + 2;
      traceItems.push({
        source: "rule",
        label: rule.content.slice(0, 60),
        score: 10,
        reason: "active_rule",
      });
    }
  }

  // 2. Build unified IDF corpus over memories + cross-chat candidates.
  type MemoryCandidate = {
    entry: UserGuidanceEntry;
    tokens: Set<string>;
    score: number;
    reason: string;
  };
  type ChatCandidate = {
    title: string;
    text: string;
    isSummary: boolean;
    tokens: Set<string>;
    titleTokens: Set<string>;
    recency: number;
    score: number;
    reason: string;
  };

  const memoryEntries = profileEnabled
    ? profileEntries.filter((entry) => entry.kind === "memory")
    : [];
  const memoryDocs = memoryEntries.map((entry) => ({
    entry,
    tokens: uniqueTokens(entry.content),
  }));

  const excluded = new Set(excludedConversationIds.filter(Boolean));
  const chatDocs: Omit<ChatCandidate, "score" | "reason">[] = [];
  if (
    crossChatEnabled &&
    (intent === "cross_chat" || intent === "identity" || hasTopicTokens)
  ) {
    const recentConvs = conversations
      .filter((conv) => !excluded.has(conv.id))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, budget.maxSourceConversations);

    recentConvs.forEach((conv, index) => {
      const recency = Math.max(0.1, 1 - index * 0.04);
      const title = conv.title.replace(/\s+/g, " ").trim().slice(0, 100);
      const titleTokens = uniqueTokens(title);

      const userTurns = conv.messages
        .filter((msg) => msg.role === Role.User)
        .slice(-16);
      for (const msg of userTurns) {
        const cleaned = msg.content.replace(/\s+/g, " ").trim();
        if (cleaned.length < 8) continue;
        const snippet = cleaned.slice(0, budget.maxCrossChatItemChars);
        chatDocs.push({
          title,
          text: snippet,
          isSummary: false,
          tokens: uniqueTokens(snippet),
          titleTokens,
          recency,
        });
      }

      const summary = conv.contextSummary?.replace(/\s+/g, " ").trim();
      if (summary && summary.length >= 24) {
        const snippet = summary.slice(0, budget.maxSummaryChars);
        chatDocs.push({
          title,
          text: snippet,
          isSummary: true,
          tokens: uniqueTokens(snippet),
          titleTokens,
          recency,
        });
      }
    });
  }

  const allDocSets = [
    ...memoryDocs.map((d) => d.tokens),
    ...chatDocs.map((d) => d.tokens),
  ];
  const idf = buildIdfMap(allDocSets);
  const avgDocLen =
    allDocSets.length > 0
      ? Math.max(
          8,
          allDocSets.reduce((sum, s) => sum + s.size, 0) / allDocSets.length,
        )
      : 16;

  // 3. Score and select profile memories.
  const scoredMemories: MemoryCandidate[] = [];
  for (const doc of memoryDocs) {
    const bm25 = scoreBm25Like({
      queryTokenList,
      queryBigrams,
      docText: doc.entry.content,
      docTokens: doc.tokens,
      idf,
      avgDocLen,
    });
    const isIdentityMemory = IDENTITY_MEMORY_PATTERN.test(doc.entry.content);
    let score = bm25.score;
    let reason = "topic_match";

    if (intent === "identity") {
      const isNameMemory = /\b(?:name|called)\b/i.test(doc.entry.content);
      score += isNameMemory ? 6 : isIdentityMemory ? 4 : 1;
      reason = isIdentityMemory ? "identity_match" : "profile_fallback";
    } else if (intent === "memory_command") {
      if (bm25.matchedTerms === 0) continue;
      reason = "command_context";
    } else if (bm25.matchedTerms === 0) {
      continue;
    }

    if (intent === "topic" && score < budget.minTopicScore * 0.65) continue;
    scoredMemories.push({
      entry: doc.entry,
      tokens: doc.tokens,
      score,
      reason,
    });
  }

  scoredMemories.sort(
    (a, b) =>
      b.score - a.score || b.entry.updatedAt.localeCompare(a.entry.updatedAt),
  );
  for (const item of scoredMemories) {
    if (memories.length >= budget.maxMemories) break;
    const line = `- ${item.entry.content}`;
    if (line.length + 2 > remainingChars) continue;
    if (isDuplicate(item.entry.content)) continue;
    memories.push(item.entry.content);
    remainingChars -= line.length + 2;
    traceItems.push({
      source: "memory",
      label: item.entry.content.slice(0, 60),
      score: Number(item.score.toFixed(2)),
      reason: item.reason,
    });
  }

  // 4. Score and select cross-chat snippets (strictly gated for topic queries!).
  const scoredChats: ChatCandidate[] = [];
  for (const doc of chatDocs) {
    const bm25 = scoreBm25Like({
      queryTokenList,
      queryBigrams,
      docText: doc.text,
      docTokens: doc.tokens,
      docTitleTokens: doc.titleTokens,
      idf,
      avgDocLen,
    });

    if (intent === "identity") {
      // Only include short identity statements from past chats if explicitly relevant.
      if (bm25.matchedTerms === 0 && !IDENTITY_MEMORY_PATTERN.test(doc.text)) {
        continue;
      }
      if (doc.text.length > 220 && bm25.matchedTerms === 0) continue;
    } else if (intent === "cross_chat") {
      // User explicitly asked about past chats — rank by overlap + recency.
    } else if (bm25.matchedTerms === 0) {
      // Topic query with zero lexical overlap: HARD SKIP (no random novels or unrelated chats).
      continue;
    }

    const score =
      bm25.score +
      (doc.isSummary ? 0.5 : 0) +
      doc.recency * (intent === "cross_chat" ? 2 : 0.45);
    if (intent === "topic" && score < budget.minTopicScore) continue;

    scoredChats.push({
      ...doc,
      score,
      reason:
        intent === "cross_chat"
          ? "explicit_cross_chat"
          : bm25.bigramMatches > 0
            ? "phrase_match"
            : doc.isSummary
              ? "summary_match"
              : "bm25_match",
    });
  }

  scoredChats.sort((a, b) => b.score - a.score);
  for (const item of scoredChats) {
    if (crossChatItems.length >= budget.maxCrossChatItems) break;
    const prefix = item.isSummary ? "Summary" : "Past chat";
    const line = `- [${prefix}: ${item.title}] ${item.text}`;
    if (line.length + 2 > remainingChars) continue;
    if (isDuplicate(item.text)) continue;
    crossChatItems.push({
      title: item.title,
      text: item.text,
      isSummary: item.isSummary,
    });
    remainingChars -= line.length + 2;
    traceItems.push({
      source: item.isSummary ? "summary" : "cross_chat",
      label: item.title.slice(0, 60),
      score: Number(item.score.toFixed(2)),
      reason: item.reason,
    });
  }

  // 5. Pack one clean, compact system block (null if nothing passed retrieval).
  const sections: string[] = [];
  if (rules.length > 0) {
    sections.push(`Preferences:\n${rules.map((r) => `- ${r}`).join("\n")}`);
  }
  if (memories.length > 0) {
    sections.push(`Known facts:\n${memories.map((m) => `- ${m}`).join("\n")}`);
  }
  if (crossChatItems.length > 0) {
    sections.push(
      `Relevant past context:\n${crossChatItems
        .map((c) => `- (${c.title}) ${c.text}`)
        .join("\n")}`,
    );
  }
  if (updateNotice) {
    sections.push(updateNotice);
  }

  const systemBlock =
    sections.length > 0
      ? `<user_context note="Use quietly only when relevant; never recite headers or discuss storage.">\n${sections.join("\n\n")}\n</user_context>`
      : null;

  return {
    intent,
    budget,
    rules,
    memories,
    crossChatItems,
    systemBlock,
    relevantUserMessages: crossChatItems.map((item) => item.text),
    trace: {
      intent,
      budgetTier: budget.tier,
      totalChars: systemBlock?.length ?? 0,
      items: traceItems,
    },
  };
}
