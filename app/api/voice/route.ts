/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2027 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { NextRequest, NextResponse } from "next/server";
import { VOICE_SYSTEM_PROMPT, composeVoiceSystemPrompt } from "@/lib/prompts";
import {
  buildMultimodalUserContent,
  normalizeLegacyAttachment,
} from "@/lib/chat/attachments";
import { normalizeSpokenText } from "@/lib/voice/spoken-response";
import { completeVoiceChat } from "@/lib/server/voice-completion";
import { protectApiRequest } from "@/lib/server/request-security";
import { voiceRequestSchema } from "@/lib/server/request-schemas";
import type { Locale } from "@/lib/i18n";

export async function POST(req: NextRequest) {
  const blocked = protectApiRequest(req, {
    scope: "voice",
    limit: 15,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  try {
    const parsed = voiceRequestSchema.safeParse(await req.json());
    if (!parsed.success)
      return NextResponse.json(
        { message: "Invalid voice request" },
        { status: 400 },
      );
    const { messages, attachments, model, customKeys, locale } = parsed.data;
    const normalized = (attachments ?? []).map((a) =>
      normalizeLegacyAttachment(a),
    );

    const lastUserIndex = messages.map((m) => m.role).lastIndexOf("user");
    const lastUser = lastUserIndex >= 0 ? messages[lastUserIndex] : undefined;
    const lastQueryText =
      typeof lastUser?.content === "string" ? lastUser.content : "";

    // Send true multi-turn conversation history so the model speaks naturally
    // rather than treating a flattened transcript blob as a writing task.
    const turnMessages = messages.map((m, idx) => {
      if (idx === lastUserIndex && normalized.length > 0) {
        return {
          role: m.role,
          content: buildMultimodalUserContent(
            lastQueryText || "Continue the voice conversation.",
            normalized,
          ),
        };
      }
      return { role: m.role, content: m.content };
    });

    const systemPrompt = composeVoiceSystemPrompt(
      VOICE_SYSTEM_PROMPT,
      { id: model, name: model },
      undefined,
      {
        userQuery: lastQueryText,
        locale: (locale === "hi" ? "hi" : "en") as Locale,
      },
    );

    const result = await completeVoiceChat({
      model,
      systemPrompt,
      messages: turnMessages,
      customKeys,
      temperature: 0.65,
      maxTokens: 650,
      timeoutMs: 90_000,
    });

    if (!result.ok) {
      return NextResponse.json(result.body, { status: result.status });
    }

    const spokenContent = normalizeSpokenText(result.content) || result.content;
    return NextResponse.json({ content: spokenContent, model: result.model });
  } catch (error) {
    console.error("API Error:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
