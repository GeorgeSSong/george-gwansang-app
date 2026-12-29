/**
 * 사람 얼굴 판별·반려 공용 문구/타입.
 * - 클라이언트 1차 검사(src/lib/face-check.ts)와 서버 2차 AI Vision 검사(src/lib/openai.ts)가
 *   같은 반려 코드·안내 문구를 쓰도록 한곳에 모았습니다.
 */

export const FACE_REJECTION_CODE = "NOT_HUMAN_FACE";
export const MULTIPLE_FACES_CODE = "MULTIPLE_FACES";
export const MULTIPLE_FACES_MESSAGE =
  "여러 사람이 함께 나온 사진이에요. 정확한 관상 분석을 위해 한 사람만 찍어 주세요.";

export const FACE_REJECTION_TITLE = "사람 얼굴이 제대로 인식되지 않았어요";

export const FACE_REJECTION_MESSAGE =
  "사람 얼굴이 제대로 인식되지 않았어요. 동물·사물·풍경 대신 사람 얼굴이 또렷하게 나온 사진으로 다시 찍거나 올려 주세요.";

export const FACE_REJECTION_TIP =
  "정면을 바라보고 얼굴이 화면 가운데에 크게 나온 밝은 사진이 가장 잘 인식돼요.";

export interface FaceRejection {
  code: typeof FACE_REJECTION_CODE | typeof MULTIPLE_FACES_CODE;
  message: string;
  /** AI·1차 검사가 알려준 짧은 사유 (없으면 null) */
  detail: string | null;
  /** client = 사진 선택 직후 1차 검사, server = AI Vision 2차 검사 */
  source: "client" | "server";
  /** 1차 검사에서 걸린 세부 코드 (분석용) */
  reason?: string;
}

/** AI가 돌려준 반려 사유를 화면에 보여도 안전한 짧은 한 줄로 정리합니다. */
export function sanitizeRejectionDetail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim().slice(0, 80);
  return cleaned.length >= 2 ? cleaned : null;
}
