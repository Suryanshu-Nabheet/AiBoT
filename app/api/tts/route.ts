/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { protectApiRequest } from "@/lib/server/request-security";

const ttsRequestSchema = z.object({
  text: z.string().trim().min(1).max(4096),
  locale: z.string().max(10).optional(),
  openaiKey: z.string().trim().max(300).optional(),
});

const JARVIS_INSTRUCTIONS_EN =
  "Speak like a calm, poised, intelligent, warm British-inspired personal AI assistant. Use a smooth, unhurried baritone cadence, crisp natural diction, gentle warmth, and realistic breathing pauses between phrases. Sound genuinely conversational and human — never robotic, stiff, or like a radio announcer.";

const JARVIS_INSTRUCTIONS_HI =
  "Speak in natural, warm, calm, articulate Hindi with a smooth unhurried cadence and crisp pronunciation. Sound genuinely conversational and human — never robotic or announcer-like.";

async function requestOpenAiSpeech(params: {
  apiKey: string;
  model: "gpt-4o-mini-tts" | "tts-1";
  text: string;
  voice: "onyx";
  instructions?: string;
}): Promise<Response> {
  const payload: Record<string, unknown> = {
    model: params.model,
    input: params.text,
    voice: params.voice,
    response_format: "mp3",
    speed: 0.98,
  };
  if (params.model === "gpt-4o-mini-tts" && params.instructions) {
    payload.instructions = params.instructions;
  }

  return fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45_000),
  });
}

export async function POST(req: NextRequest) {
  const blocked = protectApiRequest(req, {
    scope: "tts",
    limit: 30,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  try {
    const parsed = ttsRequestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { message: "Invalid speech request." },
        { status: 400 },
      );
    }

    const { text, locale, openaiKey } = parsed.data;
    const apiKey = openaiKey || process.env.OPENAI_API_KEY?.trim() || "";
    if (!apiKey) {
      return NextResponse.json(
        {
          available: false,
          message: "No OpenAI API key configured for neural voice synthesis.",
        },
        { status: 503 },
      );
    }

    const instructions =
      locale === "hi" ? JARVIS_INSTRUCTIONS_HI : JARVIS_INSTRUCTIONS_EN;

    let upstream = await requestOpenAiSpeech({
      apiKey,
      model: "gpt-4o-mini-tts",
      text,
      voice: "onyx",
      instructions,
    });

    // Fall back to tts-1 if the account does not yet have gpt-4o-mini-tts access.
    if (!upstream.ok && (upstream.status === 400 || upstream.status === 404)) {
      upstream = await requestOpenAiSpeech({
        apiKey,
        model: "tts-1",
        text,
        voice: "onyx",
      });
    }

    if (!upstream.ok) {
      return NextResponse.json(
        { message: "Neural voice synthesis failed." },
        { status: upstream.status },
      );
    }

    const audioBuffer = await upstream.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("TTS API error:", error);
    return NextResponse.json(
      { message: "Speech synthesis service error." },
      { status: 500 },
    );
  }
}
