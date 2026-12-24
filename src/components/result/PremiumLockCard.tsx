"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PaymentModal } from "@/components/result/PaymentModal";
import { PREOPEN_FREE_3M, SITE_CONFIG } from "@/config/site";
import { getUnlockingPurchase } from "@/lib/payment";
import { PAID_TIER_ORDER, TIMELINE_TIERS, type PaidTier } from "@/lib/timeline";
import { usePurchasedTiers } from "@/lib/use-purchases";
import { useLocale } from "@/lib/i18n";

const CHECKLIST = ["lock1","lock2","lock3","lock4"] as const;

/**
 * Paywall 카드 — 잠금 지점 바로 아래.
 * 잠금 목차·체크리스트와 가격 3단(3개월 1,900원 / 1년 7,900원·상담 1회 / 3년 19,900원·상담 3회), 결제 버튼 1개만.
 * 실제 후기가 없어 후기는 넣지 않았습니다.
 * (2026-12-21 벤치마킹 기반 UI 개편안 ③④)
 */
export function PremiumLockCard() {
  const { t } = useLocale();
  const purchases = usePurchasedTiers();
  const [selected, setSelected] = useState<PaidTier>("gold");
  const [openTier, setOpenTier] = useState<PaidTier | null>(null);
  const premiumUnlocked = Boolean(getUnlockingPurchase("premium", purchases));
  const goldUnlocked = Boolean(getUnlockingPurchase("gold", purchases));
  // 이미 결제한 구간은 다시 권하지 않습니다. 1년을 샀으면 남은 3년만 선택지로 둡니다.
  useEffect(() => {
    if (goldUnlocked && !premiumUnlocked) setSelected("premium");
  }, [goldUnlocked, premiumUnlocked]);

  if (premiumUnlocked) {
    return (
      <section className="rounded-2xl border border-mint/40 bg-mint/[0.08] p-4 text-center" aria-label={t("paidDone")}>
        <p className="text-[13px] font-extrabold text-mint">{t("paidDone")}</p>
        <p className="mt-1 text-[11.5px] text-white/60">
          {t("paidOpen")}
        </p>
      </section>
    );
  }

  return (
    <>
      <section className="gold-frame relative overflow-hidden p-5" aria-label={t("tier3y")}>
        <h2 className="section-title text-[19px] leading-snug">
          {t("whereIn3y")}
        </h2>
        <p className="mt-1 text-[11px] font-bold text-gold-soft/80">{t("paywallOrder")}</p>
        {goldUnlocked ? (
          <p className="mt-2 rounded-xl border border-mint/35 bg-mint/10 px-3 py-2 text-[11.5px] font-bold text-mint">
            ✓ {t("tier1y")} {t("tierOpened")} · {t("paidTierOpen")}
          </p>
        ) : null}

        <ul className="mt-3 space-y-1.5">
          {CHECKLIST.map((line) => (
            <li key={line} className="flex gap-2 text-[12.5px] font-semibold text-white/80">
              <span className="text-mint" aria-hidden="true">✓</span>
              <span>{t(line)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="report">
          {PAID_TIER_ORDER.map((tier) => {
            const info = TIMELINE_TIERS[tier];
            const freeNow = PREOPEN_FREE_3M && tier === "lite";
            const owned = Boolean(getUnlockingPurchase(tier, purchases));
            const active = selected === tier && !owned;
            return (
              <button
                key={tier}
                type="button"
                aria-pressed={active}
                disabled={owned}
                onClick={() => setSelected(tier)}
                className={`rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                  active
                    ? "border-gold/70 bg-gold/15"
                    : "border-white/12 bg-white/5"
                }`}
              >
                <p className="text-[12px] font-extrabold text-white">
                  {t(tier === "lite" ? "tier3m" : tier === "gold" ? "tier1y" : "tier3y")}
                  {owned ? (
                    <span className="ml-1.5 rounded-full bg-mint px-1.5 py-0.5 text-[9px] font-extrabold text-[#10251c]">
                      {t("tierOpened")}
                    </span>
                  ) : tier === "gold" ? (
                    <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[9px] font-extrabold text-[#1a1025]">
                      {t("recommended")}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-[16px] font-extrabold text-gold-soft">
                  {freeNow ? (
                    <>
                      <span className="mr-1 text-[11px] font-semibold text-white/40 line-through">
                        {info.priceLabel}
                      </span>
                      <span className="text-mint">{t("free")}</span>
                    </>
                  ) : (
                    info.priceLabel
                  )}
                </p>
                <p className="mt-0.5 text-[10.5px] text-white/50">
                  {t(tier === "lite" ? "tierDesc3m" : tier === "gold" ? "tierDesc1y" : "tierDesc3y")}
                </p>
              </button>
            );
          })}
        </div>

        {PREOPEN_FREE_3M && selected === "lite" ? (
          <p className="mt-3 rounded-xl border border-mint/35 bg-mint/10 px-3 py-2.5 text-center text-[11.5px] font-extrabold text-mint">
            {t("alreadyFree")}
          </p>
        ) : (
          <button type="button" onClick={() => setOpenTier(selected)} className="btn-primary mt-3">
            🔓 {t(selected === "lite" ? "tier3m" : selected === "gold" ? "tier1y" : "tier3y")} {t("openNow")} · {TIMELINE_TIERS[selected].priceLabel}
          </button>
        )}

        <p className="mt-2.5 text-center text-[10.5px] leading-relaxed text-white/40">
          {t("payNote")}
          <Link
            href={SITE_CONFIG.links.refund}
            className="underline decoration-white/25 underline-offset-2"
          >
            {t("refundRule")}
          </Link>
        </p>
      </section>

      {openTier ? (
        <PaymentModal tier={openTier} onClose={() => setOpenTier(null)} />
      ) : null}
    </>
  );
}
