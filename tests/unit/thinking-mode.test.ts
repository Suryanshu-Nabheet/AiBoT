/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { describe, expect, it } from "vitest";
import { getThinkingNeed } from "@/lib/chat/thinking-intent";
import {
  STAGE1_AND_ANSWER,
  STAGE1_ONLY,
  PLAIN_ASSISTANT,
} from "../fixtures/thinking-content";
import {
  buildChatMessagesForThinkingStage,
  buildStage2PriorReasoning,
  getStage1RepairUserPrompt,
  cleanAssistantContent,
  cleanThinkingText,
  finalizeStage1Attempts,
  normalizeAssistantMessageContent,
  isSubstantiveThinkingContent,
  isGoodEnoughThinkingNotes,
  isValidThinkingNotes,
  mergeThinkingAndAnswerForHistory,
  parseLegacyThinkingContent,
  looksLikeAnswerLeakInNotes,
  looksLikeFinalAnswer,
  reconcileTwoStageThinking,
  shouldRetryThinkingNotes,
  shouldRetryThinkingAnswer,
  sanitizeAssistantStreamField,
  extractOutlineLabelsFromDraft,
  synthesizePlanningNotesFromDump,
  THINKING_CLOSE_TAG,
  THINKING_OPEN_TAG,
  THINKING_NOTES_ROLE,
  thinkingPanelPreview,
  resolveThinkingPanelNotes,
  wrapThinkingForContext,
} from "@/lib/chat/thinking-mode";

describe("getThinkingNeed", () => {
  it("recognizes explicit requests for multi-step reasoning", () => {
    expect(
      getThinkingNeed("Please think carefully about this choice."),
    ).toMatch(/careful/i);
  });

  it("recognizes complex comparison requests", () => {
    expect(
      getThinkingNeed(
        "Compare these four architectures across security, cost, latency and maintenance; assess tradeoffs and recommend one.",
      ),
    ).toMatch(/several steps/i);
  });

  it("recognizes broad end-to-end fix requests", () => {
    expect(
      getThinkingNeed(
        "Fix search and memory behavior across chats end to end, and verify the session context is retained.",
      ),
    ).toMatch(/several steps/i);
  });

  it("recognizes plans that combine independent quality constraints", () => {
    expect(
      getThinkingNeed(
        "Design a migration plan that meets cost, performance, security, and rollback constraints.",
      ),
    ).toMatch(/several steps/i);
  });

  it("keeps simple writing requests on the fast path", () => {
    expect(
      getThinkingNeed("Write a short thank-you email to my team."),
    ).toBeNull();
  });

  it("does not interrupt simple requests or greetings", () => {
    expect(getThinkingNeed("Hi, how are you?")).toBeNull();
    expect(getThinkingNeed("What is a closure in JavaScript?")).toBeNull();
  });
});
import { buildChatSystemPrompt } from "@/lib/prompts";

describe("thinking system prompt stack", () => {
  it("keeps platform + model identity for thinking notes stage", () => {
    const prompt = buildChatSystemPrompt({
      modelId: "ollama/gemma2:2b",
      thinkingStage: "thinking",
    });
    expect(prompt).toContain("Suryanshu Nabheet");
    expect(prompt).toContain("## Active model");
    expect(prompt).toContain("## Thinking");
    expect(prompt).toContain("step by step");
    expect(prompt).not.toContain("## Chat");
    expect(prompt).toContain(THINKING_NOTES_ROLE.slice(0, 20));
  });

  it("keeps chat role and answer addon for final stage", () => {
    const prompt = buildChatSystemPrompt({
      modelId: "ollama/gemma2:2b",
      thinkingStage: "final",
      locale: "en",
    });
    expect(prompt).toContain("## Chat");
    expect(prompt).toContain("## Answer");
    expect(prompt).toContain("## Language");
    expect(prompt).toContain("Honor explicit scope, format, and length");
    expect(prompt).not.toContain("## Thinking");
    expect(prompt).not.toContain("user-facing");
  });
});

describe("cleanThinkingText", () => {
  it("returns plain notes unchanged", () => {
    expect(cleanThinkingText("Outline definition and examples.")).toBe(
      "Outline definition and examples.",
    );
  });

  it("unwraps thinking tags", () => {
    expect(cleanThinkingText(wrapThinkingForContext("notes"))).toBe("notes");
  });

  it("removes model safety metadata lines", () => {
    const raw = [
      "Notes about the question.",
      "User Safety: safe",
      "Response Safety: safe",
    ].join("\n");
    expect(cleanThinkingText(raw)).toBe("Notes about the question.");
  });
});

describe("cleanAssistantContent", () => {
  it("strips trailing safety labels from answers", () => {
    expect(
      cleanAssistantContent(
        "Hello!\n\nUser Safety: safe\nResponse Safety: safe",
      ),
    ).toBe("Hello!");
  });
});

describe("normalizeAssistantMessageContent", () => {
  it("returns plain answers unchanged", () => {
    expect(normalizeAssistantMessageContent("Direct answer.")).toBe(
      "Direct answer.",
    );
  });

  it("unwraps thinking tags leaked into a normal reply", () => {
    const raw = `${THINKING_OPEN_TAG}\nnotes\n${THINKING_CLOSE_TAG}\n\nUser-facing answer.`;
    expect(normalizeAssistantMessageContent(raw)).toBe("User-facing answer.");
  });

  it("does not promote thinking-only payloads into the answer", () => {
    const raw = `${THINKING_OPEN_TAG}\nonly notes\n${THINKING_CLOSE_TAG}`;
    expect(normalizeAssistantMessageContent(raw)).toBe("");
  });

  it("removes a leaked Thinking Panel block only in thinking mode", () => {
    const raw = [
      "Thinking Panel",
      "",
      "- Request: Identify the user.",
      "- Approach: Use the user-shared profile detail.",
      "- Evidence: The user's name is Suryanshu Nabheet.",
      "- Uncertainty: None.",
      "",
      "---",
      "",
      "I am Suryanshu Nabheet.",
    ].join("\n");

    expect(shouldRetryThinkingAnswer(raw)).toBe(true);
    expect(normalizeAssistantMessageContent(raw)).toBe(raw);
    expect(
      sanitizeAssistantStreamField("content", raw, true, {
        thinkingMode: true,
      }),
    ).toBe("I am Suryanshu Nabheet.");
  });
});

describe("reconcileTwoStageThinking", () => {
  it("preserves full stage-1 thinking and promotes it to content when stage-2 is empty", () => {
    const result = reconcileTwoStageThinking(
      "Full reply the small model wrote in stage 1 only.",
      "",
    );
    expect(result.thinkingText).toContain("stage 1");
    expect(result.content).toContain("stage 1");
  });

  it("keeps both when stage-2 succeeds with brief notes", () => {
    const result = reconcileTwoStageThinking(
      "The user asked a short question. I will answer clearly.",
      "Final answer.",
    );
    expect(result.thinkingText).toContain("user asked");
    expect(result.content).toBe("Final answer.");
  });

  it("preserves full stage-1 thinking and full stage-2 content without stripping either", () => {
    const fullThinking = [
      "## Reasoning",
      "",
      "Quantum computers encode information in qubits that can exist in superposition.",
      "That property lets certain algorithms explore many possibilities at once.",
    ].join("\n");
    const realAnswer = [
      "## Quantum Computing",
      "",
      "Practical uses today are still early, but research continues in chemistry and cryptography.",
    ].join("\n");

    const result = reconcileTwoStageThinking(fullThinking, realAnswer);
    expect(result.thinkingText).toBe(fullThinking);
    expect(result.content).toBe(realAnswer);
  });

  it("prefers answerDraft when stage-2 returned empty", () => {
    const notes = "Initial reasoning notes.";
    const draft = "Draft answer body from stage 1.";
    const result = reconcileTwoStageThinking(notes, "", {
      answerDraft: draft,
    });
    expect(result.thinkingText).toBe(notes);
    expect(result.content).toBe(draft);
  });
});

describe("stage1 deep loop", () => {
  it("does not run a second thinking API call (retries disabled)", () => {
    expect(
      shouldRetryThinkingNotes(
        [
          "## Long essay title",
          "",
          "Paragraph one with enough substance to look like a finished answer for the user.",
          "",
          "### Section",
          "",
          "Paragraph two continues the essay so the validator rejects it as notes.",
        ].join("\n"),
      ),
    ).toBe(false);
    expect(
      shouldRetryThinkingNotes(
        "Could you please provide more details about what you need?",
      ),
    ).toBe(false);
    expect(
      isValidThinkingNotes(
        "I should explain what AI is, cover a plain definition, and give everyday examples.",
      ),
    ).toBe(true);
  });

  it("preserves full stage-1 thinking output verbatim", () => {
    const dump = [
      "## Quantum Computing",
      "",
      "Quantum computers encode information in qubits that can exist in superposition.",
      "That property lets certain algorithms explore many possibilities at once.",
    ].join("\n");
    const result = finalizeStage1Attempts([dump]);
    expect(result.notes).toBe(dump);
    expect(result.answerDraft).toBe("");
  });

  it("prefers a repaired valid attempt over earlier dumps", () => {
    const dump = [
      "## Essay",
      "",
      "A long explanation with enough substance to count as a final reply for the user.",
      "",
      "### More",
      "",
      "Machine learning and deep learning power most modern systems in production today.",
    ].join("\n");
    const notes =
      "I should give an overview, cover the definition and examples, and mention one caveat.";
    const result = finalizeStage1Attempts([dump, notes]);
    expect(result.notes).toBe(notes);
    expect(result.answerDraft).toBe("");
  });

  it("builds repair messages when priorReasoning is set on thinking stage", () => {
    const msgs = buildChatMessagesForThinkingStage({
      history: [],
      userContent: "what is ai",
      stage: "thinking",
      priorReasoning: "## Dump\n\nFull essay body that should not be notes.",
    });
    expect(msgs).toHaveLength(3);
    expect(msgs[1]?.role).toBe("assistant");
    expect(msgs[2]?.content).toContain("internal self-talk");
  });

  it("packs draft into stage-2 prior for rewrite", () => {
    const draft = [
      "## Draft essay about AI systems",
      "",
      "Artificial intelligence covers learning, reasoning, and perception in software systems.",
      "This draft is long enough that stage 2 should treat it as material to rewrite.",
    ].join("\n");
    const prior = buildStage2PriorReasoning("Cover a plain definition.", draft);
    expect(prior).toContain("Cover a plain definition");
    expect(prior).toContain("Draft to improve");
  });
});

describe("stage2 protocol boundary", () => {
  it("rejects leaked protocol instructions for one bounded rewrite", () => {
    expect(
      shouldRetryThinkingAnswer(
        "<aibot-planning-context>Private planning notes</aibot-planning-context>",
      ),
    ).toBe(true);
    expect(
      shouldRetryThinkingAnswer("AI is a field of computer science."),
    ).toBe(false);
  });

  it("passes clean reasoning directly into stage-2 without fake XML wrappers", () => {
    const msgs = buildChatMessagesForThinkingStage({
      history: [],
      userContent: "Explain photosynthesis",
      stage: "final",
      priorReasoning: buildStage2PriorReasoning(
        "I should give a clear explanation and mention one caveat.",
        "## Photosynthesis\n\nPlants use light energy to make food.",
      ),
    });
    expect(msgs[1]?.content).toContain("I should give a clear explanation");
    expect(msgs[1]?.content).not.toContain("<aibot-planning-context>");
    expect(msgs[2]?.content).not.toContain("user-facing");
  });

  it("rejects short clarification answers that escaped from planning", () => {
    expect(
      isValidThinkingNotes(
        "The user asked for help with an incomplete message. Could you please provide more details or clarify your question?",
      ),
    ).toBe(false);
    expect(
      isValidThinkingNotes(
        "Reinforcement learning trains an agent with rewards and penalties.",
      ),
    ).toBe(false);
    expect(
      shouldRetryThinkingAnswer(
        "The user is asking for help. Intent is to understand their needs fully. Points to cover include context and relevant details.",
      ),
    ).toBe(true);
  });

  it("accepts normal planning language without entering a repair loop", () => {
    expect(
      shouldRetryThinkingNotes(
        "I should explain reinforcement learning, cover the agent, environment, actions, and rewards, then mention one practical example.",
      ),
    ).toBe(false);
    expect(
      shouldRetryThinkingNotes(
        "I should explain the tradeoffs, cover both sides, and state the main caveat before answering.",
      ),
    ).toBe(false);
  });

  it("accepts concise user-safe progress summaries", () => {
    expect(
      isValidThinkingNotes(
        "I’ll compare the options against cost, privacy, and setup time.",
      ),
    ).toBe(true);
  });

  it("defines Thinking cleanly as step-by-step reasoning before answering", () => {
    expect(THINKING_NOTES_ROLE).toContain("step by step");
    expect(THINKING_NOTES_ROLE).not.toContain("user-facing");
    expect(getStage1RepairUserPrompt()).toContain(
      "user-visible progress summary",
    );
  });

  it("rejects answer leaks in the thinking channel", () => {
    expect(
      looksLikeAnswerLeakInNotes(
        "Reinforcement learning trains an agent with rewards. Policies optimize expected return. Deep RL scales this to complex environments.",
      ),
    ).toBe(true);
    expect(
      isValidThinkingNotes(
        "The user asked me to pick a number. I should choose one and state it clearly in my reply—but not reveal it here.",
      ),
    ).toBe(true);
    expect(
      isValidThinkingNotes("I pick 7 because it is my favorite number."),
    ).toBe(false);
  });

  it("accepts good-enough planning without a repair pass", () => {
    const plan = [
      "The user asked what AI is.",
      "I should give a concise, beginner-friendly explanation without assuming advanced knowledge.",
      "I should distinguish AI from machine learning and generative AI.",
      "The response can cover: Definition; How AI Works; Common Types; Examples; Limitations.",
    ].join(" ");
    expect(isGoodEnoughThinkingNotes(plan)).toBe(true);
    expect(shouldRetryThinkingNotes(plan)).toBe(false);
  });

  it("synthesizes useful follow-up planning for go deeper prompts", () => {
    const notes = synthesizePlanningNotesFromDump(
      "",
      "i want you to go even more deep",
    );
    expect(notes).toContain("more depth");
    expect(notes).not.toContain("I should define i want you");
  });

  it("retries stage-2 when the model only repeats planning monologue", () => {
    expect(
      shouldRetryThinkingAnswer(
        "The user asked what AI is. I should define it plainly, give examples, and mention one limitation.",
      ),
    ).toBe(true);
  });

  it("does not retry stage-2 for a substantive answer that opens with I'll", () => {
    expect(
      shouldRetryThinkingAnswer(
        "I'll keep this concise. Reinforcement learning trains an agent using rewards and penalties to improve its policy over time.",
      ),
    ).toBe(false);
  });

  it("builds topic-specific planning notes from the user question and draft outline", () => {
    const dump = [
      "**Core pieces**",
      "RTCPeerConnection, ICE, STUN/TURN.",
      "**How it works**",
      "Signaling then media.",
      "**Common uses**",
      "Video calls.",
    ].join("\n");
    expect(extractOutlineLabelsFromDraft(dump)).toEqual([
      "Core pieces",
      "How it works",
      "Common uses",
    ]);
    const notes = synthesizePlanningNotesFromDump(dump, "what is webrtc");
    expect(notes.toLowerCase()).toContain("webrtc");
    expect(notes).toContain("Core pieces");
    expect(notes).not.toContain("substantive request");
  });

  it("requires first-person planning instead of accepting concise answer prose", () => {
    expect(
      isValidThinkingNotes(
        "Reinforcement learning trains an agent with rewards and penalties.",
      ),
    ).toBe(false);
    expect(
      isValidThinkingNotes(
        "I should explain reinforcement learning with a definition and one example.",
      ),
    ).toBe(true);
  });

  it("rejects refusal boilerplate from models that misread the planning request", () => {
    expect(
      isValidThinkingNotes(
        "I can’t provide private planning notes, but I can offer a brief high-level summary instead.",
      ),
    ).toBe(false);
    expect(
      isValidThinkingNotes(
        "I can't share hidden chain-of-thought, but I can answer your question.",
      ),
    ).toBe(false);
  });

  it("rejects model identity dumps from the final answer channel", () => {
    expect(
      shouldRetryThinkingAnswer(
        "As an AI chat assistant, I am designed to respond to user inquiries accurately and efficiently using cutting-edge language models.",
      ),
    ).toBe(true);
  });
});

describe("thinkingPanelPreview", () => {
  it("returns the full cleaned thinking content without hiding or replacing it", () => {
    const full = [
      "## Step-by-step analysis",
      "",
      "I should evaluate the tradeoffs carefully, including latency, memory, and edge cases.",
      "Machine learning and deep learning are the core concepts to explain clearly.",
    ].join("\n");
    expect(thinkingPanelPreview(full, "What is AI?")).toBe(full);
    expect(resolveThinkingPanelNotes(full, "What is AI?")).toBe(full);
  });

  it("returns empty string when the model has not emitted thinking text", () => {
    expect(thinkingPanelPreview("", "Compare Alpha and Beta.")).toBe("");
  });
});

describe("looksLikeFinalAnswer", () => {
  it("rejects brief greeting notes", () => {
    expect(
      looksLikeFinalAnswer(
        "Okay, I see you initiated contact. How can I help you today?",
      ),
    ).toBe(false);
  });

  it("detects structured long replies", () => {
    expect(
      looksLikeFinalAnswer(
        [
          "## What is AI?",
          "",
          "A long explanation with enough substance to count as a final reply for the user.",
          "",
          "### Building blocks",
          "",
          "Machine learning and deep learning power most modern systems in production today.",
        ].join("\n"),
      ),
    ).toBe(true);
  });
});

describe("parseLegacyThinkingContent", () => {
  it("splits tagged legacy content", () => {
    const parsed = parseLegacyThinkingContent(STAGE1_AND_ANSWER);
    expect(parsed.mainResponse).toContain("What Is Artificial Intelligence?");
    expect(parsed.thinkingContent).toContain("define AI");
  });

  it("returns plain text as main response", () => {
    const parsed = parseLegacyThinkingContent(PLAIN_ASSISTANT);
    expect(parsed.mainResponse).toBe(PLAIN_ASSISTANT);
  });

  it("handles thinking-only block", () => {
    const parsed = parseLegacyThinkingContent(STAGE1_ONLY);
    expect(parsed.thinkingContent.length).toBeGreaterThan(10);
    expect(parsed.mainResponse).toBe("");
  });
});

describe("buildChatMessagesForThinkingStage", () => {
  it("passes user content for thinking stage", () => {
    const msgs = buildChatMessagesForThinkingStage({
      history: [],
      userContent: "Compare A and B",
      stage: "thinking",
    });
    expect(msgs).toHaveLength(1);
    expect(msgs[0].content).toBe("Compare A and B");
  });

  it("injects prior notes for final stage", () => {
    const msgs = buildChatMessagesForThinkingStage({
      history: [],
      userContent: "hi",
      stage: "final",
      priorReasoning: "Short greeting.",
    });
    expect(msgs.some((m) => m.role === "assistant")).toBe(true);
  });

  it("preserves web evidence in both Thinking stages", () => {
    const evidence =
      "[WEB SEARCH EVIDENCE] Source 1 URL: https://example.com/a";
    const thinking = buildChatMessagesForThinkingStage({
      history: [],
      userContent: `Compare the latest options.\n\n${evidence}`,
      stage: "thinking",
    });
    const final = buildChatMessagesForThinkingStage({
      history: [],
      userContent: `Compare the latest options.\n\n${evidence}`,
      stage: "final",
      priorReasoning: "Use relevant evidence and note uncertainty.",
    });

    expect(thinking[0]?.content).toContain(evidence);
    expect(final.find((message) => message.role === "user")?.content).toContain(
      evidence,
    );
  });
});

describe("mergeThinkingAndAnswerForHistory", () => {
  it("joins notes and answer for model context", () => {
    const merged = mergeThinkingAndAnswerForHistory("notes", "Hello");
    expect(merged).toContain("notes");
    expect(merged).toContain("Hello");
  });
});

describe("isSubstantiveThinkingContent", () => {
  it("accepts real reasoning text", () => {
    expect(isSubstantiveThinkingContent("User wants an overview of AI.")).toBe(
      true,
    );
  });
});
