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
  // 톤 지시(instructions)가 먹는 모델을 먼저 쓴다. tts-1은 지시를 무시해
  // 낮은 톤으로 나왔다. 첫 조각이 28자로 짧아 첫 소리 지연은 작다.
  const models = ["gpt-4o-mini-tts", "tts-1"];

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
          // marin: 가장 젊고 상큼한 여성 목소리. nova/coral은 중후하다는
          // 피드백이 반복돼 교체. tts-1은 marin 미지원이라 shimmer(가장 밝음).
          voice: model.includes("gpt-4o") ? "marin" : "shimmer",
          input: text,
          response_format: "mp3",
          speed: 1.12,
          ...(model.includes("gpt-4o")
            ? {
                instructions:
                  "Voice: a fresh, bubbly Korean woman in her early 20s — like a cheerful young idol or a bright cafe barista greeting a friend. Speak Korean with native pronunciation. Pitch: noticeably high, light, and sweet, with a constant smile in the voice. Tone: 상큼하고 발랄하게 — sparkling, playful, full of energy, with lively rising intonation at the ends of phrases, like an excited young woman sharing good news. Pace: brisk and bouncy, never dragging. Absolutely avoid: low pitch, husky or throaty resonance, mature/ajumma-like tone, slow or solemn delivery, flat announcer reading. She must sound young, pretty, and refreshing — the opposite of 중후한 목소리.",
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
