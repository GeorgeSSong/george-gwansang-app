import type { AnalysisResult } from "./types";

/**
 * 결과는 서버에 저장하지 않고, 현재 브라우저 탭의 sessionStorage에만 임시 보관합니다.
 * (탭을 닫으면 사라지며, 얼굴 사진은 저장 대상에 포함되지 않습니다.)
 */
const KEY = "gwansang:last-result:v1";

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
      !parsed.saju ||
      !parsed.fortunes ||
      !Array.isArray(parsed.features)
    ) {
      return null;
    }
    return parsed as AnalysisResult;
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
