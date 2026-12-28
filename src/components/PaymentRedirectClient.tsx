"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AutoTranslate } from "@/components/AutoTranslate";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SITE_CONFIG } from "@/config/site";
import {
  PAYMENT_METHOD_LABELS,
  clearPendingPayment,
  completePurchase,
  loadPendingPayment,
  type PaymentMethodId,
} from "@/lib/payment";
import { counselPackById, grantExtraCounselCredit } from "@/lib/counsel";
import { ageTransformPackById, soulmatePackById } from "@/lib/counsel-packs";
import { clearPendingAgeTransformDraw, grantAgeTransformCredit } from "@/lib/age-transform";
import { clearPendingSoulmateDraw, grantSoulmateCredit } from "@/lib/soulmate";
import { TIMELINE_TIERS, includedPeriodLabels, isPaidTier } from "@/lib/timeline";

type RedirectState =
  | { kind: "loading" }
  | {
      kind: "success";
      tierName: string;
      methodLabel: string;
      paymentId: string;
      /** 상위 결제로 함께 열린 하위 기간 라벨 (예: 3년 → ["1년", "3개월"]) */
      includedLabels: string[];
      autoSoulmate?: boolean;
      autoAgeTransform?: boolean;
    }
  | { kind: "error"; message: string };

/**
 * 모바일 간편결제(카카오페이·토스페이) 리다이렉트 복귀 페이지.
 * 포트원 결제창이 돌아오면 결제 결과 파라미터를 확인해 해당 유료 리포트를 잠금 해제합니다.
 */
export function PaymentRedirectClient() {
  const searchParams = useSearchParams();
  const [state, setState] = useState<RedirectState>({ kind: "loading" });

  useEffect(() => {
    const tierParam = (searchParams.get("tier") ?? "").trim();
    const methodParam = (searchParams.get("method") ?? "kakaopay").trim() as PaymentMethodId;
    const pending = loadPendingPayment();
    const paymentId =
      searchParams.get("paymentId")?.trim() ||
      searchParams.get("payment_id")?.trim() ||
      searchParams.get("merchant_uid")?.trim() ||
      // 복귀 파라미터에 결제번호가 빠져도, 결제 전에 남긴 대기 기록으로 완료 처리합니다.
      pending?.paymentId ||
      "";
    const code =
      searchParams.get("code")?.trim() ||
      searchParams.get("error_code")?.trim() ||
      "";
    const message =
      searchParams.get("message")?.trim() ||
      searchParams.get("error_msg")?.trim() ||
      "";

    const isCounsel = searchParams.get("product") === "counsel";
    const isSoulmate = searchParams.get("product") === "soulmate";
    const isAgeTransform = searchParams.get("product") === "age-transform";
    if (!isCounsel && !isSoulmate && !isAgeTransform && !isPaidTier(tierParam)) {
      setState({ kind: "error", message: "결제 상품 정보를 확인할 수 없어요." });
      return;
    }
    if (code) {
      clearPendingPayment();
      if (isSoulmate) clearPendingSoulmateDraw();
      if (isAgeTransform) clearPendingAgeTransformDraw();
      setState({ kind: "error", message: message || "결제가 취소되었습니다." });
      return;
    }
    if (!paymentId) {
      setState({ kind: "error", message: "결제 정보를 확인할 수 없어요." });
      return;
    }

    const method: PaymentMethodId =
      methodParam === "tosspay" ? "tosspay" : "kakaopay";
    if (isCounsel) {
      const pack = counselPackById(searchParams.get("pack"));
      grantExtraCounselCredit(paymentId, pack.credits);
      clearPendingPayment();
      setState({
        kind: "success",
        tierName: `고민상담 ${pack.name}`,
        methodLabel: PAYMENT_METHOD_LABELS[method],
        paymentId,
        includedLabels: [],
      });
      return;
    }
    if (isSoulmate) {
      const pack = soulmatePackById(searchParams.get("pack"));
      grantSoulmateCredit(paymentId, pack.soulmateCredits);
      if (pack.counselCredits > 0) grantExtraCounselCredit(paymentId, pack.counselCredits);
      clearPendingPayment();
      setState({
        kind: "success",
        tierName: pack.name,
        methodLabel: PAYMENT_METHOD_LABELS[method],
        paymentId,
        includedLabels: [],
        autoSoulmate: true,
      });
      return;
    }
    if (isAgeTransform) {
      const pack = ageTransformPackById(searchParams.get("pack"));
      grantAgeTransformCredit(paymentId, pack.ageCredits);
      if (pack.counselCredits > 0) grantExtraCounselCredit(paymentId, pack.counselCredits);
      clearPendingPayment();
      setState({
        kind: "success",
        tierName: pack.name,
        methodLabel: PAYMENT_METHOD_LABELS[method],
        paymentId,
        includedLabels: [],
        autoAgeTransform: true,
      });
      return;
    }
    if (!isPaidTier(tierParam)) return;
    completePurchase({ tier: tierParam, paymentId, method });
    clearPendingPayment();

    setState({
      kind: "success",
      tierName: TIMELINE_TIERS[tierParam].name,
      methodLabel: PAYMENT_METHOD_LABELS[method],
      paymentId,
      includedLabels: includedPeriodLabels(tierParam),
    });
  }, [searchParams]);

  // 인연 얼굴·내모습보기 결제 복귀: 버튼 누르지 않고 결과로 돌아가 바로 자동 생성
  useEffect(() => {
    if (state.kind === "success" && (state.autoSoulmate || state.autoAgeTransform)) {
      const target = state.autoAgeTransform
        ? "/result?autoAgeTransform=1"
        : "/result?autoSoulmate=1";
      const timer = window.setTimeout(() => {
        window.location.replace(target);
      }, 700);
      return () => window.clearTimeout(timer);
    }
  }, [state]);

  return (
    <div className="app-shell">
      <AutoTranslate>
      <SiteHeader
        right={
          <Link
            href="/"
            className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/75"
          >
            ← 홈
          </Link>
        }
      />

      <div className="glass-strong mt-10 p-6 text-center fade-up">
        {state.kind === "loading" ? (
          <>
            <div
              className="mx-auto h-12 w-12 animate-spin-slow rounded-full border-2 border-white/10 border-t-gold"
              aria-hidden="true"
            />
            <p className="mt-4 text-[13px] font-semibold text-white/60">
              결제 결과를 확인하는 중이에요…
            </p>
          </>
        ) : null}

        {state.kind === "success" ? (
          <>
            <span className="text-[34px]" aria-hidden="true">
              ✅
            </span>
            <h1 className="section-title mt-3 text-[22px]">결제가 완료되었어요</h1>
            <p className="mt-2 text-[12.5px] leading-relaxed text-white/65">
              {state.methodLabel} 결제 완료 · <strong className="text-gold-soft">{state.tierName}</strong>{" "}
              지금 바로 사용할 수 있어요.
              {state.includedLabels.length > 0 ? (
                <>
                  {" "}
                  <strong className="text-mint">{state.includedLabels.join("·")} 리포트</strong>도
                  함께 열렸어요.
                </>
              ) : null}{" "}
              결제 즉시 1회 제공되는 디지털 콘텐츠이며, 결제한 이 브라우저에서 계속 열람할 수
              있어요.
            </p>
            <p className="mt-1 break-all text-[10.5px] text-white/35">
              결제번호: {state.paymentId}
            </p>
            <Link
              href={state.autoAgeTransform ? "/result?autoAgeTransform=1" : state.autoSoulmate ? "/result?autoSoulmate=1" : "/result"}
              className="btn-primary mt-5"
            >
              {state.autoAgeTransform
                ? "✦ 내 모습 그리는 중…"
                : state.autoSoulmate
                  ? "✦ 인연 얼굴 그리는 중…"
                  : "✦ 결과 화면으로 돌아가기"}
            </Link>
          </>
        ) : null}

        {state.kind === "error" ? (
          <>
            <span className="text-[34px]" aria-hidden="true">
              ⚠️
            </span>
            <h1 className="section-title mt-3 text-[22px]">결제를 완료하지 못했어요</h1>
            <p className="mt-2 text-[12.5px] leading-relaxed text-white/65">
              {state.message}
            </p>
            <p className="mt-1 text-[11px] text-white/45">
              결제 관련 문의: {SITE_CONFIG.business.phone} (
              {SITE_CONFIG.business.customerServiceHours})
            </p>
            <Link href="/result" className="btn-primary mt-5">
              결과 화면으로 돌아가기
            </Link>
          </>
        ) : null}
      </div>

      <SiteFooter />
      </AutoTranslate>
    </div>
  );
}
