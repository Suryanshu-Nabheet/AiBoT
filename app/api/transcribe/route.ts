/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { NextRequest, NextResponse } from "next/server";
import { protectApiRequest } from "@/lib/server/request-security";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // Whisper API 25 MB limit
const ALLOWED_AUDIO_PREFIXES = [
  "audio/",
  "video/webm",
  "video/mp4",
  "application/octet-stream",
];

export async function POST(req: NextRequest) {
  const blocked = protectApiRequest(req, {
    scope: "transcribe",
    limit: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  try {
    const formData = await req.formData();
    const audio = formData.get("audio");
    const customOpenAiKey = String(formData.get("openaiKey") ?? "").trim();
    const languageRaw = String(formData.get("language") ?? "").trim();
    const apiKey = customOpenAiKey || process.env.OPENAI_API_KEY?.trim() || "";

    if (!apiKey) {
      return NextResponse.json(
        {
          available: false,
          message:
            "No OpenAI API key configured for Whisper transcription. Add one in Settings → API Keys or use browser voice recognition.",
        },
        { status: 503 },
      );
    }

    if (!(audio instanceof File) || audio.size === 0) {
      return NextResponse.json(
        { message: "Missing or empty audio recording." },
        { status: 400 },
      );
    }

    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { message: "Audio recording exceeds the 25 MB Whisper limit." },
        { status: 413 },
      );
    }

    const mime = (audio.type || "").toLowerCase();
    if (
      mime &&
      !ALLOWED_AUDIO_PREFIXES.some((prefix) => mime.startsWith(prefix))
    ) {
      return NextResponse.json(
        { message: "Unsupported audio format." },
        { status: 400 },
      );
    }

    const upstreamForm = new FormData();
    upstreamForm.append("file", audio, audio.name || "recording.webm");
    upstreamForm.append("model", "whisper-1");
    upstreamForm.append("response_format", "json");
    if (languageRaw === "hi" || languageRaw === "en") {
      upstreamForm.append("language", languageRaw);
    }

    const upstream = await fetch(
      "https://api.openai.com/v1/audio/transcriptions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: upstreamForm,
        signal: AbortSignal.timeout(60_000),
      },
    );

    if (!upstream.ok) {
      const errorText = await upstream.text().catch(() => "");
      return NextResponse.json(
        {
          message: "Whisper transcription failed.",
          detail: errorText.slice(0, 300),
        },
        { status: upstream.status },
      );
    }

    const data = (await upstream.json()) as { text?: string };
    const text = (data.text ?? "").trim();
    return NextResponse.json({ text, engine: "whisper-1" });
  } catch (error) {
    console.error("Transcribe API error:", error);
    return NextResponse.json(
      { message: "Transcription service error." },
      { status: 500 },
    );
  }
}
