"use client";

/** 인연 얼굴 유료 그리기 권리 — 이 브라우저(localStorage). 실결제 오픈 시 서버 검증 필요. */
const KEY = "gwansang:soulmate:v1";
export const SOULMATE_EVENT = "gwansang:soulmate-updated";
interface State { credits: number; used: number; paymentIds: string[] }
function load(): State {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { credits: 0, used: 0, paymentIds: [] };
    const p = JSON.parse(raw) as Partial<State>;
    return { credits: Math.max(0, Math.floor(p.credits ?? 0)), used: Math.max(0, Math.floor(p.used ?? 0)),
      paymentIds: Array.isArray(p.paymentIds) ? p.paymentIds.filter((v): v is string => typeof v === "string") : [] };
  } catch { return { credits: 0, used: 0, paymentIds: [] }; }
}
function save(s: State) {
  try { window.localStorage.setItem(KEY, JSON.stringify(s)); window.dispatchEvent(new Event(SOULMATE_EVENT)); } catch {}
}
export function soulmateCreditsLeft(): number { const s = load(); return Math.max(0, s.credits - s.used); }
export function grantSoulmateCredit(paymentId: string, credits = 1): boolean {
  const s = load();
  if (paymentId && s.paymentIds.includes(paymentId)) return false;
  s.credits += Math.max(1, Math.floor(credits));
  if (paymentId) s.paymentIds.push(paymentId);
  save(s); return true;
}
export function consumeSoulmateCredit(): number {
  const s = load(); s.used += 1; save(s); return soulmateCreditsLeft();
}

/**
 * 유료로 그린 인연 얼굴 보관 — 결과와 함께 이 브라우저에 30일 저장해
 * 나갔다 재접속해도 무료 샘플로 돌아가지 않게 한다.
 * 결과 식별자(resultKey)에 묶어 두므로 새 촬영 결과에는 이전 이미지가 뜨지 않고,
 * 새 촬영 시 clearPaidSoulmateImage()로 명시적으로도 지운다.
 */
const IMAGE_KEY = "gwansang:soulmate-image:v1";
const IMAGE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export interface PaidSoulmateImage {
  resultKey: string;
  partner: "female" | "male";
  image: string;
  savedAt: number;
  /** 이번 유료 그리기에서 지급된 무료 재생성 1회를 이미 썼는지 — 유료로 다시 그리면 새로 지급 */
  freeRegenUsed?: boolean;
  /** 마지막으로 그린 인연 나이대 (20/30/40/50/60) — 재접속 시 선택 복원 */
  ageDecade?: number;
}
export function savePaidSoulmateImage(
  resultKey: string,
  partner: "female" | "male",
  image: string,
  freeRegenUsed = false,
  ageDecade?: number,
): boolean {
  try {
    const record: PaidSoulmateImage = { resultKey, partner, image, savedAt: Date.now(), freeRegenUsed, ageDecade };
    window.localStorage.setItem(IMAGE_KEY, JSON.stringify(record));
    return loadPaidSoulmateImage(resultKey)?.image === image;
  } catch {
    return false;
  }
}
export function loadPaidSoulmateImage(resultKey: string): PaidSoulmateImage | null {
  try {
    const raw = window.localStorage.getItem(IMAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PaidSoulmateImage>;
    if (
      typeof p.image !== "string" ||
      !p.image.startsWith("data:image/") ||
      (p.partner !== "female" && p.partner !== "male") ||
      typeof p.savedAt !== "number" ||
      Date.now() - p.savedAt > IMAGE_TTL_MS
    ) {
      clearPaidSoulmateImage();
      return null;
    }
    // 다른 결과(새 촬영 등)의 이미지는 보여주지 않는다.
    if (p.resultKey !== resultKey) return null;
    return p as PaidSoulmateImage;
  } catch {
    return null;
  }
}
export function clearPaidSoulmateImage(): void {
  try { window.localStorage.removeItem(IMAGE_KEY); } catch {}
}
/**
 * 결제 대기 중인 인연 그리기 의도 — 결제 전에 선택한 나이대·상대 성별을 저장해
 * 모바일 간편결제 리다이렉트로 나갔다 돌아와도 선택이 유지되게 한다.
 * (저장하지 않으면 복귀 시 기존 저장 이미지의 나이대로 돌아가거나,
 *  이미 그려진 이미지가 있다는 이유로 자동 생성이 건너뛰어진다.)
 */
const PENDING_KEY = "gwansang:soulmate-pending:v1";
const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
export interface PendingSoulmateDraw {
  resultKey: string;
  partner: "female" | "male";
  /** 결제 전에 고른 인연 나이대 (20/30/40/50/60). 첫 그리기면 없을 수 있다. */
  ageDecade?: number;
  /** 결제 전 결과 화면 스크롤 위치 — 복귀 후 인연 섹션으로 되돌리기 위함 */
  scrollY?: number;
  createdAt: number;
}
export function savePendingSoulmateDraw(
  draw: Omit<PendingSoulmateDraw, "createdAt">,
): void {
  try {
    const record: PendingSoulmateDraw = { ...draw, createdAt: Date.now() };
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(record));
  } catch {}
}
export function loadPendingSoulmateDraw(resultKey: string): PendingSoulmateDraw | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PendingSoulmateDraw>;
    if (
      (p.partner !== "female" && p.partner !== "male") ||
      typeof p.createdAt !== "number" ||
      Date.now() - p.createdAt > PENDING_TTL_MS ||
      p.resultKey !== resultKey
    ) {
      clearPendingSoulmateDraw();
      return null;
    }
    return p as PendingSoulmateDraw;
  } catch {
    return null;
  }
}
export function clearPendingSoulmateDraw(): void {
  try { window.localStorage.removeItem(PENDING_KEY); } catch {}
}

/** 같은 사진으로 사주만 보완 재분석해 결과 식별자가 바뀔 때 이미지를 이어준다. */
export function migratePaidSoulmateImage(fromKey: string, toKey: string): void {
  if (fromKey === toKey) return;
  const saved = loadPaidSoulmateImage(fromKey);
  if (saved) savePaidSoulmateImage(toKey, saved.partner, saved.image, saved.freeRegenUsed ?? false, saved.ageDecade);
}
