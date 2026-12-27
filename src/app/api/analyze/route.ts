import { NextResponse } from "next/server";
import { SITE_CONFIG } from "@/config/site";
import { buildDemoAnalysis } from "@/lib/demo-analysis";
import {
  FACE_REJECTION_CODE,
  FACE_REJECTION_MESSAGE,
  MULTIPLE_FACES_CODE,
  MULTIPLE_FACES_MESSAGE,
  sanitizeRejectionDetail,
} from "@/lib/face-rejection";
import { analyzeWithOpenAi, FaceRejectedError, OpenAiError } from "@/lib/openai";
import { checkRateLimit } from "@/lib/rate-limit";
import { computeSaju, SajuInputError } from "@/lib/saju";
import type { AnalysisResult, SajuSummary } from "@/lib/types";
import {
  analyzeRequestSchema,
  dataUrlByteLength,
  firstIssueMessage,
  MAX_IMAGE_BYTES,
  normalizeOptionalText,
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
 * - 얼굴 사진(data URL)만으로 AI 관상 리포트를 JSON으로 반환합니다.
 * - 이름·생년월일·태어난 시간·성별·관심 분야는 선택 입력입니다.
 *   · 이름이 비면 기본 호칭("회원님")으로 표시합니다.
 *   · 생년월일이 있으면 사주 팔자·오행을 계산해 관상과 결합 분석하고,
 *     없으면 사주 없이 관상철학(이목구비·기운·아키타입·타임라인)만으로 분석합니다.
 * - 사진은 메모리에서만 사용하며 어디에도 저장/로깅하지 않습니다.
 * - OPENAI_API_KEY 가 없거나 demo=true 이면 샘플 데모 결과를 반환합니다.
 * - AI가 사진을 사람 얼굴이 아닌(동물·사물·풍경·캐릭터·빈 이미지 등) 것으로 판별하면
 *   관상 결과를 만들지 않고 422 { error, code: "NOT_HUMAN_FACE", detail } 로 반려합니다.
 *   (demo=true 체험 모드는 사진 판별 없이 기존처럼 동작합니다.)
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

    // 공백만 있는 생년월일·태어난 시간은 미입력(null)으로 취급
    if (body && typeof body === "object" && !Array.isArray(body)) {
      const record = body as Record<string, unknown>;
      if (typeof record.birthDate === "string" && record.birthDate.trim() === "") {
        record.birthDate = null;
      }
      if (typeof record.birthTime === "string" && record.birthTime.trim() === "") {
        record.birthTime = null;
      }
    }

    const parsed = analyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(400, firstIssueMessage(parsed.error));
    }
    const data = parsed.data;
    const birthDate = normalizeOptionalText(data.birthDate);
    const birthTime = birthDate ? normalizeOptionalText(data.birthTime) : null;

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

    // 생년월일을 입력한 경우에만 사주를 계산 (음력 변환 실패·미래 날짜 등은 400으로 안내)
    let saju: SajuSummary | null = null;
    if (birthDate) {
      try {
        saju = computeSaju({
          birthDate,
          calendarType: data.calendarType,
          isLeapMonth: data.isLeapMonth,
          birthTime,
        });
      } catch (error) {
        if (error instanceof SajuInputError) {
          return errorResponse(400, error.message);
        }
        throw error;
      }
    }

    const displayName = data.name.trim() || SITE_CONFIG.defaultName;

    const url = new URL(request.url);
    const wantsDemo = data.demo === true || url.searchParams.get("demo") === "1";
    const hasKey = Boolean(process.env.OPENAI_API_KEY);
    const useDemo = wantsDemo || !hasKey;

    const profileInput = {
      name: displayName,
      gender: data.gender,
      focus: data.focus,
      birthDate,
      calendarType: data.calendarType,
      birthTimeKnown: Boolean(birthTime),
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
          name: displayName,
          birthDate,
          isLeapMonth: data.isLeapMonth,
          birthTime,
        },
        saju,
      });
      return NextResponse.json({ result } satisfies { result: AnalysisResult }, {
        status: 200,
        headers: NO_STORE,
      });
    } catch (error) {
      // 2차 사람 얼굴 검증 반려 — 관상 결과를 내려주지 않고 422로 안내
      if (error instanceof FaceRejectedError) {
        const detail = sanitizeRejectionDetail(error.reason);
        // 사진·키 등 민감 정보는 남기지 않고 짧은 사유만 기록
        console.warn("[api/analyze] 사람 얼굴 아님 반려:", detail ?? "사유 미제공");
        return NextResponse.json(
          {
            error: error.kind === "multiple_faces" ? MULTIPLE_FACES_MESSAGE : FACE_REJECTION_MESSAGE,
            code: error.kind === "multiple_faces" ? MULTIPLE_FACES_CODE : FACE_REJECTION_CODE,
            detail,
          },
          { status: 422, headers: NO_STORE },
        );
      }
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
