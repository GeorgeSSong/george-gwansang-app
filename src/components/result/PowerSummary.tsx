"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalysisResult, Gender, TimelineItem } from "@/lib/types";

/**
 * 결과 화면 상단 서머리 — 금전운 / 이성·인연운 2카드 + 인연 얼굴 이미지.
 * 어려운 관상 용어 없이, "그래서 뭐가 좋고 뭘 조심하면 되는지"가
 * 한 번에 읽히는 쉬운 말로만 쓴다. 단정·보장 표현 금지.
 */

function grade(score: number): string {
  if (score >= 90) return "아주 좋아요";
  if (score >= 82) return "좋아요";
  if (score >= 74) return "괜찮아요";
  if (score >= 65) return "보통이에요";
  return "천천히 좋아져요";
}

function clampScore(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** 시기: 근거가 뚜렷할 때만 월 단위로, 아니면 시기 없이 쉽게. */
function timingHint(timeline: TimelineItem[] | undefined, kind: "money" | "love"): string {
  const items = Array.isArray(timeline) ? timeline : [];
  const month3 = items.find((i) => i.key === "month3");
  const year1 = items.find((i) => i.key === "year1");

  const distinctPeak = (flow: number[] | undefined): number => {
    if (!flow || flow.length === 0) return -1;
    const best = flow.indexOf(Math.max(...flow));
    const avg = flow.reduce((a, b) => a + b, 0) / flow.length;
    return flow[best] >= 76 && flow[best] - avg >= 7 ? best : -1;
  };

  const m3Peak = distinctPeak(month3?.flow);
  if (m3Peak >= 0 && m3Peak < 3) {
    const month = ((new Date().getMonth() + m3Peak) % 12) + 1;
    const when = m3Peak === 0 ? "요즘" : `${month}월쯤`;
    return kind === "money"
      ? `${when} 돈 들어올 일이 생기기 쉬워요. 그때 놓치지 마세요.`
      : `${when} 좋은 사람을 만나기 쉬워요. 약속을 미루지 마세요.`;
  }
  const yPeak = distinctPeak(year1?.flow);
  if (yPeak >= 0) {
    const when = yPeak < 2 ? "올해 앞쪽" : "올해 뒤쪽";
    return kind === "money"
      ? `${when}에 돈 흐름이 가장 좋아요. 큰 결정은 그때 하세요.`
      : `${when}에 인연이 가장 잘 닿아요. 사람을 자주 만나세요.`;
  }
  return kind === "money"
    ? "급하게 굴지 마세요. 차분히 모으면 돈이 붙어요."
    : "기다리기보다 먼저 웃고 말 거는 쪽이 잘 풀려요.";
}

interface CardCopy {
  conclusion: string;
  headline: string;
  good: string;
  caution: string;
}

function moneyCopy(score: number): CardCopy {
  if (score >= 88)
    return {
      conclusion: "돈 들어와요. 올해는 모으는 해예요. 큰 지출만 피하면 돈이 남아요.",
      headline: "돈이 잘 모이는 얼굴이에요",
      good: "버는 것보다 모으는 힘이 강해요. 큰돈이 들어올 기회가 보여요.",
      caution: "기분 좋을 때 크게 쓰는 것만 조심하세요.",
    };
  if (score >= 80)
    return {
      conclusion: "돈 들어와요. 일한 만큼 들어오니, 들어온 돈부터 지키세요.",
      headline: "돈이 들어오기 쉬운 얼굴이에요",
      good: "일한 만큼 돈으로 돌아오는 편이에요. 부수입 기회도 보여요.",
      caution: "남에게 돈 빌려주는 일은 피하세요.",
    };
  if (score >= 72)
    return {
      conclusion: "조금씩 들어와요. 한 방보다 매달 모으는 쪽이 답이에요.",
      headline: "조금씩 쌓으면 크게 모여요",
      good: "한 번에 큰돈보다 꾸준히 모으는 쪽이 잘 맞아요.",
      caution: "충동구매만 줄이면 모이는 속도가 빨라져요.",
    };
  if (score >= 64)
    return {
      conclusion: "아직은 모을 때예요. 새는 돈만 막으면 바로 모이기 시작해요.",
      headline: "새는 돈만 막으면 모여요",
      good: "버는 힘은 있어요. 고정 지출만 정리하면 바로 티가 나요.",
      caution: "구독료·작은 지출이 모여 크게 새고 있어요.",
    };
  return {
    conclusion: "아직 아니에요. 지금은 쓰는 것보다 지키는 게 먼저예요.",
      headline: "지금은 모으는 연습이 필요해요",
    good: "작은 금액부터 모으는 습관이 나중에 큰돈이 돼요.",
    caution: "무리한 투자나 빚은 꼭 피하세요.",
  };
}

function loveCopy(score: number, animalName?: string): CardCopy {
  const animal = animalName ? `${animalName} 같은 분위기라 ` : "";
  if (score >= 88)
    return {
      conclusion: "생겨요. 가만히 있어도 다가오는 사람이 있어요. 골라서 만나세요.",
      headline: "이성이 먼저 다가오는 얼굴이에요",
      good: `${animal}첫인상이 강해요. 소개·모임에서 인연이 잘 생겨요.`,
      caution: "너무 빨리 마음을 정하지는 마세요.",
    };
  if (score >= 80)
    return {
      conclusion: "생겨요. 먼저 말 거는 사람이 인연이에요. 기다리면 놓쳐요.",
      headline: "좋은 인연이 닿기 쉬운 얼굴이에요",
      good: `${animal}편안하고 매력 있어 보여요. 먼저 표현하면 잘 풀려요.`,
      caution: "좋아하는 마음을 숨기면 기회를 놓쳐요.",
    };
  if (score >= 72)
    return {
      conclusion: "생겨요, 다만 천천히요. 두세 번 만난 사람 중에 있어요.",
      headline: "알수록 좋아지는 얼굴이에요",
      good: "처음보다 두세 번 만날 때 매력이 커져요. 오래가는 인연이 맞아요.",
      caution: "첫 만남에서 실망하고 포기하지 마세요.",
    };
  if (score >= 64)
    return {
      conclusion: "아직은 아니에요. 친구로 지내던 사람부터 다시 보세요.",
      headline: "편안함으로 사람을 끄는 얼굴이에요",
      good: "같이 있으면 편한 사람으로 보여요. 친구에서 연인으로 발전하기 쉬워요.",
      caution: "너무 편하게만 굴면 이성으로 안 보일 수 있어요.",
    };
  return {
    conclusion: "아직 아니에요. 지금은 혼자 있는 시간이 더 필요해요.",
      headline: "천천히 깊어지는 인연이 맞아요",
    good: "급한 만남보다 오래 알고 지낸 사람과 잘 맞아요.",
    caution: "외롭다고 아무나 만나지는 마세요.",
  };
}


interface PartnerProfile {
  animal: string;
  traitsKo: string;
  traitsEn: string;
  reason: string;
}

/** 내 동물상과 보완 관계인 상대 동물상·인상을 정한다 (그냥 예쁜 얼굴이 아니라 궁합 얼굴). */
function partnerProfile(myAnimal?: string): PartnerProfile {
  const mine = (myAnimal ?? "").replace(/상$/, "");
  const table: Array<[string[], PartnerProfile]> = [
    [["고양이"], { animal: "강아지상", traitsKo: "둥글고 다정한 눈, 잘 웃는 입매", traitsEn: "soft round friendly eyes, warm smiling mouth, approachable puppy-like charm", reason: "도도한 고양이상인 당신에게는 먼저 다가와 주는 강아지상이 궁합이 좋아요." }],
    [["강아지"], { animal: "고양이상", traitsKo: "살짝 올라간 눈꼬리, 도도하고 또렷한 인상", traitsEn: "slightly upturned eyes, chic and distinct cat-like charm", reason: "다정한 강아지상인 당신에게는 도도한 고양이상이 서로 끌리는 궁합이에요." }],
    [["토끼"], { animal: "곰상", traitsKo: "넓은 이마, 듬직하고 편안한 인상", traitsEn: "broad forehead, sturdy calm bear-like reassurance", reason: "여린 토끼상인 당신에게는 듬직하게 지켜주는 곰상이 궁합이 좋아요." }],
    [["곰"], { animal: "토끼상", traitsKo: "맑고 큰 눈, 부드럽고 사랑스러운 인상", traitsEn: "clear big eyes, soft lovable bunny-like charm", reason: "듬직한 곰상인 당신에게는 부드러운 토끼상이 마음을 녹이는 궁합이에요." }],
    [["사슴"], { animal: "여우상", traitsKo: "또렷한 눈매, 영리하고 매력적인 인상", traitsEn: "defined eyes, clever charming fox-like allure", reason: "맑은 사슴상인 당신에게는 영리한 여우상이 서로 자극이 되는 궁합이에요." }],
    [["여우"], { animal: "사슴상", traitsKo: "맑고 순한 눈, 깨끗하고 단정한 인상", traitsEn: "clear gentle eyes, clean neat deer-like purity", reason: "매력적인 여우상인 당신에게는 맑은 사슴상이 균형을 잡아주는 궁합이에요." }],
    [["늑대", "흑표범", "아기사자"], { animal: "햄스터상", traitsKo: "동글동글한 볼, 귀엽고 순한 인상", traitsEn: "round soft cheeks, cute gentle hamster-like charm", reason: "강한 인상인 당신에게는 순하고 귀여운 햄스터상이 부드럽게 어울려요." }],
    [["햄스터", "다람쥐", "쿼카", "카피바라", "수달", "랫서판다"], { animal: "늑대상", traitsKo: "날렵한 턱선, 시크하고 믿음직한 인상", traitsEn: "sharp jawline, chic dependable wolf-like charm", reason: "귀여운 인상인 당신에게는 시크하게 챙겨주는 늑대상이 궁합이 좋아요." }],
    [["백조"], { animal: "부엉이상", traitsKo: "깊고 차분한 눈, 지적인 인상", traitsEn: "deep calm eyes, intellectual owl-like composure", reason: "우아한 백조상인 당신에게는 차분하고 지적인 부엉이상이 잘 맞아요." }],
    [["부엉이"], { animal: "백조상", traitsKo: "긴 목선, 우아하고 깨끗한 인상", traitsEn: "elegant neck line, graceful swan-like cleanliness", reason: "지적인 부엉이상인 당신에게는 우아한 백조상이 서로 빛나는 궁합이에요." }],
  ];
  for (const [keys, profile] of table) {
    if (keys.some((k) => mine.includes(k))) return profile;
  }
  return {
    animal: "강아지상",
    traitsKo: "다정한 눈, 잘 웃는 입매, 편안한 인상",
    traitsEn: "kind eyes, warm smiling mouth, comfortable friendly charm",
    reason: "당신 얼굴 분위기에는 다정하게 다가오는 강아지상이 궁합이 좋아요.",
  };
}

/** 나와 어울리는 인연의 얼굴 — 성별 자동 구분 후 결과 화면에서 바로 생성 */
function SoulmateFace({ result, loveScore }: { result: AnalysisResult; loveScore: number }) {
  const myGender: Gender =
    result.profile?.gender && result.profile.gender !== "unspecified"
      ? result.profile.gender
      : (result.profile?.detectedGender ?? "unspecified");
  const [partner, setPartner] = useState<"female" | "male">(
    myGender === "female" ? "male" : "female",
  );
  const [state, setState] = useState<"loading" | "done" | "fallback">("loading");
  const [image, setImage] = useState<string | null>(null);
  const profile = partnerProfile(result.animal?.name);
  const startedRef = useRef(false);

  const generate = useCallback(
    async (partnerGender: "female" | "male") => {
      setState("loading");
      try {
        const res = await fetch("/api/soulmate-face", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            partnerGender,
            animal: result.animal?.name,
            partnerAnimal: profile.animal,
            partnerTraits: profile.traitsEn,
            energy: result.energy,
            keywords: result.keywords?.slice(0, 4),
            loveScore,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          image?: string | null;
          clientPrompt?: string;
        };
        if (data.image) {
          setImage(data.image);
          setState("done");
          return;
        }
        if (data.clientPrompt) {
          const models = ["flux", "turbo", "flux", "default", "turbo", "flux", "turbo", "flux"];
          for (let attempt = 0; attempt < models.length; attempt += 1) {
            const model = models[attempt];
            const seed = Math.floor(Math.random() * 10_000_000);
            const modelParam = model === "default" ? "" : `&model=${model}`;
            const url =
              `https://image.pollinations.ai/prompt/${encodeURIComponent(data.clientPrompt)}` +
              `?width=768&height=960${modelParam}&nologo=true&private=true&seed=${seed}&referrer=gwansang-lab`;
            try {
              const imgRes = await fetch(url);
              const type = imgRes.headers.get("content-type") || "";
              if (imgRes.ok && type.startsWith("image/")) {
                const blob = await imgRes.blob();
                if (blob.size > 10_000) {
                  setImage(URL.createObjectURL(blob));
                  setState("done");
                  return;
                }
              }
            } catch {
              // 다음 시도로
            }
            await new Promise((r) => setTimeout(r, 1200 + attempt * 400));
          }
        }
        setState("fallback");
      } catch {
        setState("fallback");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, loveScore],
  );

  // 결과 화면이 나오면 버튼 없이 자동으로 인연 얼굴을 생성한다.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void generate(partner);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function togglePartner() {
    const next = partner === "female" ? "male" : "female";
    setPartner(next);
    setImage(null);
    void generate(next);
  }

  return (
    <div className="mt-2.5 rounded-2xl border border-pink-400/35 bg-pink-500/8 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-extrabold text-white">💘 나와 어울리는 인연의 얼굴</p>
        <button
          type="button"
          onClick={togglePartner}
          disabled={state === "loading"}
          className="shrink-0 rounded-full border border-pink-300/40 bg-black/25 px-3 py-1.5 text-[11.5px] font-extrabold text-pink-100 disabled:opacity-50"
        >
          ⇄ {partner === "female" ? "남자 얼굴로 전환" : "여자 얼굴로 전환"}
        </button>
      </div>
      <p className="mt-1 text-[11.5px] leading-relaxed text-white/65">
        내 얼굴 분위기와 잘 맞는 {partner === "female" ? "여자" : "남자"} 인연의 얼굴이에요.
      </p>
      <p className="mt-2 rounded-xl border border-pink-300/25 bg-black/20 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-pink-100/90">
        궁합 상대는 {profile.animal} · {profile.traitsKo}
        <span className="mt-0.5 block font-semibold text-white/65">{profile.reason}</span>
      </p>

      {state === "loading" && (
        <div className="mt-3 flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-xl bg-black/25">
          <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-pink-300/30 border-t-pink-200" />
          <p className="text-[12px] font-bold text-white/70">어울리는 얼굴을 그리고 있어요…</p>
        </div>
      )}

      {state === "done" && image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt="나와 어울리는 가상의 인연 얼굴"
          className="mt-3 aspect-square w-full rounded-xl object-cover"
        />
      )}

      {state === "fallback" && (
        <div className="mt-3 flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl bg-black/25 px-6 text-center">
          <span className="text-4xl" aria-hidden="true">🫥</span>
          <p className="text-[12px] leading-relaxed text-white/65">
            지금은 얼굴을 그릴 수 없어요. 잠시 뒤 다시 눌러보세요.
          </p>
          <button
            type="button"
            onClick={() => void generate(partner)}
            className="mt-1 rounded-lg border border-white/20 px-3 py-1.5 text-[12px] font-bold text-white/85"
          >
            다시 그려보기
          </button>
        </div>
      )}

      <p className="mt-2 text-center text-[10px] text-white/35">
        실제 사람이 아닌, 가상의 인연 이미지예요.
      </p>
    </div>
  );
}

export function PowerSummary({ result }: { result: AnalysisResult }) {
  const wealthScore = clampScore(result.fortunes?.wealth?.score, result.score ?? 70);
  const loveScore = clampScore(result.fortunes?.love?.score, result.score ?? 70);

  const cards = [
    {
      key: "money" as const,
      emoji: "💰",
      label: "금전운",
      score: wealthScore,
      copy: moneyCopy(wealthScore),
      timing: timingHint(result.timeline, "money"),
      accent: "border-gold/55 bg-linear-to-br from-gold/18 via-amber-500/10 to-transparent",
      scoreClass: "text-gold-soft",
    },
    {
      key: "love" as const,
      emoji: "💘",
      label: "이성·인연운",
      score: loveScore,
      copy: loveCopy(loveScore, result.animal?.name),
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
                <span className={`text-[22px] font-black ${card.scoreClass}`}>{card.score}점</span>
                <span className="block mt-1 text-[9.5px] font-extrabold text-white/55">
                  {grade(card.score)}
                </span>
              </p>
            </div>
            <p className="mt-2 rounded-xl bg-white/12 px-2.5 py-2 text-[12.5px] font-extrabold leading-snug text-white">
              결론: {card.copy.conclusion}
            </p>
            <h2 className="mt-2 text-[14px] font-extrabold leading-snug text-white/90">
              {card.copy.headline}
            </h2>
            <p className="mt-2 text-[11.5px] leading-relaxed text-white/72">
              <span className="font-extrabold text-white/90">좋은 점 </span>
              {card.copy.good}
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/72">
              <span className="font-extrabold text-white/90">조심할 점 </span>
              {card.copy.caution}
            </p>
            <p className="mt-2 rounded-xl border border-white/10 bg-black/20 px-2.5 py-2 text-[11px] font-bold leading-relaxed text-white/82">
              ⏰ {card.timing}
            </p>
          </article>
        ))}
      </div>
      <SoulmateFace result={result} loveScore={loveScore} />
      <p className="mt-2 text-center text-[10px] text-white/35">
        재미로 가볍게 봐주세요. 결정은 언제나 본인 몫이에요.
      </p>
    </section>
  );
}
