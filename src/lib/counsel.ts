"use client";

import { loadPurchases } from "@/lib/payment";
import type { PaidTier } from "@/lib/timeline";

/**
 * 고민상담 권리 — 고민 1개, 10번 주고받기 단위.
 * - 고민 1개 5,900원 / 고민 3개 14,900원 / 이어서 10번 더 5,900원
 * - 기존 1년·3년 리포트 구매자의 포함 상담권은 호환을 위해 유지
 * - 잔여 횟수는 이 브라우저(localStorage)에 기록합니다.
 *   (심사 전 테스트 채널 단계 — 실결제 오픈 시 서버 검증으로 옮겨야 합니다.)
 */

export {
  COUNSEL_PACKS,
  counselPackById,
  type CounselPack,
  type CounselPackId,
} from "@/lib/counsel-packs";
import { COUNSEL_PACKS } from "@/lib/counsel-packs";

/** @deprecated COUNSEL_PACKS[0] 사용 — 기존 참조 호환용 */
export const COUNSEL_PRICE = COUNSEL_PACKS[0].price;
export const COUNSEL_PRICE_LABEL = COUNSEL_PACKS[0].priceLabel;
export const COUNSEL_ORDER_NAME = COUNSEL_PACKS[0].orderName;

export const COUNSEL_INCLUDED: Partial<Record<PaidTier, number>> = {
  gold: 1,
  premium: 3,
};

const STATE_KEY = "gwansang:counsel:v1";
export const COUNSEL_EVENT = "gwansang:counsel-updated";

interface CounselState {
  /** 사용한 상담 횟수 */
  used: number;
  /** 단건 결제로 추가 구매한 상담권 수 */
  extra: number;
  /** 단건 결제 기록 (중복 적립 방지) */
  extraPaymentIds: string[];
}

function loadState(): CounselState {
  try {
    if (typeof window === "undefined") return { used: 0, extra: 0, extraPaymentIds: [] };
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return { used: 0, extra: 0, extraPaymentIds: [] };
    const parsed = JSON.parse(raw) as Partial<CounselState>;
    return {
      used: Math.max(0, Math.floor(parsed.used ?? 0)),
      extra: Math.max(0, Math.floor(parsed.extra ?? 0)),
      extraPaymentIds: Array.isArray(parsed.extraPaymentIds)
        ? parsed.extraPaymentIds.filter((v): v is string => typeof v === "string")
        : [],
    };
  } catch {
    return { used: 0, extra: 0, extraPaymentIds: [] };
  }
}

function saveState(state: CounselState): void {
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(COUNSEL_EVENT));
  } catch {
    // 시크릿 모드 등 저장 불가 시 무시
  }
}

/** 결제 상품에 포함된 상담권 총량 — 상위 상품 기준 (1년 1회 → 3년 업그레이드 시 총 3회) */
export function includedCounselCredits(): number {
  const purchases = loadPurchases();
  if (purchases.premium) return COUNSEL_INCLUDED.premium ?? 0;
  if (purchases.gold) return COUNSEL_INCLUDED.gold ?? 0;
  return 0;
}

export function counselCreditsLeft(): number {
  const state = loadState();
  return Math.max(0, includedCounselCredits() + state.extra - state.used);
}

/** 고민 1개 차감 — 성공 응답을 받은 뒤에만 호출 */
export function consumeCounselCredit(): number {
  const state = loadState();
  state.used += 1;
  saveState(state);
  return counselCreditsLeft();
}

/** 단건 결제 완료 시 상담권 적립 (고민 1개/3개, 같은 결제번호 중복 적립 방지) */
export function grantExtraCounselCredit(paymentId: string, credits = 1): boolean {
  const state = loadState();
  if (paymentId && state.extraPaymentIds.includes(paymentId)) return false;
  state.extra += Math.max(1, Math.floor(credits));
  if (paymentId) state.extraPaymentIds.push(paymentId);
  saveState(state);
  return true;
}

export const COUNSEL_DRAFT_KEY = "gwansang:counsel-draft:v2";

/** 새 촬영(다른 사람 포함) 시 이전 상담 대화를 지웁니다. 상담권 잔여 횟수는 유지됩니다. */
export function clearCounselDraft(): void {
  try {
    window.localStorage.removeItem(COUNSEL_DRAFT_KEY);
    window.sessionStorage.removeItem(COUNSEL_DRAFT_KEY);
  } catch {}
}

/** 같은 사진에 사주만 보태 재분석한 경우 상담 대화를 새 결과로 이어 붙입니다. */
export function migrateCounselDraft(fromKey: string, toKey: string): void {
  try {
    const raw = window.localStorage.getItem(COUNSEL_DRAFT_KEY) ?? window.sessionStorage.getItem(COUNSEL_DRAFT_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.resultKey !== fromKey) return;
    parsed.resultKey = toKey;
    window.localStorage.setItem(COUNSEL_DRAFT_KEY, JSON.stringify(parsed));
  } catch {}
}

export interface CounselReply {
  empathy: string;
  basis: string;
  caution: string;
  hope: string;
}
