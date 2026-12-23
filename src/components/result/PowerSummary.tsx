"use client";

import type { AnalysisResult, TimelineItem } from "@/lib/types";

/**
 * 결과 화면 상단 강력 서머리 — 금전운 / 이성·인연운 2카드.
 * 기존 분석 결과(재물운·연애운 점수/헤드라인, 관상 특징, 사주, 타임라인 흐름)를
 * 재사용해 규칙 기반으로 생성한다. 데이터가 비어 있어도 폴백 문구로 채운다.
 * 단정·보장 표현 없이 "흐름/힌트" 톤을 유지한다.
 */

function grade(score: number): string {
  if (score >= 90) return "S등급";
  if (score >= 82) return "A등급";
  if (score >= 74) return "B등급";
  if (score >= 65) return "C등급";
  return "성장 중";
}

function clampScore(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * 시기 표현은 만들어낸 느낌이 들지 않게:
 * - 주차 단정 금지. 타임라인 피크가 평균보다 뚜렷하게 높을 때만 월 단위로 부드럽게.
 * - 근거가 약하면 시기 없이 흐름 중심 문장으로.
 */
function timingHint(timeline: TimelineItem[] | undefined, kind: "money" | "love"): string {
  const items = Array.isArray(timeline) ? timeline : [];
  const month3 = items.find((i) => i.key === "month3");
  const year1 = items.find((i) => i.key === "year1");

  const distinctPeak = (flow: number[] | undefined): number => {
    if (!flow || flow.length === 0) return -1;
    const best = flow.indexOf(Math.max(...flow));
    const avg = flow.reduce((a, b) => a + b, 0) / flow.length;
    // 피크가 평균보다 7점 이상 높고 절대값도 강할 때만 시기를 말합니다.
    return flow[best] >= 76 && flow[best] - avg >= 7 ? best : -1;
  };

  const m3Peak = distinctPeak(month3?.flow);
  if (m3Peak >= 0 && m3Peak < 3) {
    const month = new Date().getMonth() + 1 + m3Peak;
    const label = m3Peak === 0 ? "가까운 흐름에서" : `${((month - 1) % 12) + 1}월쯤 흐름이 열리는 시기에`;
    return kind === "money"
      ? `${label} 돈의 결이 한 번 살아나는 그림이에요`
      : `${label} 인연이 닿기 쉬운 결이 보여요`;
  }
  const yPeak = distinctPeak(year1?.flow);
  if (yPeak >= 0) {
    const half = yPeak < 2 ? "상반기 흐름에서" : "하반기 흐름에서";
    return kind === "money"
      ? `올해는 ${half} 재물의 결이 가장 또렷해지는 그림이에요`
      : `올해는 ${half} 인연운의 결이 가장 짙어지는 그림이에요`;
  }
  return kind === "money"
    ? "시기를 좇기보다, 흐름이 모일 때 한 번에 움직이는 쪽이 맞아요"
    : "시기보다 표현이 먼저예요 — 마음을 여는 작은 신호가 인연을 불러요";
}

function moneyHeadline(score: number, fortuneHeadline?: string): string {
  if (score >= 88) return "돈이 모이는 얼굴, 흐름을 타면 커져요";
  if (score >= 80) return "돈이 들어오는 얼굴, 시기를 타면 열려요";
  if (score >= 72) return "쌓을수록 단단해지는 재물 그릇이에요";
  if (score >= 64) return "새는 곳만 막으면 모이기 시작해요";
  return fortuneHeadline?.trim() || "천천히 그릇을 넓혀가는 재물운이에요";
}

function loveHeadline(score: number, fortuneHeadline?: string): string {
  if (score >= 88) return "이성이 먼저 알아보는 매력의 얼굴이에요";
  if (score >= 80) return "인연이 닿기 쉬운 얼굴, 표현이 열쇠예요";
  if (score >= 72) return "알수록 빠져드는, 오래가는 인연상";
  if (score >= 64) return "편안함으로 사람을 끌어당기는 얼굴";
  return fortuneHeadline?.trim() || "천천히 깊어지는 인연의 결이에요";
}

export function PowerSummary({ result }: { result: AnalysisResult }) {
  const wealthScore = clampScore(result.fortunes?.wealth?.score, result.score ?? 70);
  const loveScore = clampScore(result.fortunes?.love?.score, result.score ?? 70);

  const noseMouth = result.features?.find((f) => f.part === "noseMouth");
  const eyes = result.features?.find((f) => f.part === "eyes");
  const saju = result.saju;

  const moneyBasis = [
    noseMouth?.headline?.trim() || "코·입 주변의 균형이 재물의 그릇을 보여줘요",
    saju ? `${saju.dayMaster} 일간에 ${saju.dominantElement} 기운이 겹쳐 돈의 결을 받쳐줘요` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const loveBasis = [
    eyes?.headline?.trim() ||
      `${result.animal?.name ?? "동물상"}의 분위기가 첫인상 매력을 만들어요`,
    saju ? `${saju.zodiac}띠의 결에 ${result.energy} 기운이 인연을 불러요` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const cards = [
    {
      key: "money",
      emoji: "💰",
      label: "금전운",
      score: wealthScore,
      headline: moneyHeadline(wealthScore, result.fortunes?.wealth?.headline),
      basis: moneyBasis,
      timing: timingHint(result.timeline, "money"),
      accent: "border-gold/55 bg-linear-to-br from-gold/18 via-amber-500/10 to-transparent",
      scoreClass: "text-gold-soft",
    },
    {
      key: "love",
      emoji: "💘",
      label: "이성·인연운",
      score: loveScore,
      headline: loveHeadline(loveScore, result.fortunes?.love?.headline),
      basis: loveBasis,
      timing: timingHint(result.timeline, "love"),
      accent: "border-pink-400/45 bg-linear-to-br from-pink-500/16 via-violet-500/10 to-transparent",
      scoreClass: "text-pink-200",
    },
  ];

  return (
    <section aria-label="금전운·인연운 핵심 서머리" className="mt-3 fade-up">
      <div className="grid grid-cols-2 gap-2.5">
        {cards.map((card) => (
          <article
            key={card.key}
            className={`rounded-2xl border p-3.5 shadow-[0_14px_40px_-22px_rgba(0,0,0,0.9)] ${card.accent}`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-extrabold tracking-wide text-white/70">
                <span aria-hidden="true">{card.emoji} </span>
                {card.label}
              </p>
              <p className="shrink-0 text-right leading-none">
                <span className={`text-[22px] font-black ${card.scoreClass}`}>{card.score}</span>
                <span className="block mt-1 text-[9.5px] font-extrabold text-white/55">
                  {grade(card.score)}
                </span>
              </p>
            </div>
            <h2 className="mt-1.5 text-[15px] font-extrabold leading-snug text-white">
              {card.headline}
            </h2>
            <p className="mt-2 text-[11.5px] leading-relaxed text-white/68">{card.basis}</p>
            <p className="mt-2 rounded-xl border border-white/10 bg-black/20 px-2.5 py-2 text-[11px] font-bold leading-relaxed text-white/82">
              ⏰ {card.timing}
            </p>
          </article>
        ))}
      </div>
      <p className="mt-2 text-center text-[10px] text-white/35">
        재미 반, 진심 반으로 봐주세요 — 흐름의 힌트일 뿐, 결정은 언제나 본인 몫이에요.
      </p>
    </section>
  );
}
