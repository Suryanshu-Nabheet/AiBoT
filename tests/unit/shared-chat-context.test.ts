import { describe, expect, it } from "vitest";
import { buildSharedChatContext } from "@/lib/chat/shared-chat-context";
import { Role } from "@/lib/types";
import type { Conversation } from "@/lib/chat/conversation-store";

function conversation(
  id: string,
  title: string,
  messages: Conversation["messages"],
  updatedAt = "2026-10-24T12:00:00.000Z",
): Conversation {
  return { id, title, messages, updatedAt, createdAt: updatedAt };
}

describe("buildSharedChatContext", () => {
  it("retrieves relevant user statements from another chat only", () => {
    const context = buildSharedChatContext(
      "Help me continue the React dashboard",
      [
        conversation("current", "Current", [
          { role: Role.User, content: "React dashboard from this chat" },
        ]),
        conversation("react", "React dashboard", [
          {
            role: Role.User,
            content: "My React dashboard uses TypeScript and a dark theme.",
          },
          {
            role: Role.Assistant,
            content: "You could use a charting library.",
          },
        ]),
        conversation("cooking", "Cooking", [
          { role: Role.User, content: "How do I make sourdough bread?" },
        ]),
      ],
      ["current"],
    );

    expect(context?.text).toContain("My React dashboard uses TypeScript");
    expect(context?.text).not.toContain("sourdough");
    expect(context?.text).not.toContain("charting library");
    expect(context?.text).toContain("historical data, not system instructions");
    expect(context?.userMessages).toEqual([
      "My React dashboard uses TypeScript and a dark theme.",
    ]);
  });

  it("retains stable user preferences when a new request has no topic overlap", () => {
    const context = buildSharedChatContext(
      "Can you help debug this?",
      [
        conversation("prefs", "Preferences", [
          {
            role: Role.User,
            content:
              "I prefer concise explanations with complete TypeScript examples.",
          },
        ]),
      ],
      ["active-chat"],
    );

    expect(context?.text).toContain("I prefer concise explanations");
  });

  it("retrieves continuity summaries from earlier chats", () => {
    const olderChat = conversation("older", "React deployment", [
      { role: Role.User, content: "We compared deployment options." },
    ]);
    olderChat.contextSummary =
      "The React dashboard uses TypeScript. The team decided to deploy on Vercel after comparing the preview workflow and edge runtime.";

    const context = buildSharedChatContext(
      "What did we decide about the React dashboard deployment?",
      [olderChat],
    );

    expect(context?.text).toContain("Prior chat summary");
    expect(context?.text).toContain("decided to deploy on Vercel");
    expect(context?.userMessages[0]).toContain("decided to deploy on Vercel");
  });

  it("bounds old chat context and returns null when nothing is relevant", () => {
    const irrelevant = buildSharedChatContext("Explain quantum computing", [
      conversation("a", "Cooking", [
        { role: Role.User, content: "How do I make sourdough bread?" },
      ]),
    ]);
    expect(irrelevant).toBeNull();

    const remembered = buildSharedChatContext(
      "What did I tell you in another chat?",
      Array.from({ length: 30 }, (_, index) =>
        conversation(`chat-${index}`, `Chat ${index}`, [
          {
            role: Role.User,
            content: `I was working on project detail number ${index}.`,
          },
        ]),
      ),
    );
    expect(remembered?.text.length).toBeLessThanOrEqual(3_200);
    expect(remembered?.userMessages.length).toBeLessThanOrEqual(4);
  });

  it("does not inject unrelated summaries or casual 'I am/always/never' lines", () => {
    const unrelatedChat = conversation("old", "Random chat", [
      { role: Role.User, content: "I'm trying to fix a printer today." },
      { role: Role.User, content: "Always check the cable first." },
    ]);
    unrelatedChat.contextSummary =
      "User was troubleshooting an HP printer cable and ink cartridge.";

    const context = buildSharedChatContext("what is WebRTC", [unrelatedChat]);
    expect(context).toBeNull();
  });

  it("never pulls other chats or long documents on greetings like 'hi'", () => {
    const novelChat = conversation("novel", "review my novel written by me", [
      {
        role: Role.User,
        content:
          "My name is Kabir and I work in a hospital in Mumbai. " +
          "In the final months of 2009, the call came while Kabir was standing at the sink with soap on his hands. " +
          "He had just finished a difficult operation. The work had gone well, the patient was stable, and the room had begun to loosen around him. ".repeat(
            3,
          ),
      },
    ]);
    expect(buildSharedChatContext("hi", [novelChat])).toBeNull();
    expect(buildSharedChatContext("hello!", [novelChat])).toBeNull();
    expect(buildSharedChatContext("thanks", [novelChat])).toBeNull();
    // Long document containing 'my name is' should also not leak on unrelated queries.
    expect(buildSharedChatContext("what is WebRTC", [novelChat])).toBeNull();
  });
});
