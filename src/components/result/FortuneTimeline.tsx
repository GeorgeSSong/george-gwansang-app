"use client";

import { useState } from "react";
import { ReleaseAlertModal, type PaidTier } from "@/components/result/ReleaseAlertModal";
import { TIMELINE_SPEC, TIMELINE_TIERS } from "@/lib/timeline";
import type { TimelineItem } from "@/lib/types";

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function flowLabelsFor(item: TimelineItem): string[] {
  const spec = TIMELINE_SPEC.find((s) => s.key === item.key);
  return spec?.flowLabels ?? ["1구간", "2구간", "3구간", "4구간"];
}

/**
 * '앞으로의 운세 타임라인' 섹션.
 * - 1개월: 무료 전체 공개 (점수·4주 흐름 그래프·핵심 조언·행동 팁)
 * - 6개월 · 1년: 베이직 팩 (예정가 990원) 잠금 미리보기
 * - 3년 · 5년: 프리미엄 팩 (예정가 3,900원) 잠금 미리보기
 */
export function FortuneTimeline({ items }: { items: TimelineItem[] }) {
  const [modalTier, setModalTier] = useState<PaidTier | null>(null);
  const freeItem = items.find((item) => item.tier === "free");
  const lockedItems = items.filter((item) => item.tier !== "free");

  return (
    <section className="mt-8" aria-label="앞으로의 운세 타임라인">
      <div className="star-divider">TIMELINE</div>
      <h2 className="section-title mt-4 text-center text-[20px]">앞으로의 운세 타임라인</h2>
      <p className="mt-2 text-center text-[11.5px] leading-relaxed text-white/50">
        지금부터 <strong className="text-gold-soft">1개월</strong>은 무료로 전부 공개!
        <br />
        6개월·1년은 베이직 팩, 3년·5년은 프리미엄 팩으로 이어지는 점진적 타임라인이에요.
      </p>

      <div className="mt-4 space-y-2.5">
        {freeItem ? <FreeMonthCard item={freeItem} /> : null}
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
/* 1개월 — 무료 전체 공개 카드                                           */
/* ------------------------------------------------------------------ */

function FreeMonthCard({ item }: { item: TimelineItem }) {
  const flowLabels = flowLabelsFor(item);

  return (
    <article className="gold-frame relative overflow-hidden p-4 fade-up">
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gold/15 blur-2xl"
        aria-hidden="true"
      />
      <div className="relative">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-gold/50 bg-gold/15 px-2.5 py-1 text-[11px] font-extrabold text-gold-soft">
              앞으로 {item.label}
            </span>
            <span className="text-[10.5px] font-bold text-white/45">{item.range}</span>
          </div>
          <span className="rounded-full border border-mint/40 bg-mint/10 px-2.5 py-1 text-[10px] font-extrabold text-mint">
            무료 공개
          </span>
        </div>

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

        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-linear-to-r from-lilac to-gold"
            style={{ width: `${clampScore(item.score)}%` }}
          />
        </div>

        {/* 4주 흐름 그래프 */}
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

        {/* 이번 달 구체적 행동 팁 */}
        <div className="mt-3.5 rounded-2xl border border-gold/25 bg-gold/10 p-3.5">
          <p className="text-[11px] font-extrabold tracking-wide text-gold-soft">
            이번 달 행동 팁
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
/* 6개월·1년(베이직) / 3년·5년(프리미엄) — 잠금 미리보기 카드              */
/* ------------------------------------------------------------------ */

function LockedTimelineCard({
  item,
  onOpen,
}: {
  item: TimelineItem;
  onOpen: () => void;
}) {
  const tier = TIMELINE_TIERS[item.tier];
  const isPremium = item.tier === "premium";
  const flowLabels = flowLabelsFor(item);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${item.label} ${tier.name} 잠금 미리보기 — 눌러서 출시 알림 신청`}
      className={`${
        isPremium ? "gold-frame" : "glass"
      } group relative block w-full overflow-hidden p-4 text-left transition active:scale-[0.99]`}
    >
      {/* 기간 제목 · 점수 티저는 살짝 보이게 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
              isPremium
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
            isPremium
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
              isPremium
                ? "border-gold/45 bg-night-900/85 text-gold-soft"
                : "border-lilac/45 bg-night-900/85 text-lilac"
            }`}
          >
            🔒 {tier.name} · {tier.priceLabel}
          </span>
          <span className="rounded-full bg-night-900/70 px-2.5 py-1 text-[10px] font-bold text-white/65 backdrop-blur group-hover:text-white/90">
            눌러서 출시 알림 신청 →
          </span>
        </div>
      </div>
    </button>
  );
}
