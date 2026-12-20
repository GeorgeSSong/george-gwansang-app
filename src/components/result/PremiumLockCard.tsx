"use client";

import { useState } from "react";
import { ReleaseAlertModal, type PaidTier } from "@/components/result/ReleaseAlertModal";
import { SITE_CONFIG } from "@/config/site";
import { TIMELINE_TIERS } from "@/lib/timeline";

const TIER_ORDER: PaidTier[] = ["basic", "premium"];

/**
 * 하단 유료 리포트 안내 카드.
 * 앞으로의 운세 타임라인과 같은 2단계 유료 티어(베이직 990원 / 프리미엄 3,900원)로 통일했습니다.
 */
export function PremiumLockCard() {
  const [openTier, setOpenTier] = useState<PaidTier | null>(null);
  const { premium } = SITE_CONFIG;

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

        <h2 className="section-title mt-2.5 text-[19px] leading-snug">{premium.name}</h2>
        <p className="mt-1.5 text-[12px] leading-relaxed text-white/60">
          무료 1개월 타임라인에 이어, 앞으로의 흐름을 기간별로 길게 내다보는 2단계 유료
          리포트예요.
        </p>

        <div className="mt-4 space-y-2.5">
          {TIER_ORDER.map((tier) => {
            const info = TIMELINE_TIERS[tier];
            const isPremium = tier === "premium";
            return (
              <div
                key={tier}
                className={`rounded-2xl border p-3.5 ${
                  isPremium
                    ? "border-gold/35 bg-gold/[0.07]"
                    : "border-lilac/30 bg-violet-500/[0.08]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`text-[13px] font-extrabold ${
                      isPremium ? "text-gold-soft" : "text-lilac"
                    }`}
                  >
                    🔒 {info.name}
                  </p>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                      isPremium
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

                {/* 잠금 미리보기 */}
                <ul
                  className="mt-2.5 grid grid-cols-2 gap-1.5 blur-[2.5px] select-none"
                  aria-hidden="true"
                >
                  {isPremium ? (
                    premium.highlights.map((item) => (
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
                  ) : (
                    <>
                      <li className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                        <p className="text-[11px] font-extrabold text-lilac">🔒 6개월 흐름</p>
                        <p className="mt-0.5 text-[10px] leading-snug text-white/55">
                          점진적으로 드러나는 첫 번째 결실
                        </p>
                      </li>
                      <li className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                        <p className="text-[11px] font-extrabold text-lilac">🔒 1년 흐름</p>
                        <p className="mt-0.5 text-[10px] leading-snug text-white/55">
                          한 해의 방향과 분기별 흐름 가이드
                        </p>
                      </li>
                    </>
                  )}
                </ul>

                <button
                  type="button"
                  onClick={() => setOpenTier(tier)}
                  className={`btn-ghost mt-3 w-full ${
                    isPremium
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
