"use client";

import Link from "next/link";
import { useState } from "react";
import { PaymentModal } from "@/components/result/PaymentModal";
import { PREOPEN_FREE_3M, SITE_CONFIG } from "@/config/site";
import { getUnlockingPurchase } from "@/lib/payment";
import { PAID_TIER_ORDER, TIMELINE_SPEC, TIMELINE_TIERS, type PaidTier } from "@/lib/timeline";
import { usePurchasedTiers } from "@/lib/use-purchases";

/**
 * 하단 유료 리포트 안내 카드.
 * 앞으로의 운세 타임라인과 같은 4단 유료 리포트로 정리했습니다.
 * 유료 상품은 모두 "결제 즉시 1회 제공되는 디지털 콘텐츠"입니다.
 * - 3개월 운세 리포트 (990원) — 🌟 프리오픈 감사 이벤트 동안 무료 공개
 * - 6개월 운세 리포트 (3,900원)
 * - 1년 운세 리포트 (6,900원)
 * - 3·5년 대운 심층 리포트 팩 (9,900원) — 결제 즉시 1회 제공 · 디지털 콘텐츠
 *
 * 상위 유료 리포트를 결제하면 하위 기간 리포트도 모두 함께 잠금 해제됩니다.
 */
export function PremiumLockCard() {
  const [openTier, setOpenTier] = useState<PaidTier | null>(null);
  const purchases = usePurchasedTiers();
  const { premium, preopen } = SITE_CONFIG;
  // 🌟 프리오픈 감사 이벤트 동안에는 3개월 리포트가 무료로 열려 잠금 목록에서 빠집니다.
  const lockedTiers = PAID_TIER_ORDER.filter((tier) => !(PREOPEN_FREE_3M && tier === "lite"));

  return (
    <>
      <section className="gold-frame relative overflow-hidden p-5" aria-label="유료 운세 리포트">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-gold/15 blur-2xl"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between">
          <span className="label-eyebrow">FULL REPORT</span>
          <span className="rounded-full border border-mint/45 bg-mint/10 px-2.5 py-1 text-[10px] font-extrabold text-mint">
            결제 즉시 열람
          </span>
        </div>

        <h2 className="section-title mt-2.5 text-[19px] leading-snug">
          운세 타임라인 유료 리포트
        </h2>
        <p className="mt-1.5 text-[12px] leading-relaxed text-white/60">
          {PREOPEN_FREE_3M ? (
            <>
              <strong className="text-gold-soft">{preopen.badge}</strong>로 지금은 3개월(990원)까지
              무료! 더 긴 기간의 운세는 6개월 운세 리포트{" "}
              <strong className="text-gold-soft">3,900원</strong> · 1년 운세 리포트{" "}
              <strong className="text-gold-soft">6,900원</strong> · 3·5년 대운 심층 리포트 팩{" "}
              <strong className="text-gold-soft">9,900원</strong>으로 결제 즉시 1회
              제공돼요.
            </>
          ) : (
            <>
              무료 1개월 맛보기에 이어, 3개월 운세 리포트{" "}
              <strong className="text-gold-soft">990원</strong> · 6개월 운세 리포트{" "}
              <strong className="text-gold-soft">3,900원</strong> · 1년 운세 리포트{" "}
              <strong className="text-gold-soft">6,900원</strong> · 3·5년 대운 심층 리포트 팩{" "}
              <strong className="text-gold-soft">9,900원</strong>이 결제 즉시 1회 제공되는
              디지털 콘텐츠로 준비되어 있어요.
            </>
          )}
        </p>
        <p className="mt-1.5 text-[11.5px] font-bold leading-relaxed text-mint/90">
          🎁 상위 리포트를 결제하면 하위 기간 리포트도 모두 함께 열려요 (1년 → 6개월·3개월 /
          3·5년 팩 → 1년·6개월·3개월).
        </p>

        {PREOPEN_FREE_3M ? (
          <div className="mt-4 rounded-2xl border border-mint/40 bg-mint/[0.08] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-gold/50 bg-gold/15 px-2 py-0.5 text-[9px] font-extrabold text-gold-soft">
                  {preopen.badge}
                </span>
                <p className="text-[13px] font-extrabold text-white">🔓 3개월 운세 리포트</p>
              </div>
              <span className="rounded-full border border-mint/45 bg-mint/10 px-2.5 py-0.5 text-[10px] font-extrabold text-mint">
                <span className="text-white/40 line-through">{preopen.originalPrice}</span> →{" "}
                {preopen.freePrice}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-white/65">
              앞으로 3개월 운세 흐름 — {preopen.notice}
            </p>
            <p className="mt-1.5 text-[10.5px] font-bold text-mint/90">
              ✓ 위 타임라인에서 3개월 운세 전체가 지금 무료로 열려 있어요
            </p>
          </div>
        ) : null}

        <div className="mt-4 space-y-2.5">
          {lockedTiers.map((tier) => {
            const info = TIMELINE_TIERS[tier];
            const specs = TIMELINE_SPEC.filter((spec) => spec.tier === tier);
            const isGoldTier = tier === "gold" || tier === "premium";
            const stepNo = PAID_TIER_ORDER.indexOf(tier) + 1;
            const stepText = `STEP ${stepNo} · ${info.priceLabel}`;
            const unlockingPurchase = getUnlockingPurchase(tier, purchases);
            const purchased = Boolean(unlockingPurchase);
            const directlyPurchased = Boolean(purchases[tier]);
            const unlockedByName = unlockingPurchase
              ? TIMELINE_TIERS[unlockingPurchase.tier].name
              : null;
            return (
              <div
                key={tier}
                className={`rounded-2xl border p-3.5 ${
                  purchased
                    ? "border-mint/40 bg-mint/[0.07]"
                    : isGoldTier
                      ? "border-gold/35 bg-gold/[0.07]"
                      : "border-lilac/30 bg-violet-500/[0.08]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[9px] font-extrabold ${
                        isGoldTier
                          ? "border-gold/40 bg-gold/10 text-gold-soft/80"
                          : "border-lilac/35 bg-violet-500/10 text-lilac/85"
                      }`}
                    >
                      {stepText}
                    </span>
                    <p
                      className={`text-[13px] font-extrabold ${
                        isGoldTier ? "text-gold-soft" : "text-lilac"
                      }`}
                    >
                      {purchased ? "✅" : "🔒"} {info.name}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                      purchased
                        ? "border-mint/45 bg-mint/10 text-mint"
                        : isGoldTier
                          ? "border-gold/45 bg-gold/10 text-gold-soft"
                          : "border-lilac/40 bg-violet-500/10 text-lilac"
                    }`}
                  >
                    {purchased
                      ? directlyPurchased
                        ? "결제 완료"
                        : "포함 해금"
                      : info.priceLabel}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-white/60">
                  {info.summary}
                </p>
                {info.includesNote ? (
                  <p className="mt-1.5 inline-flex rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1 text-[10.5px] font-extrabold leading-snug text-gold-soft">
                    🎁 {info.includesNote}
                  </p>
                ) : null}

                {/* 잠금 미리보기 — 포함된 기간과 프리미엄 하이라이트 */}
                <ul
                  className={`mt-2.5 grid grid-cols-2 gap-1.5 ${
                    purchased ? "" : "blur-[2.5px] select-none"
                  }`}
                  aria-hidden="true"
                >
                  {specs.map((spec) => (
                    <li
                      key={spec.key}
                      className="rounded-xl border border-white/10 bg-white/5 p-2.5"
                    >
                      <p
                        className={`text-[11px] font-extrabold ${
                          isGoldTier ? "text-gold-soft" : "text-lilac"
                        }`}
                      >
                        {purchased ? "✦" : "🔒"} 앞으로 {spec.label} 흐름
                      </p>
                      <p className="mt-0.5 text-[10px] leading-snug text-white/55">
                        {spec.range} · {spec.flowLabels[0]} ~{" "}
                        {spec.flowLabels[spec.flowLabels.length - 1]}
                      </p>
                    </li>
                  ))}
                  {tier === "premium"
                    ? premium.highlights.slice(0, 2).map((item) => (
                        <li
                          key={item.title}
                          className="rounded-xl border border-white/10 bg-white/5 p-2.5"
                        >
                          <p className="text-[11px] font-extrabold text-gold-soft">
                            {purchased ? "✦" : "🔒"} {item.title}
                          </p>
                          <p className="mt-0.5 text-[10px] leading-snug text-white/55">
                            {item.desc}
                          </p>
                        </li>
                      ))
                    : null}
                </ul>

                {purchased ? (
                  <p className="mt-3 rounded-xl border border-mint/35 bg-mint/10 px-3 py-2.5 text-center text-[11.5px] font-extrabold text-mint">
                    {directlyPurchased
                      ? `✓ 결제 완료 — 위 타임라인에서 ${info.name} 본문이 열려 있어요`
                      : `✓ ${unlockedByName} 결제로 함께 열렸어요 — 위 타임라인에서 ${info.name} 본문이 열려 있어요`}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpenTier(tier)}
                    className={`btn-ghost mt-3 w-full ${
                      isGoldTier
                        ? "border-gold/40 bg-gold/10 text-gold-soft"
                        : "border-lilac/40 bg-violet-500/10 text-lilac"
                    }`}
                  >
                    🔓 {info.name} 결제하고 바로 열기 · {info.priceLabel}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-[10.5px] leading-relaxed text-white/40">
          모든 유료 리포트는 결제 즉시 1회 제공되는 디지털 콘텐츠예요. 결제·환불 및 청약철회
          규정은{" "}
          <Link
            href={SITE_CONFIG.links.refund}
            className="underline decoration-white/25 underline-offset-2 hover:text-white/70"
          >
            이용약관 제11조
          </Link>
          를 확인해 주세요.
        </p>
      </section>

      {openTier ? (
        <PaymentModal tier={openTier} onClose={() => setOpenTier(null)} />
      ) : null}
    </>
  );
}
