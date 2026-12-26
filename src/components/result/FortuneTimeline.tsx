"use client";

import { useState } from "react";
import type { TimelineItem } from "@/lib/types";
import { useLocale } from "@/lib/i18n";
import { ZoomLightbox } from "@/components/Lightbox";
const LABEL_KEY: Record<string,string> = {month1:"m1",month3:"m3",month6:"m6",year1:"y1",year3:"y3",year5:"y5"};

/**
 * 운세 타임라인 — 1개월·3개월·1년·3년 모두 무료 공개 (유료 잠금 없음).
 */
const VISIBLE_KEYS = ["month1", "month3", "year1", "year3"];

export function FortuneTimeline({ items }: { items: TimelineItem[] }) {
  const { t } = useLocale();
  // 위에서부터 1개월 → 3개월 → 1년 → 3년 순차 표시 (데이터 순서와 무관하게 고정)
  const visible = VISIBLE_KEYS.map((key) => items.find((item) => item.key === key)).filter(
    (item): item is TimelineItem => Boolean(item),
  );

  return (
    <section className="mt-8" aria-label={t("futureFortune")}>
      <h2 className="section-title text-center text-[20px]">{t("futureFortune")}</h2>
      <p className="mt-1.5 text-center text-[11px] font-bold text-white/55">
        1개월 → 3개월 → 1년 → 3년
      </p>
      <p className="mt-1 text-center text-[11.5px] font-semibold text-gold-soft">
        {t("preopenBanner")}
      </p>

      <div className="mt-4 space-y-2.5">
        {visible.map((item) => (
          <OpenCard key={item.key} item={item} />
        ))}
      </div>

    </section>
  );
}

function OpenCard({ item, purchased }: { item: TimelineItem; purchased?: boolean }) {
  const { t } = useLocale();
  const [zoom, setZoom] = useState(false);
  const render = (large: boolean) => (
    <article
      onClick={large ? undefined : () => setZoom(true)}
      className={`${large ? "w-[min(92vw,560px)] bg-[#17122b] p-6" : "glass cursor-zoom-in p-4"} rounded-2xl border border-white/10`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className={`${large ? "text-[15px]" : "text-[11px]"} font-extrabold text-gold-soft`}>
            {t("nextPrefix")}{t((LABEL_KEY[item.key] ?? "m1") as never)}{t("freeSuffix")}
            {purchased ? (
              <span className="ml-1.5 rounded-full bg-mint px-1.5 py-0.5 text-[9px] font-extrabold text-[#10251c]">
                {t("tierOpened")}
              </span>
            ) : null}
          </p>
          <h3 className={`mt-1 ${large ? "text-[24px]" : "text-[16px]"} font-extrabold text-white`}>{item.keyword}</h3>
          <p className={`mt-0.5 ${large ? "text-[18px]" : "text-[12.5px]"} font-semibold leading-snug text-white/75`}>
            {item.headline}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span className={`${large ? "text-[42px]" : "text-[28px]"} font-extrabold leading-none text-gold-soft`}>
            {Math.round(item.score)}
          </span>
          <span className="text-[11px] font-bold text-white/40"> /100</span>
        </div>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-linear-to-r from-lilac to-gold"
          style={{ width: `${Math.max(0, Math.min(100, item.score))}%` }}
        />
      </div>
      <p className={`mt-2.5 ${large ? "text-[18px]" : "text-[12.5px]"} leading-relaxed text-white/72`}>{item.advice}</p>
      <details className="group mt-2" open={large || undefined} onClick={(e) => e.stopPropagation()}>
        <summary className={`cursor-pointer list-none ${large ? "text-[16px]" : "text-[11.5px]"} font-bold text-lilac`}>
          {t("actionTips")} <span className="inline-block transition-transform group-open:rotate-180">▾</span>
        </summary>
        <ul className="mt-2 space-y-1.5">
          {item.detail.map((tip, index) => (
            <li key={index} className={`flex gap-2 ${large ? "text-[17px]" : "text-[12px]"} leading-relaxed text-white/68`}>
              <span className="text-gold/80" aria-hidden="true">✦</span>
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </details>
    </article>
  );
  return (
    <>
      {render(false)}
      {zoom ? (
        <ZoomLightbox label={item.keyword} onClose={() => setZoom(false)}>
          {render(true)}
        </ZoomLightbox>
      ) : null}
    </>
  );
}
