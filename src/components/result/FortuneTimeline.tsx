"use client";

import { useState } from "react";
import { ReleaseAlertModal, type PaidTier } from "@/components/result/ReleaseAlertModal";
import { SITE_CONFIG } from "@/config/site";
import { TIMELINE_SPEC, TIMELINE_TIERS, timelineLabelsForTier } from "@/lib/timeline";
import type { TimelineItem, TimelineTier } from "@/lib/types";

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function flowLabelsFor(item: TimelineItem): string[] {
  const spec = TIMELINE_SPEC.find((s) => s.key === item.key);
  return spec?.flowLabels ?? ["1구간", "2구간", "3구간", "4구간"];
}

/** 가격 사다리 순서 (무료 맛보기 → 4개 유료 팩) */
const LADDER_ORDER: TimelineTier[] = ["free", "lite", "standard", "gold", "premium"];

/**
 * '앞으로의 운세 타임라인' 섹션 — 6개 구간 / 4단 가격 사다리.
 * - 1개월: 무료 맛보기 (0원, 점수·4주 흐름 그래프·핵심 조언·행동 팁 전체 공개)
 * - 3개월: 🌟 프리오픈 감사 이벤트 동안 무료 전체 공개 (원래 라이트 팩 · 예정가 990원 → 0원)
 * - 6개월: 스탠다드 팩 (예정가 3,900원) 잠금 미리보기
 * - 1년: 골드 팩 (예정가 6,900원) 잠금 미리보기
 * - 3년·5년: 프리미엄 팩 (예정가 9,900원) 잠금 미리보기
 */
export function FortuneTimeline({ items }: { items: TimelineItem[] }) {
  const [modalTier, setModalTier] = useState<PaidTier | null>(null);
  const { preopen } = SITE_CONFIG;
  const freeItems = items.filter((item) => !item.locked);
  const lockedItems = items.filter((item) => item.locked);
  const freeTiers = new Set(freeItems.map((item) => item.tier));

  return (
    <section className="mt-8" aria-label="앞으로의 운세 타임라인">
      <div className="star-divider">TIMELINE</div>
      <h2 className="section-title mt-4 text-center text-[20px]">앞으로의 운세 타임라인</h2>
      <p className="mt-2 text-center text-[11.5px] leading-relaxed text-white/50">
        {preopen.free3m ? (
          <>
            지금부터 <strong className="text-gold-soft">1개월</strong>과{" "}
            <strong className="text-gold-soft">3개월</strong>은 무료로 전부 공개!
            <br />
            {preopen.badge} — 결제 오픈 전까지 3개월(990원) 운세 전원 무료
          </>
        ) : (
          <>
            지금부터 <strong className="text-gold-soft">1개월</strong>은 무료로 전부 공개!
            <br />
            3개월 라이트 팩 → 6개월 스탠다드 팩 → 1년 골드 팩 → 3·5년 프리미엄 팩으로 이어지는
            가격 사다리예요.
          </>
        )}
      </p>

      {/* 🌟 프리오픈 감사 이벤트 배너 */}
      {preopen.free3m ? (
        <div className="mt-3 rounded-2xl border border-gold/45 bg-linear-to-r from-gold/15 via-violet-500/10 to-gold/10 px-3.5 py-3 text-center fade-up">
          <p className="text-[12px] font-extrabold text-gold-soft">
            {preopen.badge}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/70">
            {preopen.notice}
          </p>
          <p className="mt-1 text-[11.5px] font-extrabold">
            <span className="text-white/40 line-through">{preopen.originalPrice}</span>
            <span className="mx-1.5 text-white/40">→</span>
            <span className="text-mint">{preopen.freePrice}</span>
          </p>
        </div>
      ) : null}

      {/* 4단 가격 사다리 한눈에 보기 */}
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {LADDER_ORDER.map((tier) => {
          const info = TIMELINE_TIERS[tier];
          const labels = timelineLabelsForTier(tier);
          const isFree = freeTiers.has(tier);
          const isPreopenLite = isFree && tier === "lite";
          const isGoldTier = tier === "gold" || tier === "premium";
          return (
            <div
              key={tier}
              className={`rounded-xl border px-1 py-2 text-center ${
                isFree
                  ? "border-mint/40 bg-mint/10"
                  : isGoldTier
                    ? "border-gold/35 bg-gold/[0.07]"
                    : "border-lilac/30 bg-violet-500/[0.08]"
              }`}
            >
              <p
                className={`text-[10px] font-extrabold ${
                  isFree ? "text-mint" : isGoldTier ? "text-gold-soft" : "text-lilac"
                }`}
              >
                {labels.join("·")}
              </p>
              <p className="mt-0.5 text-[10px] font-extrabold text-white/85">
                {isPreopenLite ? (
                  <>
                    <span className="text-white/35 line-through">990원</span>{" "}
                    <span className="text-mint">0원</span>
                  </>
                ) : isFree ? (
                  "0원"
                ) : (
                  info.priceLabel.replace("예정가 ", "")
                )}
              </p>
              <p className="mt-0.5 text-[8.5px] font-bold text-white/45">
                {tier === "free"
                  ? "무료 맛보기"
                  : isFree
                    ? "프리오픈 무료"
                    : info.name.replace(" 팩", "")}
              </p>
            </div>
          );
        })}
      </div>

      <div className="mt-4 space-y-2.5">
        {freeItems.map((item) => (
          <FreeTimelineCard key={item.key} item={item} />
        ))}
        {lockedItems.map((item) => (
          <LockedTimelineCard
            key={item.key}
            item={item}
            onOpen={() => setModalTier(item.tier as PaidTier)}
          />
        ))}
      </div>

      {modalTier ? (
        <ReleaseAlertModal tier={modalTier} onClose={() => setModalTier(null)} />
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 무료 공개 카드 — 1개월(무료 맛보기) · 프리오픈 3개월(🌟 감사 이벤트)       */
/* ------------------------------------------------------------------ */

function FreeTimelineCard({ item }: { item: TimelineItem }) {
  const flowLabels = flowLabelsFor(item);
  const tier = TIMELINE_TIERS[item.tier];
  const { preopen } = SITE_CONFIG;
  const isPreopenLite = Boolean(item.preopenFree);

  return (
    <article className="gold-frame relative overflow-hidden p-4 fade-up">
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gold/15 blur-2xl"
        aria-hidden="true"
      />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-gold/50 bg-gold/15 px-2.5 py-1 text-[11px] font-extrabold text-gold-soft">
              앞으로 {item.label}
            </span>
            <span className="text-[10.5px] font-bold text-white/45">{item.range}</span>
          </div>
          {isPreopenLite ? (
            <span className="rounded-full border border-gold/60 bg-gold/20 px-2.5 py-1 text-[10px] font-extrabold text-gold-soft">
              🌟 프리오픈 감사 이벤트
            </span>
          ) : (
            <span className="rounded-full border border-mint/40 bg-mint/10 px-2.5 py-1 text-[10px] font-extrabold text-mint">
              무료 맛보기 · 무료
            </span>
          )}
        </div>

        {/* 🌟 프리오픈 감사 이벤트 — 990원 취소선 → 0원 (전원 무료) */}
        {isPreopenLite ? (
          <div className="mt-3 rounded-2xl border border-gold/45 bg-gold/10 px-3.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-gold/55 bg-gold/15 px-2.5 py-1 text-[10.5px] font-extrabold text-gold-soft">
                {preopen.badge}
              </span>
              <span className="text-[12.5px] font-extrabold">
                <span className="text-white/40 line-through">{preopen.originalPrice}</span>
                <span className="mx-1.5 text-white/40">→</span>
                <span className="text-mint">{preopen.freePrice}</span>
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-white/70">
              {preopen.notice}
            </p>
          </div>
        ) : null}

        <div className="mt-3 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold tracking-wide text-gold-soft/80">
              한 줄 키워드
            </p>
            <p className="mt-0.5 text-[17px] font-extrabold text-white">{item.keyword}</p>
            <p className="mt-1 text-[12.5px] font-bold leading-snug text-white/80">
              {item.headline}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <span className="text-[30px] font-extrabold leading-none text-gold-soft">
              {clampScore(item.score)}
            </span>
            <span className="text-[11px] font-bold text-white/40"> /100</span>
          </div>
        </div>

        <p className="mt-2 text-[12px] leading-relaxed text-white/65">{item.teaser}</p>

        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-linear-to-r from-lilac to-gold"
            style={{ width: `${clampScore(item.score)}%` }}
          />
        </div>

        {/* 구간 흐름 그래프 — 1개월은 1~4주차, 3개월은 1~3개월 차 흐름 */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-extrabold text-white">
              {item.label} 흐름 그래프
            </h3>
            <span className="text-[10px] text-white/40">구간별 운세 지수</span>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {item.flow.map((value, index) => (
              <div key={index} className="flex flex-col items-center gap-1">
                <span className="text-[10.5px] font-extrabold text-white/75">
                  {clampScore(value)}
                </span>
                <div className="flex h-16 w-full items-end overflow-hidden rounded-lg bg-white/5">
                  <div
                    className="w-full rounded-lg bg-linear-to-t from-violet-500/70 to-gold/90"
                    style={{ height: `${Math.max(14, clampScore(value))}%` }}
                  />
                </div>
                <span className="text-[9.5px] font-bold text-white/45">
                  {flowLabels[index] ?? `${index + 1}구간`}
                </span>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-3.5 text-[12.5px] leading-relaxed text-white/75">{item.advice}</p>

        {/* 구체적 행동 팁 */}
        <div className="mt-3.5 rounded-2xl border border-gold/25 bg-gold/10 p-3.5">
          <p className="text-[11px] font-extrabold tracking-wide text-gold-soft">
            {item.key === "month1" ? "이번 달 행동 팁" : `${item.label} 집중 실천 팁`}
          </p>
          <ul className="mt-2 space-y-2">
            {item.detail.map((tip, index) => (
              <li
                key={index}
                className="flex gap-2 text-[12px] leading-relaxed text-white/75"
              >
                <span className="mt-0.5 shrink-0 text-[11px] text-gold/80" aria-hidden="true">
                  ✦
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* 6개월(스탠다드) · 1년(골드) · 3·5년(프리미엄) 잠금 카드                 */
/* ------------------------------------------------------------------ */

function LockedTimelineCard({
  item,
  onOpen,
}: {
  item: TimelineItem;
  onOpen: () => void;
}) {
  const tier = TIMELINE_TIERS[item.tier];
  const isGoldTier = item.tier === "gold" || item.tier === "premium";
  const flowLabels = flowLabelsFor(item);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`앞으로 ${item.label} ${tier.name}(${tier.priceLabel}) 잠금 미리보기 — 눌러서 출시 알림 신청`}
      className={`${
        isGoldTier ? "gold-frame" : "glass"
      } group relative block w-full overflow-hidden p-4 text-left transition active:scale-[0.99]`}
    >
      {/* 기간 제목 · 점수 티저는 살짝 보이게 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
              isGoldTier
                ? "border-gold/50 bg-gold/15 text-gold-soft"
                : "border-lilac/45 bg-violet-500/15 text-lilac"
            }`}
          >
            앞으로 {item.label}
          </span>
          <span className="text-[10.5px] font-bold text-white/45">{item.range}</span>
        </div>
        <span
          className={`rounded-full border px-2.5 py-1 text-[9.5px] font-extrabold ${
            isGoldTier
              ? "border-gold/45 bg-gold/10 text-gold-soft"
              : "border-lilac/40 bg-violet-500/10 text-lilac"
          }`}
        >
          🔒 {tier.name} · {tier.priceLabel}
        </span>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-wide text-white/40">한 줄 키워드</p>
          <p className="mt-0.5 text-[15px] font-extrabold text-white/90">
            {item.keyword}
          </p>
          <p className="mt-1 text-[12px] font-bold leading-snug text-white/65">
            {item.headline}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[9.5px] font-bold tracking-wide text-white/35">예상 지수</p>
          <span className="text-[26px] font-extrabold leading-none text-white/75">
            {clampScore(item.score)}
          </span>
          <span className="text-[10.5px] font-bold text-white/35"> /100</span>
        </div>
      </div>

      {/* 잠금 본문 — 블러 처리 */}
      <div className="relative mt-3">
        <div className="select-none space-y-2 blur-[3.5px]" aria-hidden="true">
          <p className="text-[12px] leading-relaxed text-white/70">{item.teaser}</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-linear-to-r from-lilac to-gold"
              style={{ width: `${clampScore(item.score)}%` }}
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {item.flow.map((value, index) => (
              <div key={index} className="flex flex-col items-center gap-1">
                <div className="flex h-10 w-full items-end overflow-hidden rounded-md bg-white/5">
                  <div
                    className="w-full rounded-md bg-linear-to-t from-violet-500/70 to-gold/80"
                    style={{ height: `${Math.max(16, clampScore(value))}%` }}
                  />
                </div>
                <span className="text-[9px] font-bold text-white/45">
                  {flowLabels[index] ?? `${index + 1}구간`}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[12px] leading-relaxed text-white/65">{item.advice}</p>
          <ul className="space-y-1">
            {item.detail.map((line, index) => (
              <li key={index} className="text-[11.5px] leading-relaxed text-white/65">
                ✦ {line}
              </li>
            ))}
          </ul>
        </div>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5">
          <span
            className={`rounded-full border px-4 py-1.5 text-[11.5px] font-extrabold shadow-lg backdrop-blur ${
              isGoldTier
                ? "border-gold/45 bg-night-900/85 text-gold-soft"
                : "border-lilac/45 bg-night-900/85 text-lilac"
            }`}
          >
            🔒 {item.label} {tier.name} · {tier.priceLabel}
          </span>
          <span className="rounded-full bg-night-900/70 px-2.5 py-1 text-[10px] font-bold text-white/65 backdrop-blur group-hover:text-white/90">
            눌러서 출시 알림 신청 →
          </span>
        </div>
      </div>
    </button>
  );
}
