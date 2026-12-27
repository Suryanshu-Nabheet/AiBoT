/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  fetchPageExcerpt,
  isSafePublicHttpUrl,
} from "@/lib/server/web-search/page-excerpt";
import { protectApiRequest } from "@/lib/server/request-security";

export const maxDuration = 15;

const fetchPageSchema = z.object({
  url: z.string().trim().url().max(2_000),
});

export async function POST(req: NextRequest) {
  const blocked = protectApiRequest(req, {
    scope: "fetch-page",
    limit: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON" }, { status: 400 });
  }

  const parsed = fetchPageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid URL" }, { status: 400 });
  }

  const { url } = parsed.data;
  if (!isSafePublicHttpUrl(url)) {
    return NextResponse.json(
      { message: "Only public http/https URLs are allowed." },
      { status: 400 },
    );
  }

  const text = await fetchPageExcerpt(url, req.signal);
  if (!text) {
    return NextResponse.json(
      { message: "Could not read readable text from this page." },
      { status: 502 },
    );
  }

  return NextResponse.json({ url, text });
}
