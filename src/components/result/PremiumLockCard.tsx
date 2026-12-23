"use client";

import Link from "next/link";
import { useState } from "react";
import { PaymentModal } from "@/components/result/PaymentModal";
import { PREOPEN_FREE_3M, SITE_CONFIG } from "@/config/site";
import { getUnlockingPurchase } from "@/lib/payment";
import { PAID_TIER_ORDER, TIMELINE_TIERS, type PaidTier } from "@/lib/timeline";
import { usePurchasedTiers } from "@/lib/use-purchases";

const CHECKLIST = [
  "앞으로 1년·3년, 시기별 운세 흐름과 지수",
  "재물·연애·직장 운의 결정적 시기",
  "지금부터 해야 할 행동 팁",
  "고민 털어놓기 상담 (1년 1회 · 3년 3회)",
];

/**
 * Paywall 카드 — 잠금 지점 바로 아래.
 * 잠금 목차·체크리스트와 가격 3단(3개월 1,900원 / 1년 7,900원·상담 1회 / 3년 19,900원·상담 3회), 결제 버튼 1개만.
 * 실제 후기가 없어 후기는 넣지 않았습니다.
 * (2026-12-21 벤치마킹 기반 UI 개편안 ③④)
 */
export function PremiumLockCard() {
  const purchases = usePurchasedTiers();
  const [selected, setSelected] = useState<PaidTier>("gold");
  const [openTier, setOpenTier] = useState<PaidTier | null>(null);
  const premiumUnlocked = Boolean(getUnlockingPurchase("premium", purchases));

  if (premiumUnlocked) {
    return (
      <section className="rounded-2xl border border-mint/40 bg-mint/[0.08] p-4 text-center" aria-label="결제 완료">
        <p className="text-[13px] font-extrabold text-mint">✅ 3년 운세 리포트 결제 완료</p>
        <p className="mt-1 text-[11.5px] text-white/60">
          위 타임라인에서 1년·3년 운세 전체가 열려 있어요.
        </p>
      </section>
    );
  }

  return (
    <>
      <section className="gold-frame relative overflow-hidden p-5" aria-label="유료 운세 리포트">
        <h2 className="section-title text-[19px] leading-snug">
          3년 뒤, 어디쯤 가 있을까요?
        </h2>

        <ul className="mt-3 space-y-1.5">
          {CHECKLIST.map((line) => (
            <li key={line} className="flex gap-2 text-[12.5px] font-semibold text-white/80">
              <span className="text-mint" aria-hidden="true">✓</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="리포트 선택">
          {PAID_TIER_ORDER.map((tier) => {
            const info = TIMELINE_TIERS[tier];
            const freeNow = PREOPEN_FREE_3M && tier === "lite";
            const active = selected === tier;
            return (
              <button
                key={tier}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(tier)}
                className={`rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                  active
                    ? "border-gold/70 bg-gold/15"
                    : "border-white/12 bg-white/5"
                }`}
              >
                <p className="text-[12px] font-extrabold text-white">
                  {tier === "lite" ? "3개월 운세" : tier === "gold" ? "1년 운세" : "3년 운세"}
                  {tier === "gold" ? (
                    <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[9px] font-extrabold text-[#1a1025]">
                      추천
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-[16px] font-extrabold text-gold-soft">
                  {freeNow ? (
                    <>
                      <span className="mr-1 text-[11px] font-semibold text-white/40 line-through">
                        {info.priceLabel}
                      </span>
                      <span className="text-mint">무료</span>
                    </>
                  ) : (
                    info.priceLabel
                  )}
                </p>
                <p className="mt-0.5 text-[10.5px] text-white/50">
                  {tier === "lite"
                    ? "앞으로 3개월 흐름"
                    : tier === "gold"
                      ? "3개월 포함 · 고민 상담 1회"
                      : "1년 포함 · 고민 상담 3회"}
                </p>
              </button>
            );
          })}
        </div>

        {PREOPEN_FREE_3M && selected === "lite" ? (
          <p className="mt-3 rounded-xl border border-mint/35 bg-mint/10 px-3 py-2.5 text-center text-[11.5px] font-extrabold text-mint">
            ✓ 3개월 운세는 위에서 이미 무료로 열려 있어요
          </p>
        ) : (
          <button type="button" onClick={() => setOpenTier(selected)} className="btn-primary mt-3">
            🔓 {TIMELINE_TIERS[selected].name} 바로 열기 · {TIMELINE_TIERS[selected].priceLabel}
          </button>
        )}

        <p className="mt-2.5 text-center text-[10.5px] leading-relaxed text-white/40">
          결제 즉시 1회 제공되는 디지털 콘텐츠 · 카카오페이·토스페이 ·{" "}
          <Link
            href={SITE_CONFIG.links.refund}
            className="underline decoration-white/25 underline-offset-2"
          >
            환불 규정
          </Link>
        </p>
      </section>

      {openTier ? (
        <PaymentModal tier={openTier} onClose={() => setOpenTier(null)} />
      ) : null}
    </>
  );
}
