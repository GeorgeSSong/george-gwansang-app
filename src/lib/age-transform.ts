"use client";

/**
 * 내 미래 모습 보기 — 결제 권리·생성 이미지·결제 대기 의도 (이 브라우저 localStorage).
 *
 * 권리 모델:
 * - 유료 결제(3,900원/8,900원) 1회 = 내 모습 생성 1회 + 같은 나이대 인연 얼굴 재생성
 *   + 1회 무료 재생성 포함. 무료 재생성은 인연 얼굴 쪽 freeRegenUsed 플래그로 관리되며
 *   (src/lib/soulmate.ts), 내모습보기·인연 재생성 어느 쪽에 써도 함께 차감된다.
 * - 생성 실패 시 권리(유료 크레딧·무료 재생성)는 차감하지 않는다. 내 모습만 성공하고
 *   인연 재생성이 실패하면 이미지에 pendingPartner 를 남겨, 추가 결제 없이
 *   인연 얼굴만 이어서 그릴 수 있게 한다.
 * 실결제 오픈 시 서버 결제 검증이 필요하다 (인연 얼굴·상담권과 동일).
 */
const KEY = "gwansang:age-transform:v1";
export const AGE_TRANSFORM_EVENT = "gwansang:age-transform-updated";
interface State { credits: number; used: number; paymentIds: string[] }
function load(): State {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { credits: 0, used: 0, paymentIds: [] };
    const p = JSON.parse(raw) as Partial<State>;
    return {
      credits: Math.max(0, Math.floor(p.credits ?? 0)),
      used: Math.max(0, Math.floor(p.used ?? 0)),
      paymentIds: Array.isArray(p.paymentIds)
        ? p.paymentIds.filter((v): v is string => typeof v === "string")
        : [],
    };
  } catch { return { credits: 0, used: 0, paymentIds: [] }; }
}
function save(s: State) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
    window.dispatchEvent(new Event(AGE_TRANSFORM_EVENT));
  } catch {}
}
export function ageTransformCreditsLeft(): number {
  const s = load();
  return Math.max(0, s.credits - s.used);
}
export function grantAgeTransformCredit(paymentId: string, credits = 1): boolean {
  const s = load();
  if (paymentId && s.paymentIds.includes(paymentId)) return false;
  s.credits += Math.max(1, Math.floor(credits));
  if (paymentId) s.paymentIds.push(paymentId);
  save(s);
  return true;
}
export function consumeAgeTransformCredit(): number {
  const s = load();
  s.used += 1;
  save(s);
  return ageTransformCreditsLeft();
}

/**
 * 생성한 내 모습 이미지 보관 — 결과 식별자에 묶어 이 브라우저에 30일 저장한다.
 * 새 촬영 시 clearAgeTransformImage()로 지운다 (이전 사람 모습이 뜨면 안 된다).
 */
const IMAGE_KEY = "gwansang:age-transform-image:v1";
/** 나이대별 보관 v2 — 한 번 그린 나이대는 다시 결제하지 않고 저장 이미지를 그대로 본다. */
const IMAGES_KEY = "gwansang:age-transform-images:v2";
const IMAGE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export interface AgeTransformImage {
  resultKey: string;
  image: string;
  /** 그린 본인 나이대 (20/30/40/50/60/70) */
  decade: number;
  savedAt: number;
  /**
   * 내 모습은 그렸지만 함께 그릴 인연 얼굴이 실패한 상태.
   * entitlement 가 "paid"면 성공 시 유료 크레딧을 차감하고 무료 재생성을 새로 지급하고,
   * "free"면 성공 시 무료 재생성 1회를 차감한 것으로 표시한다.
   */
  pendingPartner?: { decade: number; entitlement: "paid" | "free" } | null;
}
interface AgeImagesRecord {
  resultKey: string;
  lastDecade: number;
  images: Record<string, AgeTransformImage>;
}
function readImagesRecord(): AgeImagesRecord | null {
  try {
    const raw = window.localStorage.getItem(IMAGES_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<AgeImagesRecord>;
      if (typeof p.resultKey === "string" && p.images && typeof p.images === "object") {
        const images: Record<string, AgeTransformImage> = {};
        for (const [k, v] of Object.entries(p.images)) {
          const e = v as Partial<AgeTransformImage>;
          if (
            typeof e.image === "string" && e.image.startsWith("data:image/") &&
            typeof e.decade === "number" && typeof e.savedAt === "number" &&
            Date.now() - e.savedAt <= IMAGE_TTL_MS
          ) images[k] = { ...(e as AgeTransformImage), resultKey: p.resultKey };
        }
        const decades = Object.values(images).map((e) => e.decade);
        if (decades.length) {
          const last = typeof p.lastDecade === "number" && images[String(p.lastDecade)]
            ? p.lastDecade : Math.max(...decades);
          return { resultKey: p.resultKey, lastDecade: last, images };
        }
      }
      window.localStorage.removeItem(IMAGES_KEY);
      return null;
    }
    // v1(최신 1장만 보관) 기록을 나이대별 보관으로 이전한다.
    const legacyRaw = window.localStorage.getItem(IMAGE_KEY);
    if (!legacyRaw) return null;
    const p = JSON.parse(legacyRaw) as Partial<AgeTransformImage>;
    if (
      typeof p.resultKey !== "string" || typeof p.image !== "string" ||
      !p.image.startsWith("data:image/") || typeof p.decade !== "number" ||
      typeof p.savedAt !== "number" || Date.now() - p.savedAt > IMAGE_TTL_MS
    ) {
      window.localStorage.removeItem(IMAGE_KEY);
      return null;
    }
    const record: AgeImagesRecord = {
      resultKey: p.resultKey,
      lastDecade: p.decade,
      images: { [String(p.decade)]: p as AgeTransformImage },
    };
    try { window.localStorage.setItem(IMAGES_KEY, JSON.stringify(record)); } catch {}
    return record;
  } catch {
    return null;
  }
}
function writeImagesRecord(record: AgeImagesRecord): boolean {
  // 용량 초과 시 방금 저장한 나이대를 제외하고 오래된 나이대부터 비우며 재시도한다.
  const entries = Object.values(record.images).sort((a, b) => b.savedAt - a.savedAt);
  for (let keep = entries.length; keep >= 1; keep--) {
    const kept = entries.slice(0, keep);
    if (!kept.some((e) => e.decade === record.lastDecade)) continue;
    const images: Record<string, AgeTransformImage> = {};
    for (const e of kept) images[String(e.decade)] = e;
    try {
      window.localStorage.setItem(IMAGES_KEY, JSON.stringify({ ...record, images }));
      return true;
    } catch { /* 오래된 것부터 줄여 재시도 */ }
  }
  return false;
}
export function saveAgeTransformImage(
  record: Omit<AgeTransformImage, "savedAt">,
): boolean {
  const existing = readImagesRecord();
  const images = existing && existing.resultKey === record.resultKey ? { ...existing.images } : {};
  images[String(record.decade)] = { ...record, savedAt: Date.now() };
  const ok = writeImagesRecord({ resultKey: record.resultKey, lastDecade: record.decade, images });
  return ok && loadAgeTransformImage(record.resultKey, record.decade)?.image === record.image;
}
/** decade 를 주면 그 나이대 저장본, 없으면 마지막으로 그린 나이대 저장본. */
export function loadAgeTransformImage(resultKey: string, decade?: number): AgeTransformImage | null {
  const record = readImagesRecord();
  if (!record || record.resultKey !== resultKey) return null;
  return record.images[String(decade ?? record.lastDecade)] ?? null;
}
/** 이미 그려 저장된 본인 나이대 목록 — 재결제 없이 바로 볼 수 있는 나이대. */
export function savedAgeTransformDecades(resultKey: string): number[] {
  const record = readImagesRecord();
  if (!record || record.resultKey !== resultKey) return [];
  return Object.values(record.images).map((e) => e.decade).sort((a, b) => a - b);
}
/** 손상(검은 화면 등)된 나이대 저장본만 제거 — 다른 나이대는 유지한다. */
export function removeAgeTransformImageDecade(resultKey: string, decade: number): boolean {
  const record = readImagesRecord();
  if (!record || record.resultKey !== resultKey || !record.images[String(decade)]) return false;
  const images = { ...record.images };
  delete images[String(decade)];
  const decades = Object.values(images).map((e) => e.decade);
  if (!decades.length) {
    try { window.localStorage.removeItem(IMAGES_KEY); } catch {}
    return true;
  }
  const lastDecade = record.lastDecade === decade ? Math.max(...decades) : record.lastDecade;
  return writeImagesRecord({ resultKey, images, lastDecade });
}
export function clearAgeTransformImage(): void {
  try {
    window.localStorage.removeItem(IMAGES_KEY);
    window.localStorage.removeItem(IMAGE_KEY);
  } catch {}
}
/** 같은 사진으로 사주만 보완 재분석해 결과 식별자가 바뀔 때 이미지를 이어준다. */
export function migrateAgeTransformImage(fromKey: string, toKey: string): void {
  if (fromKey === toKey) return;
  const record = readImagesRecord();
  if (!record || record.resultKey !== fromKey) return;
  const images: Record<string, AgeTransformImage> = {};
  for (const [k, e] of Object.entries(record.images)) images[k] = { ...e, resultKey: toKey };
  writeImagesRecord({ resultKey: toKey, lastDecade: record.lastDecade, images });
}

/**
 * 결제 대기 중인 내모습보기 의도 — 결제 전에 고른 나이대·인연 성별을 저장해
 * 모바일 간편결제 리다이렉트로 나갔다 돌아와도 선택 그대로 자동 생성하게 한다.
 */
const PENDING_KEY = "gwansang:age-transform-pending:v1";
const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
export interface PendingAgeTransformDraw {
  resultKey: string;
  /** 고른 본인 나이대 (20/30/40/50/60/70) */
  decade: number;
  partner: "female" | "male";
  /** 결제 전 결과 화면 스크롤 위치 — 복귀 후 모습보기 섹션으로 되돌리기 위함 */
  scrollY?: number;
  createdAt: number;
}
export function savePendingAgeTransformDraw(
  draw: Omit<PendingAgeTransformDraw, "createdAt">,
): void {
  try {
    const record: PendingAgeTransformDraw = { ...draw, createdAt: Date.now() };
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(record));
  } catch {}
}
export function loadPendingAgeTransformDraw(
  resultKey: string,
): PendingAgeTransformDraw | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PendingAgeTransformDraw>;
    if (
      typeof p.decade !== "number" ||
      (p.partner !== "female" && p.partner !== "male") ||
      typeof p.createdAt !== "number" ||
      Date.now() - p.createdAt > PENDING_TTL_MS ||
      p.resultKey !== resultKey
    ) {
      clearPendingAgeTransformDraw();
      return null;
    }
    return p as PendingAgeTransformDraw;
  } catch {
    return null;
  }
}
export function clearPendingAgeTransformDraw(): void {
  try { window.localStorage.removeItem(PENDING_KEY); } catch {}
}
