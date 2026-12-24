import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * POST /api/tts — 상담 결과 음성 듣기.
 * iOS 인앱 브라우저에서 speechSynthesis가 무음으로 끝나는 경우가 있어
 * 서버(OpenAI TTS)에서 mp3를 만들어 오디오로 재생한다.
 * 키가 없거나 실패하면 클라이언트가 speechSynthesis로 폴백한다.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const record = (body ?? {}) as Record<string, unknown>;
  const text = typeof record.text === "string" ? record.text.trim().slice(0, 1500) : "";
  if (text.length < 2) {
    return NextResponse.json({ error: "text required" }, { status: 400 });
  }

  const rate = checkRateLimit(`tts:${clientIp(request)}`, 20);
  if (!rate.ok) {
    return NextResponse.json(
      { error: "too many requests" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } },
    );
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "tts unavailable" }, { status: 503 });
  }
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const models = process.env.OPENAI_TTS_MODEL
    ? [process.env.OPENAI_TTS_MODEL]
    : ["gpt-4o-mini-tts", "tts-1"];

  for (const model of models) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    try {
      const response = await fetch(`${baseUrl}/audio/speech`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          voice: process.env.OPENAI_TTS_VOICE || "nova",
          input: text,
          response_format: "mp3",
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok || !response.body) {
        console.error("[api/tts] upstream", model, response.status);
        continue;
      }
      const audio = await response.arrayBuffer();
      if (audio.byteLength === 0) continue;
      return new NextResponse(audio, {
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "no-store",
          "Content-Length": String(audio.byteLength),
        },
      });
    } catch (error) {
      console.error(
        "[api/tts] error",
        model,
        error instanceof Error ? error.message.slice(0, 160) : "unknown",
      );
    } finally {
      clearTimeout(timeout);
    }
  }
  return NextResponse.json({ error: "tts failed" }, { status: 502 });
}

export async function GET() {
  return NextResponse.json({ error: "POST only" }, { status: 405 });
}
