import { isBeautyMode, type BeautyMode } from "./beautify";
import type { AnalysisResult } from "./types";

/**
 * 결과·사진은 서버에 저장하지 않고, 현재 브라우저 탭의 sessionStorage에만 임시 보관합니다.
 * (탭을 닫으면 함께 사라집니다. 사진은 화면 미리보기·결과 카드·사주 정보 보완 재분석에만
 *  사용되고 어디에도 업로드되지 않으며, 분석 요청 시에만 원본 압축본이 전송됩니다.)
 */
const KEY = "gwansang:last-result:v1";
const PHOTO_KEY = "gwansang:last-photo:v1";
const BEAUTY_KEY = "gwansang:last-beauty:v1";

export function saveLastResult(result: AnalysisResult): void {
  try {
    if (typeof window === "undefined") return;
    sessionStorage.setItem(KEY, JSON.stringify(result));
  } catch {
    // 저장 공간이 부족하거나 시크릿 모드에서 막힌 경우는 조용히 무시
  }
}

export function loadLastResult(): AnalysisResult | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AnalysisResult> | null;
    if (
      !parsed ||
      typeof parsed.title !== "string" ||
      typeof parsed.score !== "number" ||
      !parsed.fortunes ||
      !Array.isArray(parsed.features) ||
      !parsed.profile
    ) {
      return null;
    }
    // 사진만으로 본 리포트는 saju 가 null 일 수 있으므로 존재 여부로 거르지 않습니다.
    return { ...(parsed as AnalysisResult), saju: parsed.saju ?? null };
  } catch {
    return null;
  }
}

export function clearLastResult(): void {
  try {
    if (typeof window === "undefined") return;
    sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** 분석에 보낸 압축본 사진을 현재 탭에만 보관 (결과 화면 미리보기·공유 카드·사주 보완 재분석용) */
export function saveLastPhoto(dataUrl: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (!dataUrl) {
      sessionStorage.removeItem(PHOTO_KEY);
      return;
    }
    sessionStorage.setItem(PHOTO_KEY, dataUrl);
  } catch {
    // 저장 공간 부족 등은 조용히 무시
  }
}

export function loadLastPhoto(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = sessionStorage.getItem(PHOTO_KEY);
    if (!raw || !raw.startsWith("data:image/")) return null;
    return raw;
  } catch {
    return null;
  }
}

export function clearLastPhoto(): void {
  try {
    if (typeof window === "undefined") return;
    sessionStorage.removeItem(PHOTO_KEY);
  } catch {
    // ignore
  }
}

/** 선택한 뷰티 프리셋(radiant/sharp/natural/original)을 현재 탭에만 보관 */
export function saveLastBeautyMode(mode: BeautyMode): void {
  try {
    if (typeof window === "undefined") return;
    sessionStorage.setItem(BEAUTY_KEY, mode);
  } catch {
    // ignore
  }
}

export function loadLastBeautyMode(): BeautyMode | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = sessionStorage.getItem(BEAUTY_KEY);
    return isBeautyMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function clearLastBeautyMode(): void {
  try {
    if (typeof window === "undefined") return;
    sessionStorage.removeItem(BEAUTY_KEY);
  } catch {
    // ignore
  }
}
