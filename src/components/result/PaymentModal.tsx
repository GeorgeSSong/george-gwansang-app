"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SITE_CONFIG } from "@/config/site";
import { gaEvent } from "@/lib/ga";
import {
  PAYMENT_METHOD_LABELS,
  availablePaymentMethods,
  buildPurchaseRedirectUrl,
  completePurchase,
  getPortOneClientConfig,
  requestTierPayment,
  type PaymentMethodId,
} from "@/lib/payment";
import {
  TIMELINE_TIERS,
  includedPeriodLabels,
  tiersUnlockedByPurchase,
  type PaidTier,
} from "@/lib/timeline";

/**
 * 유료 운세 리포트 결제 모달 — 포트원 V2 간편결제(카카오페이 · 토스페이).
 * 결제가 완료되면 해당 유료 리포트 구간이 결과 화면에서 바로 열립니다.
 * 모든 유료 상품은 "결제 즉시 1회 제공되는 디지털 콘텐츠"입니다.
 */
export function PaymentModal({
  tier,
  onClose,
  onPurchased,
}: {
  tier: PaidTier;
  onClose: () => void;
  onPurchased?: (tier: PaidTier) => void;
}) {
  const info = TIMELINE_TIERS[tier];
  /** 이 결제로 함께 잠금 해제되는 하위 기간 라벨 (예: 1년 → ["6개월", "3개월"]) */
  const includedLabels = includedPeriodLabels(tier);
  const includedTiers = tiersUnlockedByPurchase(tier).filter((t) => t !== tier);
  const { business } = SITE_CONFIG;
  const config = useMemo(() => getPortOneClientConfig(), []);
  const methods = useMemo(() => availablePaymentMethods(config), [config]);
  const [busyMethod, setBusyMethod] = useState<PaymentMethodId | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    gaEvent("payment_modal_open", { tier });
  }, [tier]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handlePay(method: PaymentMethodId) {
    if (busyMethod) return;
    setBusyMethod(method);
    setError(null);
    gaEvent("payment_request", { tier, method });

    const redirectUrl = buildPurchaseRedirectUrl(tier, window.location.origin, method);
    const result = await requestTierPayment({ tier, method, redirectUrl });

    if (!result.success) {
      setError(result.message ?? "결제가 취소되었습니다.");
      setBusyMethod(null);
      return;
    }

    if (result.redirected) {
      // 모바일: 결제창으로 이동 후 /payment/redirect 에서 완료 처리
      return;
    }

    completePurchase({ tier, paymentId: result.paymentId, method });
    onPurchased?.(tier);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0"
      role="dialog"
      aria-modal="true"
      aria-label={`${info.name} 결제`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-strong max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 fade-up">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="label-eyebrow">DIGITAL REPORT</span>
            <h3 className="section-title mt-1.5 text-[19px] leading-snug">{info.name}</h3>
            <p className="mt-1 text-[11px] font-bold leading-relaxed text-gold-soft/90">
              {info.digitalNotice ?? "결제 즉시 1회 제공 · 디지털 콘텐츠"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-gold/35 bg-gold/[0.08] p-3.5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-bold tracking-wide text-white/50">결제 금액</p>
              <p className="mt-0.5 text-[24px] font-extrabold leading-none text-gold-soft">
                {info.priceLabel}
              </p>
            </div>
            <p className="text-right text-[10.5px] leading-relaxed text-white/55">
              카카오페이 · 토스페이
              <br />
              간편결제
            </p>
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-white/65">
            {info.summary}
          </p>
          {includedLabels.length > 0 ? (
            <p className="mt-2.5 rounded-xl border border-mint/35 bg-mint/10 px-3 py-2 text-[11px] font-extrabold leading-relaxed text-mint">
              🎁 이 결제 하나로 {includedLabels.join("·")} 리포트도 함께 열려요
            </p>
          ) : null}
        </div>

        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-[11px] leading-relaxed text-white/60">
          <p className="font-bold text-white/75">결제 즉시 제공되는 디지털 운세 리포트예요</p>
          <p className="mt-1">
            결제가 완료되면 이 화면의 <strong className="text-white/80">{info.name}</strong>
            {includedTiers.length > 0 ? (
              <>
                {" "}과{" "}
                <strong className="text-white/80">{includedLabels.join("·")} 리포트</strong>
              </>
            ) : null}{" "}
            본문이 바로 열리고, 결제한 브라우저에서 계속 다시 볼 수 있어요.
          </p>
          {config?.testMode ? (
            <p className="mt-1.5 rounded-lg border border-mint/35 bg-mint/10 px-2.5 py-1.5 font-bold text-mint">
              테스트 결제 모드 · 포트원 테스트 채널로 결제창이 열리며 실제 금액은 청구되지 않아요.
            </p>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-3 text-[11.5px] leading-relaxed text-rose-100"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-4 space-y-2">
          {methods.includes("kakaopay") ? (
            <button
              type="button"
              onClick={() => handlePay("kakaopay")}
              disabled={busyMethod !== null}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FEE500] px-4 py-3.5 text-[13.5px] font-extrabold text-[#191600] transition active:scale-[0.98] disabled:opacity-60"
            >
              {busyMethod === "kakaopay"
                ? "카카오페이 결제창 여는 중…"
                : `💛 ${PAYMENT_METHOD_LABELS.kakaopay}로 결제하기 · ${info.priceLabel}`}
            </button>
          ) : null}
          {methods.includes("tosspay") ? (
            <button
              type="button"
              onClick={() => handlePay("tosspay")}
              disabled={busyMethod !== null}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#3182F6] px-4 py-3.5 text-[13.5px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-60"
            >
              {busyMethod === "tosspay"
                ? "토스페이 결제창 여는 중…"
                : `💙 ${PAYMENT_METHOD_LABELS.tosspay}로 결제하기 · ${info.priceLabel}`}
            </button>
          ) : null}
          {methods.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-[12px] leading-relaxed text-white/60">
              결제 수단을 불러오지 못했어요. 잠시 후 다시 시도하거나 고객센터(
              {business.phone})로 문의해 주세요.
            </div>
          ) : null}
        </div>

        <p className="mt-3 text-center text-[10.5px] leading-relaxed text-white/45">
          결제하기를 누르면{" "}
          <Link href={SITE_CONFIG.links.terms} className="underline decoration-white/30 underline-offset-2 hover:text-white/75">
            이용약관
          </Link>{" "}
          및{" "}
          <Link href={SITE_CONFIG.links.refund} className="underline decoration-white/30 underline-offset-2 hover:text-white/75">
            환불·청약철회 규정
          </Link>
          에 동의한 것으로 봅니다. 결제 문의: {business.phone} ({business.customerServiceHours})
        </p>

        <button type="button" onClick={onClose} className="btn-ghost mt-3 w-full">
          닫기
        </button>
      </div>
    </div>
  );
}
