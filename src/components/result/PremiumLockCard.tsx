"use client";

import { useState } from "react";
import { ReleaseAlertModal, type PaidTier } from "@/components/result/ReleaseAlertModal";
import { PREOPEN_FREE_3M, SITE_CONFIG } from "@/config/site";
import { PAID_TIER_ORDER, TIMELINE_SPEC, TIMELINE_TIERS } from "@/lib/timeline";

/**
 * 하단 유료 리포트 안내 카드.
 * 앞으로의 운세 타임라인과 같은 4단 가격 사다리로 정리했습니다.
 * - 라이트 팩 (3개월 · 예정가 990원) — 🌟 프리오픈 감사 이벤트 동안 무료 공개
 * - 스탠다드 팩 (6개월 · 예정가 3,900원)
 * - 골드 팩 (1년 · 예정가 6,900원)
 * - 프리미엄 팩 (3년·5년 · 예정가 9,900원)
 */
export function PremiumLockCard() {
  const [openTier, setOpenTier] = useState<PaidTier | null>(null);
  const { premium, preopen } = SITE_CONFIG;
  // 🌟 프리오픈 감사 이벤트 동안에는 라이트(3개월)가 무료로 열려 잠금 목록에서 빠집니다.
  const lockedTiers = PAID_TIER_ORDER.filter((tier) => !(PREOPEN_FREE_3M && tier === "lite"));

  return (
    <>
      <section className="gold-frame relative overflow-hidden p-5" aria-label="유료 리포트 예고">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-gold/15 blur-2xl"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between">
          <span className="label-eyebrow">FULL REPORT</span>
          <span className="rounded-full border border-gold/45 bg-gold/10 px-2.5 py-1 text-[10px] font-extrabold text-gold-soft">
            출시 준비 중
          </span>
        </div>

        <h2 className="section-title mt-2.5 text-[19px] leading-snug">
          운세 타임라인 4단 유료 리포트
        </h2>
        <p className="mt-1.5 text-[12px] leading-relaxed text-white/60">
          {PREOPEN_FREE_3M ? (
            <>
              <strong className="text-gold-soft">{preopen.badge}</strong>로 지금은 3개월(990원)까지
              무료! 이어서 6개월 → 1년 → 3·5년으로 기간을 넓혀가는{" "}
              <strong className="text-gold-soft">3,900원 · 6,900원 · 9,900원</strong> 가격
              사다리예요.
            </>
          ) : (
            <>
              무료 1개월 맛보기에 이어, 3개월 → 6개월 → 1년 → 3·5년으로 기간을 넓혀가는{" "}
              <strong className="text-gold-soft">990원 · 3,900원 · 6,900원 · 9,900원</strong>{" "}
              가격 사다리예요.
            </>
          )}
        </p>

        {PREOPEN_FREE_3M ? (
          <div className="mt-4 rounded-2xl border border-mint/40 bg-mint/[0.08] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-gold/50 bg-gold/15 px-2 py-0.5 text-[9px] font-extrabold text-gold-soft">
                  {preopen.badge}
                </span>
                <p className="text-[13px] font-extrabold text-white">🔓 라이트 팩</p>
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
            const stepText = `STEP ${stepNo} · ${info.priceLabel.replace("예정가 ", "")}`;
            return (
              <div
                key={tier}
                className={`rounded-2xl border p-3.5 ${
                  isGoldTier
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
                      🔒 {info.name}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                      isGoldTier
                        ? "border-gold/45 bg-gold/10 text-gold-soft"
                        : "border-lilac/40 bg-violet-500/10 text-lilac"
                    }`}
                  >
                    {info.priceLabel}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-white/60">
                  {info.summary}
                </p>

                {/* 잠금 미리보기 — 포함된 기간과 프리미엄 하이라이트 */}
                <ul
                  className="mt-2.5 grid grid-cols-2 gap-1.5 blur-[2.5px] select-none"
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
                        🔒 앞으로 {spec.label} 흐름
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
                            🔒 {item.title}
                          </p>
                          <p className="mt-0.5 text-[10px] leading-snug text-white/55">
                            {item.desc}
                          </p>
                        </li>
                      ))
                    : null}
                </ul>

                <button
                  type="button"
                  onClick={() => setOpenTier(tier)}
                  className={`btn-ghost mt-3 w-full ${
                    isGoldTier
                      ? "border-gold/40 bg-gold/10 text-gold-soft"
                      : "border-lilac/40 bg-violet-500/10 text-lilac"
                  }`}
                >
                  🔔 {info.name} 출시 알림 신청
                </button>
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-[10.5px] leading-relaxed text-white/40">
          표시된 가격은 출시 전 예정가이며, 결제 연동 시점에 최종 확정돼요.
        </p>
      </section>

      {openTier ? (
        <ReleaseAlertModal tier={openTier} onClose={() => setOpenTier(null)} />
      ) : null}
    </>
  );
}
