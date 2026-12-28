"use client";

import { useLocale } from "@/lib/i18n";
import type { AnalysisResult, FacePartReading } from "@/lib/types";

const PART_EMOJI: Record<string, string> = {
  forehead: "🌙", eyes: "👁️", nose: "👃", cheekbones: "✨", mouth: "👄", chin: "🏔️",
  noseMouth: "👃", jawBalance: "🏔️",
};

/** 운 카드 ↔ 근거 부위 연결 */
const BASIS: Array<{ fortune: "wealth" | "love" | "career"; parts: string[] }> = [
  { fortune: "wealth", parts: ["nose", "mouth", "noseMouth"] },
  { fortune: "love", parts: ["eyes", "mouth", "noseMouth"] },
  { fortune: "career", parts: ["forehead", "cheekbones", "jawBalance"] },
];

/**
 * 이목구비로 보는 내 관상 — 운 카드 위에 배치.
 * 총평 타입 결론 먼저, 부위별 특징/해석/조언. 옛 저장 결과(faceReading 없음)는
 * 기존 features 3포인트로 대체해 보여준다.
 */
export function FaceReadingSection({ result }: { result: AnalysisResult }) {
  const { t } = useLocale();
  const fr = result.faceReading;
  const parts: FacePartReading[] = fr?.parts?.length
    ? fr.parts
    : result.features.map((f) => ({
        part: f.part as FacePartReading["part"],
        label: f.label,
        term: f.headline,
        trait: f.description,
        reading: "",
        advice: "",
      }));
  if (!parts.length) return null;

  const basisLines = BASIS.map(({ fortune, parts: ids }) => {
    const found = parts.filter((p) => ids.includes(p.part));
    if (!found.length) return null;
    return { fortune, text: found.map((p) => `${p.label}(${p.term})`).join(" · ") };
  }).filter(Boolean) as Array<{ fortune: "wealth" | "love" | "career"; text: string }>;

  return (
    <section className="mt-8">
      <div className="star-divider">FACE READING</div>
      <h2 className="section-title mt-4 text-center text-[20px]">{t("faceReadingTitle")}</h2>

      {/* 총평 타입 — 결론 먼저 */}
      <article className="gold-frame mt-4 p-4">
        <p className="text-[11px] font-extrabold tracking-wide text-gold-soft">{t("faceTypeLabel")}</p>
        <h3 className="mt-1.5 text-[17px] font-extrabold leading-snug text-white">
          {fr?.typeTitle ?? result.title}
        </h3>
        {fr?.typeConclusion ? (
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/75">{fr.typeConclusion}</p>
        ) : null}
      </article>

      {/* 부위별 카드 */}
      <div className="mt-3 space-y-2">
        {parts.map((p, i) => (
          <details key={`${p.part}-${i}`} className="glass group p-3.5" open={i === 0}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="text-[10.5px] font-bold text-lilac">
                  {PART_EMOJI[p.part] ?? "✦"} {p.label} · {p.term}
                </span>
                <span className="block truncate text-[13px] font-semibold text-white/85">{p.trait}</span>
              </span>
              <span className="shrink-0 text-white/40 transition-transform group-open:rotate-180">▾</span>
            </summary>
            <div className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed">
              {p.trait ? (
                <p className="text-white/68"><b className="text-white/85">{t("traitLabel")}</b> — {p.trait}</p>
              ) : null}
              {p.reading ? (
                <p className="text-white/68"><b className="text-white/85">{t("readingLabel")}</b> — {p.reading}</p>
              ) : null}
              {p.advice ? (
                <p className="text-gold-soft/90"><b>{t("adviceLabel")}</b> — {p.advice}</p>
              ) : null}
            </div>
          </details>
        ))}
      </div>

      {/* 운 카드 근거 연결 */}
      {basisLines.length ? (
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-3.5">
          <p className="text-[11px] font-extrabold tracking-wide text-white/50">{t("fortuneBasis")}</p>
          <ul className="mt-1.5 space-y-1 text-[12px] leading-relaxed text-white/70">
            {basisLines.map((b) => (
              <li key={b.fortune}>
                <b className="text-gold-soft">{t(b.fortune === "wealth" ? "money" : b.fortune === "love" ? "love" : "achieve")}</b>
                {" ← "}{b.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
