"use client";

import { gaEvent } from "@/lib/ga";
import {
  PAID_TIER_ORDER,
  TIMELINE_TIERS,
  tiersUnlockedByPurchase,
  unlockingTierFor,
  type PaidTier,
} from "@/lib/timeline";

/**
 * 포트원(PortOne) V2 간편결제 연동 — 카카오페이 · 토스페이.
 *
 * - 채널키·상점 ID 는 공개 값(NEXT_PUBLIC_) 이며 Vercel 환경변수로 주입합니다.
 * - 현재는 포트원 "테스트 채널"로 연결되어 실제 금액이 청구되지 않습니다.
 *   (NEXT_PUBLIC_PORTONE_TEST_MODE=false 로 바꾸고 실연동 채널키를 넣으면 실결제 전환)
 * - 모든 유료 리포트는 "결제 즉시 1회 제공되는 디지털 콘텐츠"이며, 결제가 끝나면
 *   이 브라우저에 구매 기록을 남기고 해당 유료 리포트 구간을 잠금 해제합니다.
 *   (정식 실결제 오픈 전에는 서버 결제 검증·웹훅이 필요합니다.)
 */

export type PaymentMethodId = "kakaopay" | "tosspay";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodId, string> = {
  kakaopay: "카카오페이",
  tosspay: "토스페이",
};

export interface PortOneClientConfig {
  storeId: string;
  channels: Record<PaymentMethodId, string | null>;
  testMode: boolean;
}

export function getPortOneClientConfig(): PortOneClientConfig | null {
  const storeId = process.env.NEXT_PUBLIC_PORTONE_STORE_ID?.trim();
  if (!storeId) return null;

  const kakaopay = process.env.NEXT_PUBLIC_PORTONE_CHANNEL_KEY_KAKAOPAY?.trim() || null;
  const tosspay = process.env.NEXT_PUBLIC_PORTONE_CHANNEL_KEY_TOSSPAY?.trim() || null;
  if (!kakaopay && !tosspay) return null;

  const rawTestMode = (process.env.NEXT_PUBLIC_PORTONE_TEST_MODE ?? "true").trim().toLowerCase();
  const testMode = !["false", "0", "off", "no"].includes(rawTestMode);

  return { storeId, channels: { kakaopay, tosspay }, testMode };
}

export function availablePaymentMethods(config: PortOneClientConfig | null): PaymentMethodId[] {
  if (!config) return [];
  const methods: PaymentMethodId[] = [];
  if (config.channels.kakaopay) methods.push("kakaopay");
  if (config.channels.tosspay) methods.push("tosspay");
  return methods;
}

/* ------------------------------------------------------------------ */
/* 구매 기록 (브라우저 localStorage)                                     */
/* ------------------------------------------------------------------ */

export interface PurchaseRecord {
  tier: PaidTier;
  paymentId: string;
  method: PaymentMethodId;
  amount: number;
  orderName: string;
  paidAt: string;
}

const PURCHASES_KEY = "gwansang:purchases:v1";
export const PURCHASE_EVENT = "gwansang:purchases-updated";

const PURCHASES_COOKIE = "gwansang_purchases";

function parsePurchases(raw: string | null): Partial<Record<PaidTier, PurchaseRecord>> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Partial<Record<PaidTier, PurchaseRecord>>;
  } catch {
    return {};
  }
}

function readCookie(name: string): string | null {
  try {
    const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
    return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
  } catch {
    return null;
  }
}

export function loadPurchases(): Partial<Record<PaidTier, PurchaseRecord>> {
  if (typeof window === "undefined") return {};
  let local: Partial<Record<PaidTier, PurchaseRecord>> = {};
  try {
    local = parsePurchases(window.localStorage.getItem(PURCHASES_KEY));
  } catch {
    local = {};
  }
  // 인앱 브라우저 등에서 localStorage가 비워져도 쿠키 백업으로 결제 상태를 복원합니다.
  const cookie = parsePurchases(readCookie(PURCHASES_COOKIE));
  return { ...cookie, ...local };
}

export function savePurchase(record: PurchaseRecord): void {
  if (typeof window === "undefined") return;
  const all = loadPurchases();
  all[record.tier] = record;
  const raw = JSON.stringify(all);
  try {
    window.localStorage.setItem(PURCHASES_KEY, raw);
  } catch {
    // 쿠키 백업이 아래에서 이어받습니다.
  }
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${PURCHASES_COOKIE}=${encodeURIComponent(raw)}; Max-Age=${60 * 60 * 24 * 180}; Path=/; SameSite=Lax${secure}`;
  } catch {
    // 무시
  }
  window.dispatchEvent(new Event(PURCHASE_EVENT));
}

/* 모바일 리다이렉트 결제 전 대기 기록 — 복귀 파라미터가 누락돼도 완료 처리할 수 있게 */
const PENDING_KEY = "gwansang:pending-payment:v1";
export interface PendingPayment {
  productKey: string;
  paymentId: string;
  method: PaymentMethodId;
  amount: number;
  createdAt: number;
}
export function savePendingPayment(pending: PendingPayment): void {
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // 무시
  }
}
export function loadPendingPayment(): PendingPayment | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingPayment;
    if (!parsed.paymentId || Date.now() - parsed.createdAt > 60 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}
export function clearPendingPayment(): void {
  try {
    window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // 무시
  }
}

/** 이 브라우저에서 해당 상품을 직접 결제한 기록이 있는지 (상위 결제 포함 여부는 제외) */
export function isTierDirectlyPurchased(
  tier: PaidTier,
  purchases: Partial<Record<PaidTier, PurchaseRecord>> = loadPurchases(),
): boolean {
  return Boolean(purchases[tier]);
}

/**
 * `tier` 잠금을 해제해 주는 결제 기록을 찾습니다 (직접 결제 포함).
 * 상위 상품(예: 1년·3년)을 결제했으면 그 결제 기록이 하위 기간 리포트도 해제합니다.
 */
export function getUnlockingPurchase(
  tier: PaidTier,
  purchases: Partial<Record<PaidTier, PurchaseRecord>> = loadPurchases(),
): PurchaseRecord | null {
  const ownedTiers = PAID_TIER_ORDER.filter((t) => Boolean(purchases[t]));
  const unlockingTier = unlockingTierFor(tier, ownedTiers);
  return unlockingTier ? (purchases[unlockingTier] ?? null) : null;
}

/**
 * `tier` 가 잠금 해제 상태인지 — 직접 결제했거나 상위 상품을 결제했으면 true.
 * (3년 → 1년·3개월 / 1년 → 3개월)
 */
export function isTierPurchased(
  tier: PaidTier,
  purchases: Partial<Record<PaidTier, PurchaseRecord>> = loadPurchases(),
): boolean {
  return Boolean(getUnlockingPurchase(tier, purchases));
}

/* ------------------------------------------------------------------ */
/* 결제 요청                                                            */
/* ------------------------------------------------------------------ */

export interface TierPaymentParams {
  tier: PaidTier;
  method: PaymentMethodId;
  customerName?: string;
  /** 모바일 결제창 복귀 URL (/payment/redirect?tier=...&method=...) */
  redirectUrl: string;
}

export interface TierPaymentResult {
  success: boolean;
  message?: string;
  /** 모바일 리다이렉트 방식이면 결제 완료 처리는 redirectUrl 페이지에서 진행 */
  redirected?: boolean;
  paymentId?: string;
  method?: PaymentMethodId;
}

function isMobileUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function buildPurchaseRedirectUrl(
  tier: PaidTier,
  baseUrl: string,
  method: PaymentMethodId,
): string {
  const url = new URL("/payment/redirect", baseUrl);
  url.searchParams.set("tier", tier);
  url.searchParams.set("method", method);
  return url.toString();
}

function createPaymentId(tier: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `gwansang-${tier}-${Date.now()}-${random}`;
}

export interface GenericPaymentParams {
  /** paymentId 접두사 (예: gold, counsel) */
  productKey: string;
  orderName: string;
  amount: number;
  method: PaymentMethodId;
  customerName?: string;
  redirectUrl: string;
}

/** 포트원 V2 브라우저 SDK 로 간편결제(테스트 채널) 결제창을 띄웁니다. */
export async function requestGenericPayment(
  params: GenericPaymentParams,
): Promise<TierPaymentResult> {
  const config = getPortOneClientConfig();
  if (!config) {
    return { success: false, message: "결제 설정이 아직 준비되지 않았습니다. 잠시 후 다시 시도해 주세요." };
  }
  const channelKey = config.channels[params.method];
  if (!channelKey) {
    return { success: false, message: "선택한 결제 수단을 사용할 수 없습니다." };
  }
  if (params.amount <= 0) {
    return { success: false, message: "결제할 수 없는 상품입니다." };
  }

  try {
    const PortOne = await import("@portone/browser-sdk/v2");
    const paymentId = createPaymentId(params.productKey);
    savePendingPayment({
      productKey: params.productKey,
      paymentId,
      method: params.method,
      amount: params.amount,
      createdAt: Date.now(),
    });
    const response = await PortOne.requestPayment({
      storeId: config.storeId,
      channelKey,
      paymentId,
      orderName: params.orderName,
      totalAmount: params.amount,
      currency: PortOne.PaymentCurrency.KRW,
      payMethod: PortOne.PaymentPayMethod.EASY_PAY,
      // 카카오페이 채널은 간편결제 제공자 지정이 필요하고,
      // 토스페이(tosspay) 직계약 채널은 EASY_PAY 만으로 호출합니다.
      // (easyPayProvider 를 넘기면 "TOSSPAY 에 대해 지원하지 않는 기능" 오류)
      easyPay:
        params.method === "kakaopay"
          ? { easyPayProvider: PortOne.EasyPayProvider.KAKAOPAY }
          : undefined,
      redirectUrl: params.redirectUrl,
      customer: params.customerName ? { fullName: params.customerName } : undefined,
    });

    // 모바일 리다이렉트 방식: 결제창 이동 후 이 Promise 는 redirect 페이지에서 이어짐
    if (isMobileUserAgent() && response == null) {
      return { success: true, redirected: true, paymentId, method: params.method };
    }

    if (response?.code != null) {
      return {
        success: false,
        message: response.message ?? "결제가 취소되었습니다.",
      };
    }

    return {
      success: true,
      paymentId: response?.paymentId ?? paymentId,
      method: params.method,
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "결제 중 오류가 발생했습니다.",
    };
  }
}

/** 유료 리포트 티어 결제 */
export async function requestTierPayment(params: TierPaymentParams): Promise<TierPaymentResult> {
  const info = TIMELINE_TIERS[params.tier];
  if (!info || info.price <= 0) {
    return { success: false, message: "결제할 수 없는 상품입니다." };
  }
  return requestGenericPayment({
    productKey: params.tier,
    orderName: info.orderName,
    amount: info.price,
    method: params.method,
    customerName: params.customerName,
    redirectUrl: params.redirectUrl,
  });
}

export function buildCounselRedirectUrl(
  baseUrl: string,
  method: PaymentMethodId,
  packId: "single" | "triple" | "extend" = "single",
): string {
  const url = new URL("/payment/redirect", baseUrl);
  url.searchParams.set("product", "counsel");
  url.searchParams.set("pack", packId);
  url.searchParams.set("method", method);
  return url.toString();
}

export function buildSoulmateRedirectUrl(
  baseUrl: string,
  method: PaymentMethodId,
  packId: "single" | "bundle" = "single",
): string {
  const url = new URL("/payment/redirect", baseUrl);
  url.searchParams.set("product", "soulmate");
  url.searchParams.set("pack", packId);
  url.searchParams.set("method", method);
  return url.toString();
}

export function buildAgeTransformRedirectUrl(
  baseUrl: string,
  method: PaymentMethodId,
  packId: "single" | "bundle" = "single",
): string {
  const url = new URL("/payment/redirect", baseUrl);
  url.searchParams.set("product", "age-transform");
  url.searchParams.set("pack", packId);
  url.searchParams.set("method", method);
  return url.toString();
}

/** 결제 완료 처리 — 구매 기록 저장 · GA 이벤트 · UI 갱신 이벤트 */
export function completePurchase(params: {
  tier: PaidTier;
  paymentId?: string;
  method?: PaymentMethodId;
}): PurchaseRecord | null {
  const info = TIMELINE_TIERS[params.tier];
  if (!info || info.price <= 0) return null;

  const record: PurchaseRecord = {
    tier: params.tier,
    paymentId: params.paymentId ?? "",
    method: params.method ?? "kakaopay",
    amount: info.price,
    orderName: info.orderName,
    paidAt: new Date().toISOString(),
  };
  savePurchase(record);
  clearPendingPayment();
  gaEvent("purchase", {
    tier: params.tier,
    method: record.method,
    amount: info.price,
    value: info.price,
    currency: "KRW",
    payment_id: record.paymentId,
    unlocked_tiers: tiersUnlockedByPurchase(params.tier).join(","),
  });
  return record;
}
