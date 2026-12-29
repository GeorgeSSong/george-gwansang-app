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
/** 나이대별 보관 v2 — 한 번 그린 나이대는 다시 결제하지 않고 저장 이미지를 그대로 본다. */
const IMAGES_KEY = "gwansang:soulmate-images:v2";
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
interface SoulmateImagesRecord {
  resultKey: string;
  partner: "female" | "male";
  freeRegenUsed: boolean;
  lastDecade: number;
  images: Record<string, { image: string; savedAt: number }>;
}
function readImagesRecord(): SoulmateImagesRecord | null {
  try {
    const raw = window.localStorage.getItem(IMAGES_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SoulmateImagesRecord>;
      if (
        typeof p.resultKey === "string" &&
        (p.partner === "female" || p.partner === "male") &&
        p.images && typeof p.images === "object"
      ) {
        const images: SoulmateImagesRecord["images"] = {};
        for (const [k, v] of Object.entries(p.images)) {
          const e = v as { image?: unknown; savedAt?: unknown };
          if (
            typeof e.image === "string" && e.image.startsWith("data:image/") &&
            typeof e.savedAt === "number" && Date.now() - e.savedAt <= IMAGE_TTL_MS
          ) images[k] = { image: e.image, savedAt: e.savedAt };
        }
        const decades = Object.keys(images).map(Number);
        if (decades.length) {
          const last = typeof p.lastDecade === "number" && images[String(p.lastDecade)]
            ? p.lastDecade : Math.max(...decades);
          return {
            resultKey: p.resultKey, partner: p.partner,
            freeRegenUsed: p.freeRegenUsed ?? false, lastDecade: last, images,
          };
        }
      }
      window.localStorage.removeItem(IMAGES_KEY);
      return null;
    }
    // v1(최신 1장만 보관) 기록을 나이대별 보관으로 이전한다.
    const legacyRaw = window.localStorage.getItem(IMAGE_KEY);
    if (!legacyRaw) return null;
    const p = JSON.parse(legacyRaw) as Partial<PaidSoulmateImage>;
    if (
      typeof p.resultKey !== "string" || typeof p.image !== "string" ||
      !p.image.startsWith("data:image/") ||
      (p.partner !== "female" && p.partner !== "male") ||
      typeof p.savedAt !== "number" || Date.now() - p.savedAt > IMAGE_TTL_MS
    ) {
      window.localStorage.removeItem(IMAGE_KEY);
      return null;
    }
    const decade = typeof p.ageDecade === "number" ? p.ageDecade : 30;
    const record: SoulmateImagesRecord = {
      resultKey: p.resultKey, partner: p.partner,
      freeRegenUsed: p.freeRegenUsed ?? false, lastDecade: decade,
      images: { [String(decade)]: { image: p.image, savedAt: p.savedAt } },
    };
    try { window.localStorage.setItem(IMAGES_KEY, JSON.stringify(record)); } catch {}
    return record;
  } catch {
    return null;
  }
}
function writeImagesRecord(record: SoulmateImagesRecord): boolean {
  // 용량 초과 시 방금 저장한 나이대를 제외하고 오래된 나이대부터 비우며 재시도한다.
  const entries = Object.entries(record.images)
    .map(([k, v]) => ({ decade: Number(k), ...v }))
    .sort((a, b) => b.savedAt - a.savedAt);
  for (let keep = entries.length; keep >= 1; keep--) {
    const kept = entries.slice(0, keep);
    if (!kept.some((e) => e.decade === record.lastDecade)) continue;
    const images: SoulmateImagesRecord["images"] = {};
    for (const e of kept) images[String(e.decade)] = { image: e.image, savedAt: e.savedAt };
    try {
      window.localStorage.setItem(IMAGES_KEY, JSON.stringify({ ...record, images }));
      return true;
    } catch { /* 오래된 것부터 줄여 재시도 */ }
  }
  return false;
}
export function savePaidSoulmateImage(
  resultKey: string,
  partner: "female" | "male",
  image: string,
  freeRegenUsed = false,
  ageDecade?: number,
): boolean {
  const decade = ageDecade ?? 30;
  const existing = readImagesRecord();
  const images = existing && existing.resultKey === resultKey && existing.partner === partner
    ? { ...existing.images } : {};
  images[String(decade)] = { image, savedAt: Date.now() };
  const ok = writeImagesRecord({
    resultKey, partner, freeRegenUsed, lastDecade: decade, images,
  });
  return ok && loadPaidSoulmateImage(resultKey, decade)?.image === image;
}
/** decade 를 주면 그 나이대 저장본, 없으면 마지막으로 그린 나이대 저장본. */
export function loadPaidSoulmateImage(resultKey: string, decade?: number): PaidSoulmateImage | null {
  const record = readImagesRecord();
  if (!record || record.resultKey !== resultKey) return null;
  const d = decade ?? record.lastDecade;
  const entry = record.images[String(d)];
  if (!entry) return null;
  return {
    resultKey, partner: record.partner, image: entry.image, savedAt: entry.savedAt,
    freeRegenUsed: record.freeRegenUsed, ageDecade: d,
  };
}
/** 이미 그려 저장된 인연 나이대 목록 — 재결제 없이 바로 볼 수 있는 나이대. */
export function savedSoulmateDecades(resultKey: string): number[] {
  const record = readImagesRecord();
  if (!record || record.resultKey !== resultKey) return [];
  return Object.keys(record.images).map(Number).sort((a, b) => a - b);
}
/** 손상(검은 화면 등)된 나이대 저장본만 제거 — 다른 나이대는 유지한다. */
export function removePaidSoulmateImageDecade(resultKey: string, decade: number): boolean {
  const record = readImagesRecord();
  if (!record || record.resultKey !== resultKey || !record.images[String(decade)]) return false;
  const images = { ...record.images };
  delete images[String(decade)];
  const decades = Object.keys(images).map(Number);
  if (!decades.length) {
    try { window.localStorage.removeItem(IMAGES_KEY); } catch {}
    return true;
  }
  const lastDecade = record.lastDecade === decade ? Math.max(...decades) : record.lastDecade;
  return writeImagesRecord({ ...record, images, lastDecade });
}
export function clearPaidSoulmateImage(): void {
  try {
    window.localStorage.removeItem(IMAGES_KEY);
    window.localStorage.removeItem(IMAGE_KEY);
  } catch {}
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
  const record = readImagesRecord();
  if (!record || record.resultKey !== fromKey) return;
  writeImagesRecord({ ...record, resultKey: toKey });
}
