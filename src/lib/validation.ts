import { z } from "zod";

export const MAX_IMAGE_BYTES = 700 * 1024; // 클라이언트는 300KB 이하로 압축 전송, 서버는 여유 있게 700KB까지 허용
export const IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * 분석 요청 스키마.
 * - 사진(image)만 있으면 바로 분석이 진행됩니다.
 * - 이름·성별·생년월일·태어난 시간·관심 분야는 모두 선택 입력이며, 비어 있으면 기본값으로 처리합니다.
 * - 생년월일이 비어 있으면(null/빈 문자열) 사주 계산 없이 관상 단독 분석을 진행합니다.
 */
export const analyzeRequestSchema = z.object({
  image: z
    .string()
    .min(32, "얼굴 사진을 선택해 주세요.")
    .max(2_000_000, "사진 용량이 너무 커요. 다시 선택해 주세요.")
    .regex(IMAGE_DATA_URL_REGEX, "지원하지 않는 이미지 형식이에요. JPEG·PNG·WebP 사진을 선택해 주세요."),
  name: z
    .string()
    .trim()
    .max(16, "이름(닉네임)은 16자 이하로 입력해 주세요.")
    .optional()
    .default(""),
  gender: z
    .enum(["female", "male", "unspecified"], {
      message: "성별을 선택해 주세요.",
    })
    .optional()
    .default("unspecified"),
  /** 빈 문자열·null·미포함 모두 허용. 형식 검증은 ""도 통과시키고 라우트에서 null 로 정리합니다. */
  birthDate: z
    .string()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "생년월일을 올바르게 입력해 주세요.")
    .nullable()
    .optional(),
  calendarType: z
    .enum(["solar", "lunar"], {
      message: "양력·음력 중 하나를 선택해 주세요.",
    })
    .optional()
    .default("solar"),
  isLeapMonth: z.boolean().optional().default(false),
  /** 빈 문자열·null·미포함 모두 허용. 형식 검증은 ""도 통과시키고 라우트에서 null 로 정리합니다. */
  birthTime: z
    .string()
    .regex(/^(\d{2}:\d{2})?$/, "태어난 시간을 올바르게 입력해 주세요.")
    .nullable()
    .optional(),
  focus: z
    .enum(["wealth", "love", "career", "overall"], {
      message: "관심 분야를 선택해 주세요.",
    })
    .optional()
    .default("overall"),
  demo: z.boolean().optional().default(false),
  locale: z.enum(["ko", "en", "ja", "zh"]).optional().default("ko"),
});

export type AnalyzeRequestParsed = z.infer<typeof analyzeRequestSchema>;

/** 빈 문자열·공백·null 을 null 로 정리 (생년월일·태어난 시간 공통) */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "입력값을 다시 확인해 주세요.";
}

export function dataUrlByteLength(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return 0;
  const base64 = dataUrl.slice(comma + 1);
  let padding = 0;
  if (base64.endsWith("==")) padding = 2;
  else if (base64.endsWith("=")) padding = 1;
  return Math.floor((base64.length * 3) / 4) - padding;
}
