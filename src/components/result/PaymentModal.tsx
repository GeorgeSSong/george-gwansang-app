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
import { useLocale } from "@/lib/i18n";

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
  const { t, locale } = useLocale();
  const info = TIMELINE_TIERS[tier];
  const tierName = t(tier === "lite" ? "tier3m" : tier === "gold" ? "tier1y" : "tier3y");
  /** 이 결제로 함께 잠금 해제되는 하위 기간 라벨 (예: 3년 → ["1년", "3개월"]) */
  const includedLabels = includedPeriodLabels(tier);
  const includedTiers = tiersUnlockedByPurchase(tier).filter((x) => x !== tier);
  const includedText = includedTiers.map((x) => t(x === "lite" ? "tier3m" : x === "gold" ? "tier1y" : "tier3y")).join("·");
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
      setError(result.message ?? t("payCancelled"));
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
      aria-label={tierName}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-strong max-h-[90dvh] w-full max-w-md overflow-y-auto p-5 fade-up">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="label-eyebrow">DIGITAL REPORT</span>
            <h3 className="section-title mt-1.5 text-[19px] leading-snug">{tierName}</h3>
            <p className="mt-1 text-[11px] font-bold leading-relaxed text-gold-soft/90">
              {t("counselPayDesc")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-gold/35 bg-gold/[0.08] p-3.5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-bold tracking-wide text-white/50">{t("payAmount")}</p>
              <p className="mt-0.5 text-[24px] font-extrabold leading-none text-gold-soft">
                {info.priceLabel}
              </p>
            </div>
            <p className="text-right text-[10.5px] leading-relaxed text-white/55">
              KakaoPay · TossPay
              <br />
              {t("easyPay")}
            </p>
          </div>
          <p className="mt-2.5 text-[11.5px] leading-relaxed text-white/65">
            {locale === "ko" ? info.summary : t(tier === "lite" ? "tierDesc3m" : tier === "gold" ? "tierDesc1y" : "tierDesc3y")}
          </p>
          {includedLabels.length > 0 ? (
            <p className="mt-2.5 rounded-xl border border-mint/35 bg-mint/10 px-3 py-2 text-[11px] font-extrabold leading-relaxed text-mint">
              {t("includedOpen")}{includedText}{t("includedOpenSuffix")}
            </p>
          ) : null}
        </div>

        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 text-[11px] leading-relaxed text-white/60">
          <p className="font-bold text-white/75">{t("digitalReport")}</p>
          <p className="mt-1">
            {t("payOpenBody")}<strong className="text-white/80">{tierName}</strong>
            {includedTiers.length > 0 ? <>{" "}<strong className="text-white/80">{includedText}</strong></> : null}
            {t("payOpenBody2")}
          </p>
          {config?.testMode ? (
            <p className="mt-1.5 rounded-lg border border-mint/35 bg-mint/10 px-2.5 py-1.5 font-bold text-mint">
              {t("testModeLong")}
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
                ? t("openingKakao")
                : `💛 ${PAYMENT_METHOD_LABELS.kakaopay} ${t("payWith")} · ${info.priceLabel}`}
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
                ? t("openingToss")
                : `💙 ${PAYMENT_METHOD_LABELS.tosspay} ${t("payWith")} · ${info.priceLabel}`}
            </button>
          ) : null}
          {methods.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-[12px] leading-relaxed text-white/60">
              {t("errPayMethodCall")}{business.phone}{t("callSuffix")}
            </div>
          ) : null}
        </div>

        <p className="mt-3 text-center text-[10.5px] leading-relaxed text-white/45">
          {t("agreePrefix")}
          <Link href={SITE_CONFIG.links.terms} className="underline decoration-white/30 underline-offset-2 hover:text-white/75">
            {t("terms")}
          </Link>{" "}
          {t("andWord")}
          <Link href={SITE_CONFIG.links.refund} className="underline decoration-white/30 underline-offset-2 hover:text-white/75">
            {t("refundFull")}
          </Link>
          {t("agreeSuffix")} {t("payInquiry")}{business.phone} ({business.customerServiceHours})
        </p>

        <button type="button" onClick={onClose} className="btn-ghost mt-3 w-full">
          {t("close")}
        </button>
      </div>
    </div>
  );
}
