import { NextResponse } from "next/server";
import { buildDemoAnalysis } from "@/lib/demo-analysis";
import { analyzeWithOpenAi, OpenAiError } from "@/lib/openai";
import { checkRateLimit } from "@/lib/rate-limit";
import { computeSaju, SajuInputError } from "@/lib/saju";
import type { AnalysisResult } from "@/lib/types";
import {
  analyzeRequestSchema,
  dataUrlByteLength,
  firstIssueMessage,
  MAX_IMAGE_BYTES,
} from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(status: number, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: message }, { status, headers: { ...NO_STORE, ...headers } });
}

function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * POST /api/analyze
 * - 얼굴 사진(data URL)과 생년월일·사주 정보를 받아 AI 관상·사주 리포트를 JSON으로 반환합니다.
 * - 사진은 메모리에서만 사용하며 어디에도 저장/로깅하지 않습니다.
 * - OPENAI_API_KEY 가 없거나 demo=true 이면 샘플 데모 결과를 반환합니다.
 */
export async function POST(request: Request) {
  try {
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (contentLength > 3_000_000) {
      return errorResponse(413, "사진 용량이 너무 커요. 다시 촬영하거나 다른 사진을 선택해 주세요.");
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, "요청 형식을 읽지 못했어요.");
    }

    const parsed = analyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(400, firstIssueMessage(parsed.error));
    }
    const data = parsed.data;

    const imageBytes = dataUrlByteLength(data.image);
    if (imageBytes === 0 || imageBytes > MAX_IMAGE_BYTES) {
      return errorResponse(
        413,
        "사진 용량이 너무 커요. 다시 촬영하거나 다른 사진을 선택해 주세요.",
      );
    }

    const rate = checkRateLimit(`analyze:${clientIp(request)}`);
    if (!rate.ok) {
      return errorResponse(429, "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.", {
        "Retry-After": String(rate.retryAfterSec),
      });
    }

    // 사주 계산 (음력 변환 실패·미래 날짜 등은 400으로 안내)
    let saju;
    try {
      saju = computeSaju({
        birthDate: data.birthDate,
        calendarType: data.calendarType,
        isLeapMonth: data.isLeapMonth,
        birthTime: data.birthTime,
      });
    } catch (error) {
      if (error instanceof SajuInputError) {
        return errorResponse(400, error.message);
      }
      throw error;
    }

    const url = new URL(request.url);
    const wantsDemo = data.demo === true || url.searchParams.get("demo") === "1";
    const hasKey = Boolean(process.env.OPENAI_API_KEY);
    const useDemo = wantsDemo || !hasKey;

    const profileInput = {
      name: data.name,
      gender: data.gender,
      focus: data.focus,
      birthDate: data.birthDate,
      calendarType: data.calendarType,
      birthTimeKnown: Boolean(data.birthTime),
    };

    if (useDemo) {
      const result = buildDemoAnalysis(profileInput, saju);
      if (wantsDemo && hasKey) {
        // 키는 있지만 사용자가 데모 체험을 명시적으로 요청한 경우
        result.meta = {
          ...result.meta,
          notice:
            "데모 체험 모드예요. 사진은 AI(OpenAI)로 전송되지 않았고, 입력값 기반의 샘플 리포트를 보여드립니다.",
        };
      }
      return NextResponse.json({ result } satisfies { result: AnalysisResult }, {
        status: 200,
        headers: NO_STORE,
      });
    }

    try {
      const result = await analyzeWithOpenAi({
        request: {
          ...data,
          isLeapMonth: data.isLeapMonth,
          birthTime: data.birthTime,
        },
        saju,
      });
      return NextResponse.json({ result } satisfies { result: AnalysisResult }, {
        status: 200,
        headers: NO_STORE,
      });
    } catch (error) {
      const message = error instanceof OpenAiError ? error.message : "unknown error";
      // 사진·키 등 민감 정보는 남기지 않고 오류 메시지만 기록
      console.error("[api/analyze] OpenAI 분석 실패:", message.slice(0, 200));
      return errorResponse(
        502,
        "AI 분석에 실패했어요. 잠시 후 다시 시도해 주세요.",
      );
    }
  } catch (error) {
    console.error(
      "[api/analyze] 처리 중 오류:",
      error instanceof Error ? error.message.slice(0, 200) : "unknown",
    );
    return errorResponse(500, "분석 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
  }
}

export async function GET() {
  return errorResponse(405, "POST 요청만 지원합니다.");
}
