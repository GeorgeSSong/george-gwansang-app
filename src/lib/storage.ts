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
/** local/session 중 더 최근에 저장된 값을 고릅니다 (폴백 저장이 옛 값에 가려지지 않게) */
function newestRaw(key: string): string | null {
  const candidates = [localStorage.getItem(key), sessionStorage.getItem(key)].filter(
    (v): v is string => Boolean(v),
  );
  if (!candidates.length) return null;
  const savedAt = (raw: string): number => {
    try {
      const p = JSON.parse(raw) as { savedAt?: unknown };
      return typeof p?.savedAt === "number" ? p.savedAt : 0;
    } catch { return 0; }
  };
  return candidates.sort((a, b) => savedAt(b) - savedAt(a))[0];
}
function clearAll(): void { [KEY, PHOTO_KEY, BEAUTY_KEY, AGE_PHOTO_KEY].forEach(k=>{localStorage.removeItem(k);sessionStorage.removeItem(k);}); }
const KEY = "gwansang:last-result:v1";
const PHOTO_KEY = "gwansang:last-photo:v1";
const BEAUTY_KEY = "gwansang:last-beauty:v1";
const AGE_PHOTO_KEY = "gwansang:age-photo:v1";

/** 결과 1건을 구분하는 식별자 — 새 촬영 결과와 이전 결과를 섞지 않기 위함 */
export function resultIdentity(result: AnalysisResult): string {
  return `${result.meta?.generatedAt ?? ""}|${result.score}`;
}

export function saveLastResult(result: AnalysisResult): boolean {
  if (typeof window === "undefined") return false;
  const raw = wrap(result);
  // 옛 결과를 먼저 지워 저장 공간을 확보하고, 저장 후 읽어 검증합니다.
  // (저장이 조용히 실패하면 이전 사람 결과가 그대로 뜨는 버그가 됩니다.)
  try { localStorage.removeItem(KEY); } catch {}
  try { sessionStorage.removeItem(KEY); } catch {}
  try {
    localStorage.setItem(KEY, raw);
    const back = loadLastResult();
    if (back && resultIdentity(back) === resultIdentity(result)) return true;
  } catch {}
  try {
    sessionStorage.setItem(KEY, raw);
    const back = loadLastResult();
    return Boolean(back && resultIdentity(back) === resultIdentity(result));
  } catch {
    return false;
  }
}

export function loadLastResult(): AnalysisResult | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = newestRaw(KEY);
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
    const raw = wrap(dataUrl);
    try { localStorage.removeItem(PHOTO_KEY); } catch {}
    try { sessionStorage.removeItem(PHOTO_KEY); } catch {}
    try { localStorage.setItem(PHOTO_KEY, raw); }
    catch { try { sessionStorage.setItem(PHOTO_KEY, raw); } catch {} }
  } catch {
    // 저장 공간 부족 등은 조용히 무시
  }
}

export function loadLastPhoto(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = newestRaw(PHOTO_KEY);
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

/** 나이 변환 전용 입력본(얼굴 중심 정사각·1024px 고품질) — 분석용 768px 압축본과 별도 보관 */
export function saveAgePhoto(dataUrl: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (!dataUrl) { localStorage.removeItem(AGE_PHOTO_KEY); sessionStorage.removeItem(AGE_PHOTO_KEY); return; }
    const raw = wrap(dataUrl);
    try { localStorage.removeItem(AGE_PHOTO_KEY); } catch {}
    try { sessionStorage.removeItem(AGE_PHOTO_KEY); } catch {}
    try { localStorage.setItem(AGE_PHOTO_KEY, raw); }
    catch { try { sessionStorage.setItem(AGE_PHOTO_KEY, raw); } catch {} }
  } catch { /* 용량 부족 시 조용히 무시 — 변환 시 압축본 폴백 */ }
}

export function loadAgePhoto(): string | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = newestRaw(AGE_PHOTO_KEY);
    if (!raw) return null;
    const value = raw.startsWith("data:image/") ? raw : unwrap<string>(raw);
    return value && value.startsWith("data:image/") ? value : null;
  } catch { return null; }
}

export function clearAgePhoto(): void {
  try {
    if (typeof window === "undefined") return;
    localStorage.removeItem(AGE_PHOTO_KEY); sessionStorage.removeItem(AGE_PHOTO_KEY);
  } catch { /* ignore */ }
}
