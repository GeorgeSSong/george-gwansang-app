import { isBeautyMode, type BeautyMode } from "./beautify";
import type { AnalysisResult } from "./types";

/**
 * 결과·사진은 서버에 저장하지 않고, 이 브라우저의 localStorage에 30일간 보관합니다.
 * (다시 들어오면 결과창으로 바로 이어집니다. 사진은 화면 미리보기·결과 카드·사주 정보
 *  보완 재분석에만 사용되고, 분석 요청 시에만 원본 압축본이 전송됩니다.)
 */
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
type Wrapped<T> = { savedAt: number; value: T };
function wrap<T>(value: T): string { return JSON.stringify({ savedAt: Date.now(), value } satisfies Wrapped<T>); }
function unwrap<T>(raw: string): T | null {
  try {
    const parsed = JSON.parse(raw) as Wrapped<T> | T;
    if (parsed && typeof parsed === "object" && "savedAt" in parsed && "value" in parsed) {
      const w = parsed as Wrapped<T>;
      return Date.now() - w.savedAt <= TTL_MS ? w.value : null;
    }
    return parsed as T; // 구버전(sessionStorage) 형식
  } catch { return null; }
}
function readRaw(key: string): string | null {
  const local = localStorage.getItem(key);
  if (local) return local;
  const legacy = sessionStorage.getItem(key);
  if (legacy) { try { localStorage.setItem(key, wrap(unwrap(legacy))); } catch {} }
  return legacy;
}
function clearAll(): void { [KEY, PHOTO_KEY, BEAUTY_KEY].forEach(k=>{localStorage.removeItem(k);sessionStorage.removeItem(k);}); }
const KEY = "gwansang:last-result:v1";
const PHOTO_KEY = "gwansang:last-photo:v1";
const BEAUTY_KEY = "gwansang:last-beauty:v1";

export function saveLastResult(result: AnalysisResult): void {
  try {
    if (typeof window === "undefined") return;
    localStorage.setItem(KEY, wrap(result));
  } catch {
    // 저장 공간이 부족하거나 시크릿 모드에서 막힌 경우는 조용히 무시
  }
}

export function loadLastResult(): AnalysisResult | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = readRaw(KEY);
    if (!raw) return null;
    const parsed = unwrap<Partial<AnalysisResult>>(raw); if (!parsed) { clearAll(); return null; }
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
    localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** 분석에 보낸 압축본 사진을 이 브라우저에 30일 보관 (결과 화면 미리보기·공유 카드·사주 보완 재분석용) */
export function saveLastPhoto(dataUrl: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (!dataUrl) {
      localStorage.removeItem(PHOTO_KEY); localStorage.removeItem(PHOTO_KEY); sessionStorage.removeItem(PHOTO_KEY);
      return;
    }
    localStorage.setItem(PHOTO_KEY, wrap(dataUrl));
  } catch {
    // 저장 공간 부족 등은 조용히 무시
  }
}

export function loadLastPhoto(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = readRaw(PHOTO_KEY);
    if (!raw) return null;
    const value = raw.startsWith("data:image/") ? raw : unwrap<string>(raw);
    if (!value || !value.startsWith("data:image/")) { clearAll(); return null; }
    return value;
  } catch {
    return null;
  }
}

export function clearLastPhoto(): void {
  try {
    if (typeof window === "undefined") return;
    localStorage.removeItem(PHOTO_KEY); localStorage.removeItem(PHOTO_KEY); sessionStorage.removeItem(PHOTO_KEY);
  } catch {
    // ignore
  }
}

/** 선택한 뷰티 프리셋(radiant/sharp/natural/original)을 이 브라우저에 보관 */
export function saveLastBeautyMode(mode: BeautyMode): void {
  try {
    if (typeof window === "undefined") return;
    localStorage.setItem(BEAUTY_KEY, wrap(mode));
  } catch {
    // ignore
  }
}

export function loadLastBeautyMode(): BeautyMode | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = readRaw(BEAUTY_KEY);
    const value = raw ? (isBeautyMode(raw) ? raw : unwrap<string>(raw)) : null;
    return isBeautyMode(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearLastBeautyMode(): void {
  try {
    if (typeof window === "undefined") return;
    localStorage.removeItem(BEAUTY_KEY); sessionStorage.removeItem(BEAUTY_KEY);
  } catch {
    // ignore
  }
}
