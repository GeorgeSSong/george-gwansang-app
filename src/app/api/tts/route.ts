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

  // 문장 단위 분할 + 답변 도착 시 미리 생성이라 호출 수가 늘어난다.
  const rate = checkRateLimit(`tts:${clientIp(request)}`, 60);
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
    : ["tts-1", "gpt-4o-mini-tts"]; // tts-1이 첫 소리까지 훨씬 빠르다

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
          // 밝고 파이팅 넘치는 톤: shimmer + 조금 빠른 속도.
          voice: process.env.OPENAI_TTS_VOICE || "shimmer",
          input: text,
          response_format: "mp3",
          speed: 1.15,
          ...(model.includes("gpt-4o")
            ? {
                instructions:
                  "밝고 활기찬 젊은 여성 목소리로, 톤을 높여 파이팅 넘치고 응원하듯 경쾌하게 읽어주세요. 느리거나 낮은 톤은 피하세요.",
              }
            : {}),
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!response.ok || !response.body) {
        console.error("[api/tts] upstream", model, response.status);
        continue;
      }
      // 다 만들 때까지 기다리지 않고 생성되는 대로 흘려보낸다.
      return new NextResponse(response.body, {
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "no-store",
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
