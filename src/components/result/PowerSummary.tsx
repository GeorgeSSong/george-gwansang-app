"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, type Locale } from "@/lib/i18n";
import { findAnimal, localizedAnimalBase } from "@/lib/animal";
import type { AnalysisResult, Gender, TimelineItem } from "@/lib/types";
import { saveImageToPhone } from "@/lib/save-image";
import { Lightbox, ZoomLightbox } from "@/components/Lightbox";
import { SITE_CONFIG } from "@/config/site";
import {
  AGE_TRANSFORM_PACKS,
  SOULMATE_PACKS,
  ageTransformPackById,
  soulmatePackById,
  type AgeTransformPackId,
  type SoulmatePackId,
} from "@/lib/counsel-packs";
import { grantExtraCounselCredit } from "@/lib/counsel";
import { gaEvent } from "@/lib/ga";
import {
  PAYMENT_METHOD_LABELS,
  availablePaymentMethods,
  buildAgeTransformRedirectUrl,
  buildSoulmateRedirectUrl,
  getPortOneClientConfig,
  requestGenericPayment,
  type PaymentMethodId,
} from "@/lib/payment";
import {
  SOULMATE_EVENT,
  clearPendingSoulmateDraw,
  consumeSoulmateCredit,
  grantSoulmateCredit,
  loadPaidSoulmateImage,
  removePaidSoulmateImageDecade,
  savedSoulmateDecades,
  loadPendingSoulmateDraw,
  savePaidSoulmateImage,
  savePendingSoulmateDraw,
  soulmateCreditsLeft,
} from "@/lib/soulmate";
import { loadAgePhoto, resultIdentity } from "@/lib/storage";
import { beautyLabel, renderBeautifiedPreview, type BeautyMode } from "@/lib/beautify";
import { soulmateSampleSrc } from "@/lib/soulmate-samples";
import {
  AGE_DECADES,
  selfAgeDecadesFromAge,
  decadeForAge,
  partnerDecadeForSelfDecade,
  sanitizeAgeDecade,
  sanitizeSelfAgeDecade,
  selfDecadeForAge,
  type AgeDecade,
  type SelfAgeDecade,
} from "@/lib/soulmate-age";
import {
  AGE_TRANSFORM_EVENT,
  ageTransformCreditsLeft,
  clearPendingAgeTransformDraw,
  consumeAgeTransformCredit,
  grantAgeTransformCredit,
  loadAgeTransformImage,
  removeAgeTransformImageDecade,
  savedAgeTransformDecades,
  loadPendingAgeTransformDraw,
  saveAgeTransformImage,
  savePendingAgeTransformDraw,
} from "@/lib/age-transform";

/**
 * 결과 화면 상단 서머리 — 금전운 / 이성·인연운 2카드 + 인연 얼굴 이미지.
 * 어려운 관상 용어 없이, "그래서 뭐가 좋고 뭘 조심하면 되는지"가
 * 한 번에 읽히는 쉬운 말로만 쓴다. 단정·보장 표현 금지.
 */

function gradeKey(score: number): "gradeGreat"|"gradeGood"|"gradeOk"|"gradeMid"|"gradeSlow" {
  if (score >= 90) return "gradeGreat";
  if (score >= 82) return "gradeGood";
  if (score >= 74) return "gradeOk";
  if (score >= 65) return "gradeMid";
  return "gradeSlow";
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



const L10N: Record<Exclude<Locale,"ko">, Record<"money"|"love"|"achieve"|"lotto", CardCopy[]>> = {
  en: {
    money: [
      {conclusion:"Money is coming in. Keep big spending in check and it will stay.",headline:"A face that attracts money",good:"Strong at saving what you earn.",caution:"Avoid big impulse purchases."},
      {conclusion:"Money is coming in. Protect what arrives first.",headline:"Money flows to you easily",good:"Your work turns into income.",caution:"Avoid lending money."},
      {conclusion:"It comes in little by little. Steady saving is the answer.",headline:"Small savings grow big",good:"Consistency beats one big hit.",caution:"Cut impulse buys."},
      {conclusion:"Not yet — it's time to save. Plug the leaks first.",headline:"Stop the leaks and it builds",good:"Earning power is there.",caution:"Small subscriptions add up."},
      {conclusion:"Not yet. Protecting beats spending right now.",headline:"Practice saving first",good:"Small habits become big money.",caution:"Avoid risky investment or debt."},
    ],
    love: [
      {conclusion:"Yes — someone approaches you. Choose well.",headline:"Others come to you first",good:"Strong first impression.",caution:"Don't decide too fast."},
      {conclusion:"Yes — the one who speaks first is your match. Don't just wait.",headline:"Love finds you easily",good:"Warm and attractive.",caution:"Don't hide your feelings."},
      {conclusion:"Yes, slowly. It's someone you'll meet a few times.",headline:"Better the more they know you",good:"Charm grows over time.",caution:"Don't give up after one meeting."},
      {conclusion:"Not yet. Look again at someone who was a friend.",headline:"Comfort draws people in",good:"Easy to be around.",caution:"Don't be only a friend."},
      {conclusion:"Not yet. You need time for yourself first.",headline:"Slow, deep love suits you",good:"Long-known people fit best.",caution:"Don't settle from loneliness."},
    ],
    achieve: [
      {conclusion:"You'll pass / it will work. Your effort shows in results.",headline:"A face that gets results",good:"Focus and persistence are strong.",caution:"Don't get overconfident at the end."},
      {conclusion:"Good chance to pass and grow the business. Keep your pace.",headline:"Effort turns into results",good:"Steady work is recognized.",caution:"Avoid rushing big decisions."},
      {conclusion:"Possible, if you prepare steadily. Basics decide it.",headline:"Steady preparation wins",good:"Consistency is your weapon.",caution:"Don't keep changing direction."},
      {conclusion:"Not yet — it's preparation time. Fill the gaps first.",headline:"Prepare now, shine later",good:"Potential is there.",caution:"Avoid comparing yourself to others."},
      {conclusion:"Not yet. Build the foundation before the challenge.",headline:"Foundation first",good:"Small wins build confidence.",caution:"Don't take on too much at once."},
    ],
    lotto: [
      {conclusion:"Lucky flow is strong — worth one fun ticket. No guarantees, just for fun.",headline:"A face with lucky timing",good:"Small windfalls find you easily.",caution:"Keep it to a fun amount only."},
      {conclusion:"Luck is decent. One ticket for fun could surprise you.",headline:"Luck visits sometimes",good:"Good timing sense.",caution:"Don't chase losses."},
      {conclusion:"Average luck. Enjoy it lightly, don't expect big.",headline:"Luck comes and goes",good:"Occasional small wins.",caution:"Set a small budget."},
      {conclusion:"Not your lucky stretch. Save the ticket money instead.",headline:"Luck is resting now",good:"Steady saving beats luck.",caution:"Avoid betting big."},
      {conclusion:"Luck is quiet now. Skip it and keep your money.",headline:"Keep your wallet closed",good:"Your real luck is in steady work.",caution:"Never borrow to bet."},
    ],
  },
  ja: {
    money: [
      {conclusion:"お金が入ってきます。大きな出費を避ければ残ります。",headline:"お金が集まる顔",good:"貯める力が強いです。",caution:"衝動買いを避けて。"},
      {conclusion:"お金が入ってきます。入ったお金をまず守って。",headline:"お金が入りやすい顔",good:"仕事が収入につながります。",caution:"お金の貸し借りは避けて。"},
      {conclusion:"少しずつ入ります。毎月貯めるのが答えです。",headline:"少しずつ積もれば大きく",good:"継続が合っています。",caution:"衝動買いを減らして。"},
      {conclusion:"まだ貯める時期です。漏れを止めれば貯まります。",headline:"漏れを止めれば貯まる",good:"稼ぐ力はあります。",caution:"小さな固定費に注意。"},
      {conclusion:"まだです。今は守ることが先です。",headline:"貯める練習が必要",good:"小さな習慣が大きなお金に。",caution:"無理な投資や借金は避けて。"},
    ],
    love: [
      {conclusion:"できます。近づいてくる人がいます。選んで会って。",headline:"相手から近づく顔",good:"第一印象が強いです。",caution:"早く決めすぎないで。"},
      {conclusion:"できます。先に声をかける人が運命です。待たないで。",headline:"良い縁が届きやすい顔",good:"安心感と魅力があります。",caution:"気持ちを隠さないで。"},
      {conclusion:"できます、ゆっくりと。何度か会う人の中にいます。",headline:"知るほど良くなる顔",good:"魅力が時間とともに増えます。",caution:"一度で諦めないで。"},
      {conclusion:"まだです。友達だった人をもう一度見て。",headline:"安心感で人を惹く顔",good:"一緒にいて楽です。",caution:"友達止まりに注意。"},
      {conclusion:"まだです。今は自分の時間が必要です。",headline:"ゆっくり深まる縁が合う",good:"長く知る人が合います。",caution:"寂しさで妥協しないで。"},
    ],
    achieve: [
      {conclusion:"合格します／うまくいきます。努力が結果に出ます。",headline:"結果を出す顔",good:"集中力と粘り強さが強いです。",caution:"最後に油断しないで。"},
      {conclusion:"合格・事業の見込みは良いです。ペースを保って。",headline:"努力が結果になる",good:"地道な仕事が認められます。",caution:"大きな決断を急がないで。"},
      {conclusion:"可能です。地道な準備が決め手です。",headline:"地道な準備が勝つ",good:"継続が武器です。",caution:"方向を変えすぎないで。"},
      {conclusion:"まだ準備の時期です。弱点を埋めて。",headline:"今準備すれば後で光る",good:"可能性はあります。",caution:"人と比べすぎないで。"},
      {conclusion:"まだです。挑戦の前に土台を作って。",headline:"まず土台作り",good:"小さな成功が自信に。",caution:"一度に抱えすぎないで。"},
    ],
    lotto: [
      {conclusion:"運の流れが強いです。楽しみで1枚買う価値あり。当選保証なし、楽しみとして。",headline:"運のタイミングが良い顔",good:"小さな臨時収入が入りやすいです。",caution:"楽しめる金額だけに。"},
      {conclusion:"運はまずまず。楽しみで1枚なら驚きがあるかも。",headline:"運が時々訪れる",good:"タイミング感覚が良いです。",caution:"負けを取り返そうとしないで。"},
      {conclusion:"運は普通。軽く楽しんで、大きく期待しないで。",headline:"運は行ったり来たり",good:"たまに小さな当たり。",caution:"小さな予算を決めて。"},
      {conclusion:"運の時期ではありません。買うお金を貯めて。",headline:"運は今休んでいます",good:"地道な貯金が運に勝ります。",caution:"大きく賭けないで。"},
      {conclusion:"運は静かです。買わずにお金を守って。",headline:"財布を閉じておいて",good:"本当の運は地道な仕事に。",caution:"借りてまで賭けないで。"},
    ],
  },
  zh: {
    money: [
      {conclusion:"钱会进来。避开大额支出就能留住。",headline:"容易聚财的脸",good:"存钱能力强。",caution:"避免冲动消费。"},
      {conclusion:"钱会进来。先守住到手的钱。",headline:"容易进财的脸",good:"努力能换来收入。",caution:"避免借钱给别人。"},
      {conclusion:"会一点点进来。每月坚持存是答案。",headline:"积少成多",good:"坚持最适合你。",caution:"减少冲动购物。"},
      {conclusion:"还不是时候，先存钱。堵住漏洞就会积累。",headline:"堵住漏洞就能存下",good:"赚钱能力是有的。",caution:"注意小额固定支出。"},
      {conclusion:"还不是时候。现在守护比花钱重要。",headline:"需要练习存钱",good:"小习惯会变成大钱。",caution:"避免冒险投资和借债。"},
    ],
    love: [
      {conclusion:"会有。有人会主动靠近你，好好选择。",headline:"对方先靠近的脸",good:"第一印象很强。",caution:"不要太快做决定。"},
      {conclusion:"会有。先开口的人就是缘分，不要只等待。",headline:"容易遇到好缘分的脸",good:"温暖又有魅力。",caution:"不要隐藏感情。"},
      {conclusion:"会有，但慢慢来。就在见过几次的人中。",headline:"越了解越喜欢的脸",good:"魅力随时间增长。",caution:"不要见一次就放弃。"},
      {conclusion:"还不是时候。重新看看曾经的朋友。",headline:"以舒适感吸引人的脸",good:"相处很轻松。",caution:"小心只做朋友。"},
      {conclusion:"还不是时候。现在需要自己的时间。",headline:"适合慢慢加深的缘分",good:"认识久的人更合适。",caution:"不要因孤单而将就。"},
    ],
    achieve: [
      {conclusion:"会合格／会顺利。努力会体现在结果上。",headline:"能出成绩的脸",good:"专注和坚持很强。",caution:"最后不要大意。"},
      {conclusion:"合格和事业前景不错。保持节奏。",headline:"努力会变成结果",good:"踏实工作会被认可。",caution:"大决定不要着急。"},
      {conclusion:"有可能。踏实准备是关键。",headline:"踏实准备者胜",good:"坚持是你的武器。",caution:"不要频繁换方向。"},
      {conclusion:"还不是时候，先准备。先补齐短板。",headline:"现在准备，以后发光",good:"潜力是有的。",caution:"不要总和别人比较。"},
      {conclusion:"还不是时候。挑战前先打基础。",headline:"先打基础",good:"小胜利积累信心。",caution:"不要一次承担太多。"},
    ],
    lotto: [
      {conclusion:"运气流很强，值得买一张玩玩。不保证中奖，仅供娱乐。",headline:"运气时机好的脸",good:"容易有小额意外之财。",caution:"只花娱乐金额。"},
      {conclusion:"运气还不错。买一张玩玩可能有惊喜。",headline:"运气偶尔光顾",good:"时机感不错。",caution:"不要追输。"},
      {conclusion:"运气一般。轻松玩玩，不要期待太高。",headline:"运气来来去去",good:"偶尔小奖。",caution:"设定小预算。"},
      {conclusion:"不是运气好的时期。把买彩票的钱存起来吧。",headline:"运气正在休息",good:"踏实存钱胜过运气。",caution:"不要大额下注。"},
      {conclusion:"运气很安静。跳过它，守住你的钱。",headline:"关好钱包",good:"真正的运气在踏实工作。",caution:"绝不要借钱下注。"},
    ],
  },
};
function band(score:number){return score>=88?0:score>=80?1:score>=72?2:score>=64?3:4;}
function achieveCopy(score:number):CardCopy{
  if(score>=88)return{conclusion:"합격해요, 사업도 잘돼요. 준비한 만큼 결과가 바로 나와요.",headline:"결과로 보여주는 얼굴이에요",good:"집중력과 끈기가 강해요. 시험·사업 모두 끝까지 밀어붙이는 힘이 있어요.",caution:"마지막에 방심만 하지 마세요."};
  if(score>=80)return{conclusion:"합격 가능성 높아요, 사업도 커져요. 지금 페이스만 유지하세요.",headline:"노력이 결과로 이어지는 얼굴이에요",good:"꾸준히 한 일이 인정받아요. 합격·매출 모두 오르는 흐름이에요.",caution:"큰 결정을 급하게 하지 마세요."};
  if(score>=72)return{conclusion:"가능해요. 다만 요령보다 기본기를 채우는 쪽이 합격·성공에 가까워요.",headline:"꾸준히 준비하면 되는 얼굴이에요",good:"반복과 꾸준함이 무기예요. 방향만 고정하면 결과가 따라와요.",caution:"자꾸 방향을 바꾸면 시간이 새요."};
  if(score>=64)return{conclusion:"아직은 준비할 때예요. 약한 부분부터 채우면 합격·사업 모두 열려요.",headline:"준비하면 빛나는 얼굴이에요",good:"가능성은 충분해요. 부족한 한 가지만 정해서 채우세요.",caution:"남과 비교하며 조급해하지 마세요."};
  return{conclusion:"아직 아니에요. 지금은 도전보다 기초를 다지는 게 먼저예요.",headline:"기초부터 다지면 되는 얼굴이에요",good:"작은 성공을 쌓으면 자신감이 붙어요.",caution:"한 번에 너무 많이 벌이지 마세요."};
}
function lottoCopy(score:number):CardCopy{
  if(score>=88)return{conclusion:"행운 흐름이 강해요. 재미로 한 장 사볼 만해요. 당첨 보장은 아니고 재미로만요.",headline:"행운 타이밍이 좋은 얼굴이에요",good:"작은 횡재가 붙기 쉬운 흐름이에요. 기분 좋은 날 골라보세요.",caution:"재미로 살 금액만 정해두세요."};
  if(score>=80)return{conclusion:"운이 괜찮아요. 재미로 한 장이면 의외의 기쁨이 있을 수 있어요.",headline:"행운이 가끔 찾아오는 얼굴이에요",good:"타이밍 감각이 좋아요. 끌리는 날이 좋은 날이에요.",caution:"잃은 돈 만회하려고 더 사지 마세요."};
  if(score>=72)return{conclusion:"운은 보통이에요. 가볍게 즐기고 큰 기대는 하지 마세요.",headline:"행운이 오락가락하는 얼굴이에요",good:"가끔 작은 당첨 기운이 보여요.",caution:"한 달 예산을 작게 정해두세요."};
  if(score>=64)return{conclusion:"지금은 행운 구간이 아니에요. 살 돈을 모으는 쪽이 나아요.",headline:"행운이 쉬어가는 시기예요",good:"꾸준히 모으는 돈이 로또보다 확실해요.",caution:"크게 거는 건 피하세요."};
  return{conclusion:"행운이 조용해요. 이번엔 건너뛰고 돈을 지키세요.",headline:"지갑을 닫아둘 시기예요",good:"진짜 행운은 일해서 버는 돈에 있어요.",caution:"빌려서 사는 건 절대 금지예요."};
}
function localizedCopy(kind:"money"|"love"|"achieve"|"lotto",score:number,locale:Locale,animalName?:string):CardCopy{
  if(locale==="ko")return kind==="money"?moneyCopy(score):kind==="love"?loveCopy(score,animalName):kind==="lotto"?lottoCopy(score):achieveCopy(score);
  return L10N[locale][kind][band(score)];
}
function localizedTiming(kind:"money"|"love"|"achieve"|"lotto",locale:Locale,timeline:TimelineItem[]|undefined):string{
  if(locale==="ko")return kind==="achieve"?"급하게 결과를 재촉하지 마세요. 매일 조금씩이 가장 빨라요.":kind==="lotto"?"재미로만 즐기세요. 당첨은 보장할 수 없어요.":timingHint(timeline,kind);
  const m={en:{money:"Don't rush. Saving calmly attracts money.",love:"Smile and speak first — it works better than waiting.",achieve:"Don't rush results. A little every day is fastest.",lotto:"Just for fun — winning is never guaranteed."},ja:{money:"急がないで。落ち着いて貯めればお金が付きます。",love:"待つより先に笑って声をかけて。",achieve:"結果を急がないで。毎日少しずつが最速です。",lotto:"楽しみとして。当選は保証できません。"},zh:{money:"不要着急。 calmly存钱，钱会靠近。".replace(" calmly","冷静"),love:"比起等待，先微笑开口更顺利。",achieve:"不要催结果。每天一点最快。",lotto:"仅供娱乐，中奖无法保证。"}} as const;
  return m[locale][kind];
}

interface PartnerProfile {
  animal: string;
  traitsKo: string;
  traitsEn: string;
  reason: string;
}

/** 내 동물상과 보완 관계인 상대 동물상·인상을 정한다 (그냥 예쁜 얼굴이 아니라 궁합 얼굴). */
function partnerProfile(myAnimal?: string): PartnerProfile {
  const mine = findAnimal(myAnimal);
  if (mine) {
    return {
      animal: `${mine.partner}상`,
      traitsKo: mine.partnerTraitsKo,
      traitsEn: mine.partnerTraitsEn,
      reason: mine.partnerReason,
    };
  }
  return {
    animal: "강아지상",
    traitsKo: "다정한 눈, 잘 웃는 입매, 편안한 인상",
    traitsEn: "kind eyes, warm smiling mouth, comfortable friendly charm",
    reason: "당신 얼굴 분위기에는 다정하게 다가오는 강아지상이 궁합이 좋아요.",
  };
}

/**
 * 유료 이미지 보관용 축소본 — 원본 data URL(수백 KB)을 그대로 넣으면
 * 결과·사진과 합쳐 localStorage 용량을 넘길 수 있어 최대 변 900px JPEG로 줄여 저장한다.
 * 화면에는 방금 그린 원본을 그대로 보여주고, 재접속 시에는 이 보관본을 보여준다.
 */
/**
 * 거의 균일한 빈 화면(검은색·하얀색 모두)인지 — 손상된 저장본 판정용.
 * 저장 축소본은 흰 배경 위에 그리는데 iOS에서 drawImage가 조용히 실패하면
 * 하얀 화면이 그대로 저장된다. 예전 검사는 검은색만 봐서 하얀 저장본이
 * "저장됨"으로 남아 랜덤하게 하얀 화면이 떴다. 판정 불가면 false(정상 취급).
 */
async function isBlankImage(dataUrl: string): Promise<boolean> {
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("image load failed"));
      img.src = dataUrl;
    });
    await img.decode().catch(() => {});
    if (!img.naturalWidth || !img.naturalHeight) return true;
    const canvas = document.createElement("canvas");
    canvas.width = 48;
    canvas.height = 48;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 48, 48);
    const px = ctx.getImageData(0, 0, 48, 48).data;
    let sum = 0;
    let sumSq = 0;
    const n = px.length / 4;
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      sum += lum;
      sumSq += lum * lum;
    }
    const mean = sum / n;
    const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
    // 검은 빈 화면, 하얀 빈 화면, 그 외 사실상 단색인 화면 모두 손상으로 본다.
    // 실제 인물 사진은 배경이 밝아도 머리카락·얼굴 때문에 std가 이보다 훨씬 크다.
    return std < 3 || (mean < 12 && std < 10) || (mean > 243 && std < 10);
  } catch {
    return false;
  }
}

async function shrinkForStorage(dataUrl: string): Promise<string> {
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("image load failed"));
      img.src = dataUrl;
    });
    // iOS Safari는 onload 직후 디코딩이 끝나지 않아 캔버스에 검게 그려질 수 있다.
    await img.decode().catch(() => {});
    if (!img.naturalWidth || !img.naturalHeight) return dataUrl;
    const scale = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale >= 1 && dataUrl.length < 500_000) return dataUrl;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL("image/jpeg", 0.85);
    // 축소본이 빈 화면(검은색·하얀색)이면 저장하지 말고 원본을 쓴다 (빈 저장본 재발 방지).
    if (await isBlankImage(out)) return dataUrl;
    return out;
  } catch {
    return dataUrl;
  }
}

/**
 * 나이 변환 API로 보낼 본인 사진 — 얼굴 중심 정사각 크롭 + 최대 1024px 고품질.
 * 전용 보관본(촬영 원본에서 만든 1024px 정사각)이 있으면 그걸 쓰고,
 * 없으면(예전 결과) 압축본이라도 같은 정사각 크롭 조건으로 맞춘다.
 */
async function preparePhotoForAgeTransform(dataUrl: string): Promise<string> {
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("image load failed"));
      img.src = dataUrl;
    });
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return dataUrl;
    const side = Math.min(w, h);
    const sx = Math.max(0, Math.min(w - side, Math.round(w / 2 - side / 2)));
    const sy = Math.max(0, Math.min(h - side, Math.round(h * 0.42 - side / 2)));
    const outSide = Math.min(1024, side);
    const canvas = document.createElement("canvas");
    canvas.width = outSide;
    canvas.height = outSide;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, outSide, outSide);
    return canvas.toDataURL("image/jpeg", 0.9);
  } catch {
    return dataUrl;
  }
}

/**
 * 인연 얼굴 — 무료는 동물상 매칭 샘플 이미지(생성 API 호출 없음),
 * 유료는 관상 정밀분석으로 새로 그리는 나만의 인연 얼굴.
 * 유료 이미지는 결과와 함께 저장해 재접속해도 유지된다.
 */
function SoulmateFace({ result, loveScore, photo, beautyMode }: { result: AnalysisResult; loveScore: number; photo: string | null; beautyMode: BeautyMode }) {
  const { t, locale } = useLocale();
  const myGender: Gender =
    result.profile?.gender && result.profile.gender !== "unspecified"
      ? result.profile.gender
      : (result.profile?.detectedGender ?? "unspecified");
  const [partner, setPartner] = useState<"female" | "male">(
    myGender === "female" ? "male" : "female",
  );
  const [state, setState] = useState<"sample" | "loading" | "done" | "fallback">("sample");
  const [zoom, setZoom] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [credits, setCredits] = useState(0);
  const [payOpen, setPayOpen] = useState(false);
  // 결제 모달 기본 선택 — 재생성·이미지 그리기는 2,900원(single), 묶음 버튼을 눌렀을 때만 7,900원(bundle)
  const [payDefaultPack, setPayDefaultPack] = useState<SoulmatePackId>("single");
  const openPay = (pack: SoulmatePackId) => { setPayDefaultPack(pack); setPayOpen(true); };
  const [freeRegenUsed, setFreeRegenUsed] = useState(false);
  // 인연 나이대 선택 — 기본값은 본인 추정 나이대(사주 만 나이 우선, 없으면 셀카 추정)
  const myAge = result.saju?.age ?? result.profile?.estimatedAge ?? null;
  const [ageDecade, setAgeDecade] = useState<AgeDecade>(() => decadeForAge(myAge));
  const [regenFailed, setRegenFailed] = useState(false);
  // 내 미래 모습 보기 — 과거 나이대는 제거, 현재 인식 나이대부터 70대까지만 노출
  const recognizedDecade = selfDecadeForAge(myAge);
  const availableSelfDecades = selfAgeDecadesFromAge(myAge);
  const [ageExpanded, setAgeExpanded] = useState(false);
  const [selfDecade, setSelfDecade] = useState<SelfAgeDecade>(recognizedDecade);
  const [selfImage, setSelfImage] = useState<string | null>(null);
  const [selfImageDecade, setSelfImageDecade] = useState<SelfAgeDecade | null>(null);
  // 미래모습 최종 표시본 — 저장/생성 원본(selfImage)은 그대로 두고,
  // 결과창 맨 위에서 고른 필터를 표시 단계에서 똑같이 적용한다.
  // 필터를 바꾸면 재결제·재생성 없이 즉시 다시 적용된다.
  const [filteredSelf, setFilteredSelf] = useState<{ key: string; src: string } | null>(null);
  const [selfFilterBusy, setSelfFilterBusy] = useState(false);
  const selfFilterCacheRef = useRef<Map<string, string>>(new Map());
  const [ageZoom, setAgeZoom] = useState(false);
  const [ageBusy, setAgeBusy] = useState(false);
  const [ageFailed, setAgeFailed] = useState(false);
  const [ageCredits, setAgeCredits] = useState(0);
  const [agePayOpen, setAgePayOpen] = useState(false);
  const [ageConfirm, setAgeConfirm] = useState<"free" | "paid" | null>(null);
  // 내 모습은 그렸지만 인연 재생성이 실패해 이어서 그려야 하는 상태 (권리 미차감)
  const [pendingPartner, setPendingPartner] = useState<{
    decade: AgeDecade;
    entitlement: "paid" | "free";
  } | null>(null);
  // 이미 그려 저장된 나이대 — 다시 결제/차감하지 않고 저장 이미지를 그대로 본다.
  const [savedSelfDecades, setSavedSelfDecades] = useState<number[]>([]);
  const [savedPartnerDecades, setSavedPartnerDecades] = useState<number[]>([]);
  // 빈 화면(검은색·하얀색)으로 손상된 저장본을 지우고 무료로 다시 그릴 권리를 복구했는지
  const [corruptRecovered, setCorruptRecovered] = useState(false);
  // 여러 번 눌러도 생성은 한 번만 — state(ageBusy)는 리렌더 전 더블탭을 못 막아
  // 동기 ref로 잠근다. 중복 생성은 크레딧 이중 차감·저장본 경합의 원인이 된다.
  const soulmateGenRef = useRef(false);
  const ageGenRef = useRef(false);
  // 나이대를 빠르게 여러 번 눌렀을 때 늦게 끝난 이전 선택의 비동기
  // 빈화면 검사가 최신 선택을 덮지 않게 하는 순번.
  const decadeSelectSeqRef = useRef(0);
  const profile = partnerProfile(result.animal?.name);
  const partnerBase = profile.animal.replace(/상$/, "");
  const sampleSrc = soulmateSampleSrc(partnerBase, partner);

  const resultKey = resultIdentity(result);

  useEffect(() => {
    if (!selfImage) {
      setFilteredSelf(null);
      setSelfFilterBusy(false);
      return;
    }
    if (beautyMode === "original") {
      setFilteredSelf({ key: `original:${selfImage.length}:${selfImage.slice(0, 64)}:${selfImage.slice(-64)}`, src: selfImage });
      setSelfFilterBusy(false);
      return;
    }
    const key = `${beautyMode}:${selfImage.length}:${selfImage.slice(0, 64)}:${selfImage.slice(-64)}`;
    const cached = selfFilterCacheRef.current.get(key);
    if (cached) {
      setFilteredSelf({ key, src: cached });
      setSelfFilterBusy(false);
      return;
    }
    let cancelled = false;
    setSelfFilterBusy(true);
    void renderBeautifiedPreview(selfImage, beautyMode, { maxSide: 1200, quality: 0.92, delayMs: 0 })
      .then((out) => {
        selfFilterCacheRef.current.set(key, out);
        if (!cancelled) setFilteredSelf({ key, src: out });
      })
      .catch(() => {
        if (!cancelled) setFilteredSelf({ key, src: selfImage });
      })
      .finally(() => {
        if (!cancelled) setSelfFilterBusy(false);
      });
    return () => { cancelled = true; };
  }, [selfImage, beautyMode]);

  const filteredSelfImage =
    selfImage && filteredSelf &&
    filteredSelf.key === `${beautyMode}:${selfImage.length}:${selfImage.slice(0, 64)}:${selfImage.slice(-64)}`
      ? filteredSelf.src
      : beautyMode === "original"
        ? selfImage
        : null;

  // 재접속 복원 — 이 결과로 이미 그린 유료 이미지가 있으면 샘플 대신 그걸 보여준다.
  // 빈 화면(검은색·하얀색)으로 손상된 저장본은 보여주지 않고 지운 뒤, 무료로 다시 그릴
  // 권리를 복구한다 (결제한 이미지를 빈 화면으로 보여주고 재결제시키는 일 방지).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // 저장된 모든 나이대를 검사해 빈 화면 저장본을 먼저 정리한다.
      for (const d of savedSoulmateDecades(resultKey)) {
        const entry = loadPaidSoulmateImage(resultKey, d);
        if (entry && (await isBlankImage(entry.image))) {
          if (removePaidSoulmateImageDecade(resultKey, d)) {
            grantSoulmateCredit(`blank-recovery-${resultKey}-${d}-${entry.savedAt}`);
            if (!cancelled) setCorruptRecovered(true);
          }
        }
      }
      for (const d of savedAgeTransformDecades(resultKey)) {
        const entry = loadAgeTransformImage(resultKey, d);
        if (entry && (await isBlankImage(entry.image))) {
          if (removeAgeTransformImageDecade(resultKey, d)) {
            grantAgeTransformCredit(`blank-recovery-${resultKey}-${d}-${entry.savedAt}`);
            if (!cancelled) setCorruptRecovered(true);
          }
        }
      }
      if (cancelled) return;
      setSavedSelfDecades(savedAgeTransformDecades(resultKey));
      setSavedPartnerDecades(savedSoulmateDecades(resultKey));
      setCredits(soulmateCreditsLeft());
      setAgeCredits(ageTransformCreditsLeft());
      const saved = loadPaidSoulmateImage(resultKey);
      if (saved) {
        setPartner(saved.partner);
        setImage(saved.image);
        setFreeRegenUsed(saved.freeRegenUsed ?? false);
        const savedDecade = sanitizeAgeDecade(saved.ageDecade);
        if (savedDecade) setAgeDecade(savedDecade);
        setState("done");
      }
      const savedAge = loadAgeTransformImage(resultKey);
      if (savedAge) {
        const decade = sanitizeSelfAgeDecade(savedAge.decade);
        // 과거 나이대로 그린 옛 이미지는 더 이상 보여주지 않는다
        if (decade && decade >= recognizedDecade) {
          setSelfImage(savedAge.image);
          setSelfImageDecade(decade);
          setSelfDecade(decade);
          setAgeExpanded(true);
          const pendingDecade = sanitizeAgeDecade(savedAge.pendingPartner?.decade);
          if (savedAge.pendingPartner && pendingDecade) {
            setPendingPartner({
              decade: pendingDecade,
              entitlement: savedAge.pendingPartner.entitlement,
            });
          }
          // 복원된 내 모습 나이대와 인연 나이대를 맞춘다. 최신 인연
          // 이미지가 다른 나이대면 그대로 두지 않는다 — 같은 나이대
          // 저장본이 없으면 샘플+미생성 안내로 바꿔 어긋남을 숨기지 않는다.
          const partnerDecade = partnerDecadeForSelfDecade(decade);
          setAgeDecade(partnerDecade);
          const savedPartner = loadPaidSoulmateImage(resultKey, partnerDecade);
          if (savedPartner) {
            setPartner(savedPartner.partner);
            setImage(savedPartner.image);
            setState("done");
          } else {
            setImage(null);
            setState("sample");
          }
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultKey]);

  useEffect(() => {
    const sync = () => {
      setCredits(soulmateCreditsLeft());
      setAgeCredits(ageTransformCreditsLeft());
    };
    sync();
    window.addEventListener(SOULMATE_EVENT, sync);
    window.addEventListener(AGE_TRANSFORM_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SOULMATE_EVENT, sync);
      window.removeEventListener(AGE_TRANSFORM_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // 재생성 후 화면이 맨 위로 튀면 모습보기 위치(스크롤)로 복원한다.
  const restoreScrollIfJumpedToTop = useCallback((savedY: number) => {
    const restore = () => {
      if (savedY > 300 && window.scrollY < savedY - 200) {
        window.scrollTo(0, savedY);
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(restore));
    window.setTimeout(restore, 80);
    window.setTimeout(restore, 350);
  }, []);

  // 결제 리다이렉트 복귀 시 맨 위가 아니라 결제 전 보던 섹션 위치로 되돌린다.
  // 저장된 스크롤이 없으면(예전 결제 기록) 섹션 자체 위치로 이동한다.
  // 페이지 높이가 이미지 로딩으로 늦게 잡힐 수 있어 몇 차례 나눠 시도하되,
  // 사용자가 이미 그 아래로 스크롤한 경우엔 건드리지 않는다.
  const restoreScrollAfterPayment = useCallback((savedY: number | undefined, sectionId: string) => {
    const restore = () => {
      const el = document.getElementById(sectionId);
      const sectionY = el ? el.getBoundingClientRect().top + window.scrollY - 72 : 0;
      const target = typeof savedY === "number" && savedY > 300 ? savedY : sectionY;
      if (target > 300 && window.scrollY < target - 200) {
        window.scrollTo(0, target);
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(restore));
    window.setTimeout(restore, 80);
    window.setTimeout(restore, 350);
    window.setTimeout(restore, 900);
    window.setTimeout(restore, 1800);
    // 생성 완료 후에도 같은 위치를 유지하도록 목표 위치를 돌려준다.
    const el = document.getElementById(sectionId);
    const sectionY = el ? el.getBoundingClientRect().top + window.scrollY - 72 : 0;
    return typeof savedY === "number" && savedY > 300 ? savedY : sectionY > 300 ? sectionY : undefined;
  }, []);

  const generate = useCallback(
    async (
      partnerGender: "female" | "male",
      opts?: { freeRegen?: boolean; ageDecade?: AgeDecade; consumeSoulmateCredit?: boolean; scrollY?: number },
    ): Promise<boolean> => {
      if (soulmateGenRef.current) return false;
      soulmateGenRef.current = true;
      try {
      const freeRegen = opts?.freeRegen ?? false;
      // 재생성 실패 시 기존 유료 이미지를 그대로 다시 보여주기 위해 보관한다.
      const savedScrollY = opts?.scrollY ?? (typeof window !== "undefined" ? window.scrollY : 0);
      const targetDecade = opts?.ageDecade ?? decadeForAge(result.saju?.age ?? result.profile?.estimatedAge ?? null);
      const previous = loadPaidSoulmateImage(resultKey, targetDecade);
      const previousImage = previous?.image ?? null;
      setRegenFailed(false);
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
            // 나이 매칭: 사주 생년월일이 있으면 정확한 만 나이 우선,
            // 없으면 셀카 추정 나이. 서버가 ±5세 안에서 살짝 젊게 잡는다.
            myAge: result.saju?.age ?? result.profile?.estimatedAge ?? null,
            // 사용자가 고른 나이대 — 서버가 그 나이대에 맞게 그린다
            ageDecade: opts?.ageDecade ?? null,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          image?: string | null;
        };
        // 유료 생성은 서버의 fal.ai 유료 모델로만 그린다. 무료 모델 폴백 없음.
        // 실패하면 상담권을 차감하지 않고 다시 시도할 수 있게 한다.
        // 생성 결과가 빈 화면(하얀색·검은색)이면 실패로 취급 — 차감·저장하지 않는다.
        if (data.image && !(await isBlankImage(data.image))) {
          setAgeDecade(targetDecade);
          setImage(data.image);
          setState("done");
          // 1회 무료 재생성은 권리를 차감하지 않는다. 그 외 생성은 결제 권리 1개를 쓴다.
          // 유료로 그릴 때마다 무료 재생성 1회가 새로 지급된다
          // (결제 1회 = 그리기 1회 + 무료 재생성 1회, 반복).
          // 내모습보기(3,900원)에 포함된 인연 재생성은 인연 크레딧을 따로 쓰지 않는다.
          if (opts?.consumeSoulmateCredit ?? !freeRegen) {
            setCredits(consumeSoulmateCredit());
          }
          const regenUsed = freeRegen;
          setFreeRegenUsed(regenUsed);
          // 나갔다 재접속해도 유지되도록 결과에 묶어 저장한다.
          const stored = await shrinkForStorage(data.image);
          const usedDecade = targetDecade;
          if (!savePaidSoulmateImage(resultKey, partnerGender, stored, regenUsed, usedDecade)) {
            // 용량 초과 등으로 축소본도 못 넣으면 원본으로 한 번 더 시도한다.
            savePaidSoulmateImage(resultKey, partnerGender, data.image, regenUsed, usedDecade);
          }
          setSavedPartnerDecades(savedSoulmateDecades(resultKey));
          restoreScrollIfJumpedToTop(savedScrollY);
          return true;
        }
        // 재생성 실패: 무료 재생성 기회를 소모하지 않고 기존 이미지를 유지한다.
        if (previousImage) {
          setImage(previousImage);
          setState("done");
          setRegenFailed(true);
        } else {
          setState("fallback");
        }
        restoreScrollIfJumpedToTop(savedScrollY);
        return false;
      } catch {
        if (previousImage) {
          setImage(previousImage);
          setState("done");
          setRegenFailed(true);
        } else {
          setState("fallback");
        }
        restoreScrollIfJumpedToTop(savedScrollY);
        return false;
      }
      } finally {
        soulmateGenRef.current = false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result, loveScore],
  );

  // 결제 리다이렉트 복귀(?autoSoulmate=1) 시 버튼 다시 누르지 않고 바로 자동 생성
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("autoSoulmate") !== "1") return;
      url.searchParams.delete("autoSoulmate");
      window.history.replaceState(null, "", url.toString());
      if (soulmateCreditsLeft() <= 0) return;
      // 결제 전에 고른 나이대·성별이 저장돼 있으면 그 선택 그대로 다시 그린다.
      // 재생성 결제의 경우 기존 유료 이미지가 이미 있어도 건너뛰면 안 된다
      // (건너뛰면 이전 나이대 이미지가 그대로 보여 결제한 의미가 없어진다).
      const pending = loadPendingSoulmateDraw(resultKey);
      if (pending) {
        clearPendingSoulmateDraw();
        autoStarted.current = true;
        const decade = sanitizeAgeDecade(pending.ageDecade);
        if (decade) setAgeDecade(decade);
        setPartner(pending.partner);
        const scrollY = restoreScrollAfterPayment(pending.scrollY, "soulmate-section");
        void generate(pending.partner, { ...(decade ? { ageDecade: decade } : {}), scrollY });
        return;
      }
      // 대기 의도가 없는 복귀(예전 결제 등): 이미 그린 이미지가 있으면
      // 다시 그려 권리를 또 쓰지 않는다.
      if (!loadPaidSoulmateImage(resultKey)) {
        autoStarted.current = true;
        restoreScrollAfterPayment(undefined, "soulmate-section");
        void generate(partner);
      }
    } catch { /* noop */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 1회 무료 재생성권 보유 여부 — 유료 인연 이미지가 있고 아직 안 썼을 때만
  const freeRegenAvailable = !freeRegenUsed && !pendingPartner
    && (state === "done" || savedPartnerDecades.length > 0);

  /**
   * 내 미래 모습 생성 — 본인 이미지를 먼저 그리고, 성공하면 같은 나이대
   * 인연 얼굴(60대까지)도 함께 재생성한다. 둘 다 성공해야 권리를 차감한다.
   * entitlement "paid": 성공 시 내모습보기 크레딧 차감 + 무료 재생성 1회 새로 지급.
   * entitlement "free": 성공 시 무료 재생성 1회 차감으로 표시.
   */
  const generateAge = useCallback(
    async (
      decade: SelfAgeDecade,
      entitlement: "paid" | "free",
      partnerGender: "female" | "male",
      opts?: { scrollY?: number },
    ): Promise<boolean> => {
      if (!photo || ageBusy || ageGenRef.current || soulmateGenRef.current) return false;
      if (decade < recognizedDecade) return false; // 과거 나이대 제거
      ageGenRef.current = true;
      const savedScrollY = opts?.scrollY ?? (typeof window !== "undefined" ? window.scrollY : 0);
      const partnerDecade = partnerDecadeForSelfDecade(decade);
      setAgeBusy(true);
      setAgeFailed(false);
      setAgeExpanded(true);
      try {
        const prepared = await preparePhotoForAgeTransform(loadAgePhoto() ?? photo);
        const res = await fetch("/api/age-transform-face", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ photoDataUrl: prepared, decade, gender: myGender, resultKey, currentAge: myAge }),
        });
        const data = (await res.json().catch(() => ({}))) as { image?: string | null };
        if (!data.image || (await isBlankImage(data.image))) {
          // 실패: 유료 크레딧·무료 재생성 모두 차감하지 않는다.
          setAgeFailed(true);
          return false;
        }
        setSelfImage(data.image);
        setSelfImageDecade(decade);
        setSelfDecade(decade);
        setAgeDecade(partnerDecade);
        // 인연 재생성까지 끝나기 전에는 pendingPartner 를 남겨 둔다.
        // 중간에 나가도 추가 결제 없이 인연 얼굴만 이어서 그릴 수 있다.
        const stored = await shrinkForStorage(data.image);
        saveAgeTransformImage({
          resultKey,
          image: stored,
          decade,
          pendingPartner: { decade: partnerDecade, entitlement },
        });
        setPendingPartner({ decade: partnerDecade, entitlement });
        setSavedSelfDecades(savedAgeTransformDecades(resultKey));
        const partnerOk = await generate(partnerGender, {
          freeRegen: entitlement === "free",
          ageDecade: partnerDecade,
          consumeSoulmateCredit: false,
          scrollY: savedScrollY,
        });
        if (!partnerOk) return false;
        if (entitlement === "paid") setAgeCredits(consumeAgeTransformCredit());
        setPendingPartner(null);
        saveAgeTransformImage({ resultKey, image: stored, decade, pendingPartner: null });
        setSavedSelfDecades(savedAgeTransformDecades(resultKey));
        return true;
      } catch {
        setAgeFailed(true);
        return false;
      } finally {
        ageGenRef.current = false;
        setAgeBusy(false);
        restoreScrollIfJumpedToTop(savedScrollY);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [photo, ageBusy, generate, resultKey, restoreScrollIfJumpedToTop],
  );

  /** 내 모습은 있고 인연 재생성만 실패한 경우 — 추가 결제 없이 이어서 그리기 */
  const retryPendingPartner = useCallback(async () => {
    if (!pendingPartner || ageBusy || ageGenRef.current || soulmateGenRef.current) return;
    ageGenRef.current = true;
    setAgeBusy(true);
    try {
      const partnerOk = await generate(partner, {
        freeRegen: pendingPartner.entitlement === "free",
        ageDecade: pendingPartner.decade,
        consumeSoulmateCredit: false,
      });
      if (!partnerOk) return;
      if (pendingPartner.entitlement === "paid") {
        setAgeCredits(consumeAgeTransformCredit());
      }
      setPendingPartner(null);
      const savedAge = loadAgeTransformImage(resultKey);
      if (savedAge) {
        saveAgeTransformImage({
          resultKey,
          image: savedAge.image,
          decade: savedAge.decade,
          pendingPartner: null,
        });
      }
    } finally {
      ageGenRef.current = false;
      setAgeBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPartner, ageBusy, generate, partner, resultKey]);

  // 결제 리다이렉트 복귀(?autoAgeTransform=1) 시 고른 나이대 그대로 자동 생성
  const autoAgeStarted = useRef(false);
  useEffect(() => {
    if (autoAgeStarted.current || !photo) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get("autoAgeTransform") !== "1") return;
      if (ageTransformCreditsLeft() <= 0) return;
      const pending = loadPendingAgeTransformDraw(resultKey);
      if (!pending) return;
      const decade = sanitizeSelfAgeDecade(pending.decade);
      if (!decade) return;
      if (decade < recognizedDecade) {
        // 과거 나이대로 결제해둔 경우: 자동 생성하지 않고, 결제분은
        // 미래 나이대를 골라 쓸 수 있게 남긴 채 선택 화면만 연다.
        url.searchParams.delete("autoAgeTransform");
        window.history.replaceState(null, "", url.toString());
        clearPendingAgeTransformDraw();
        autoAgeStarted.current = true;
        setAgeExpanded(true);
        restoreScrollAfterPayment(pending.scrollY, "age-transform-section");
        return;
      }
      url.searchParams.delete("autoAgeTransform");
      window.history.replaceState(null, "", url.toString());
      clearPendingAgeTransformDraw();
      autoAgeStarted.current = true;
      setPartner(pending.partner);
      setSelfDecade(decade);
      setAgeExpanded(true);
      const scrollY = restoreScrollAfterPayment(pending.scrollY, "age-transform-section");
      void generateAge(decade, "paid", pending.partner, { scrollY });
    } catch { /* noop */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo]);

  // 지금 보여주는 나이대와 선택이 같으면 다시 그리지 않게 버튼 비활성화
  // 단, 현재 인식 나이대는 fal 호출 없이 필터 셀카 그대로 무료로 보여주므로 항상 활성화
  const isCurrentDecade = selfDecade === recognizedDecade;
  const ageSameDecadeShown = !isCurrentDecade && Boolean(selfImage) && selfImageDecade !== null && selfImageDecade === selfDecade;

  /**
   * 나이대 선택 — 이미 그린 나이대면 결제/차감 없이 저장 이미지를 바로 보여준다.
   * 본인 나이대를 고르면 같은 나이대 인연 저장본도 함께 보여준다.
   */
  /**
   * 인연을 지정 나이대로 연동한다 — 선택 표시(ageDecade)를 항상 그
   * 나이대로 옮기고, 저장본이 있으면 그 이미지를, 없거나 빈 화면으로 손상됐으면
   * 이전 나이대 이미지를 남기지 않고 샘플+미생성 안내로 바꾼다.
   * (예전에는 저장본이 없으면 아무것도 안 해 인연이 안 움직이는 것처럼 보였다.)
   */
  function syncPartnerToDecade(partnerDecade: AgeDecade, seq: number) {
    setAgeDecade(partnerDecade);
    const savedPartner = loadPaidSoulmateImage(resultKey, partnerDecade);
    if (!savedPartner) {
      setImage(null);
      setState("sample");
      return;
    }
    void (async () => {
      const blank = await isBlankImage(savedPartner.image);
      if (seq !== decadeSelectSeqRef.current) return;
      if (blank) {
        if (removePaidSoulmateImageDecade(resultKey, partnerDecade)) {
          grantSoulmateCredit(`blank-recovery-${resultKey}-${partnerDecade}-${savedPartner.savedAt}`);
          setCredits(soulmateCreditsLeft());
          setSavedPartnerDecades(savedSoulmateDecades(resultKey));
          setCorruptRecovered(true);
        }
        setImage(null);
        setState("sample");
        return;
      }
      setPartner(savedPartner.partner);
      setImage(savedPartner.image);
      setState("done");
    })();
  }

  function handleSelfDecadeSelect(d: SelfAgeDecade) {
    const seq = ++decadeSelectSeqRef.current;
    setSelfDecade(d);
    setAgeFailed(false);
    // 내 나이대를 고르면 인연도 같은 나이대(70대는 60대)로 항상 연동한다.
    // 현재 나이대·아직 안 그린 나이대·저장본이 있는 나이대 모두 동일하다.
    syncPartnerToDecade(partnerDecadeForSelfDecade(d), seq);
    if (d === recognizedDecade) {
      if (photo) {
        setSelfImage(photo);
        setSelfImageDecade(d);
      }
      return;
    }
    const saved = loadAgeTransformImage(resultKey, d);
    if (saved) {
      void (async () => {
        const blank = await isBlankImage(saved.image);
        if (seq !== decadeSelectSeqRef.current) return;
        if (blank) {
          if (removeAgeTransformImageDecade(resultKey, d)) {
            grantAgeTransformCredit(`blank-recovery-${resultKey}-${d}-${saved.savedAt}`);
            setAgeCredits(ageTransformCreditsLeft());
            setSavedSelfDecades(savedAgeTransformDecades(resultKey));
            setCorruptRecovered(true);
          }
          return;
        }
        setSelfImage(saved.image);
        setSelfImageDecade(d);
      })();
    }
  }
  function handlePartnerDecadeSelect(d: AgeDecade) {
    const seq = ++decadeSelectSeqRef.current;
    setAgeDecade(d);
    const saved = loadPaidSoulmateImage(resultKey, d);
    if (saved) {
      void (async () => {
        const blank = await isBlankImage(saved.image);
        if (seq !== decadeSelectSeqRef.current) return;
        if (blank) {
          if (removePaidSoulmateImageDecade(resultKey, d)) {
            grantSoulmateCredit(`blank-recovery-${resultKey}-${d}-${saved.savedAt}`);
            setCredits(soulmateCreditsLeft());
            setSavedPartnerDecades(savedSoulmateDecades(resultKey));
            setCorruptRecovered(true);
          }
          setImage(null);
          setState("sample");
          return;
        }
        setPartner(saved.partner);
        setImage(saved.image);
        setState("done");
      })();
    }
    // 저장본이 없는 나이대를 인연 쪽에서 직접 고른 경우는 기존대로
    // 현재 이미지를 둔 채 아래 다시 그리기 버튼으로 그 나이대를 그린다.
  }

  /**
   * '나의 xx대 모습 보기' — 무료 재생성권이 있으면 차감 팝업, 결제분이 있으면 차감 팝업, 없으면 결제 화면.
   * 인연 얼굴 재생성이 실패해 pendingPartner 가 남아 있어도 내 모습 흐름은 막지 않는다:
   * 다른 나이대를 골라 다시 보면 그 미완료 권리(아직 차감 안 됨)를 그대로 이어서 쓰고,
   * 인연 이어서 그리기 버튼은 별도로 남아 있다.
   */
  function handleAgeViewClick() {
    if (!photo || ageBusy || ageSameDecadeShown) return;
    // 이미 그린 나이대는 재결제/차감 없이 저장본을 보여준다.
    if (!isCurrentDecade && loadAgeTransformImage(resultKey, selfDecade)) {
      handleSelfDecadeSelect(selfDecade);
      return;
    }
    if (isCurrentDecade) {
      // 현재 나이대: fal 호출·차감·결제 없이 필터 적용 셀카 그대로 표시.
      // 인연 재생성 실패 상태(pendingPartner)는 그대로 둬 이어서 그릴 수 있게 한다.
      setSelfImage(photo);
      setSelfImageDecade(selfDecade);
      setAgeFailed(false);
      return;
    }
    if (pendingPartner) {
      // 미완료 권리를 먼저 쓴다 — 새로 결제하거나 다른 권리를 겹쳐 쓰지 않는다.
      setAgeConfirm(pendingPartner.entitlement);
    } else if (freeRegenAvailable) {
      setAgeConfirm("free");
    } else if (ageCredits > 0) {
      setAgeConfirm("paid");
    } else {
      setAgePayOpen(true);
    }
  }

  const L = {
    sampleTop: locale === "ko" ? "관상분석에 따른 동물상에 매칭되는 인연상이에요"
      : locale === "en" ? "This sample matches the animal look from your face reading"
      : locale === "ja" ? "顔相分析の動物顔にマッチする運命の顔サンプルです"
      : "这是与面相分析动物相匹配的缘分脸样本",
    paidTitle: locale === "ko" ? "관상 정밀분석으로 그린 나만의 인연 얼굴"
      : locale === "en" ? "Your own match face, drawn from a detailed face reading"
      : locale === "ja" ? "顔相精密分析で描く、あなただけの運命の顔"
      : "用面相精密分析绘制的专属缘分脸",
    paidDesc: locale === "ko" ? "위 샘플과 달리, 내 관상·사주와 나이대에 맞춰 새로 그려드려요."
      : locale === "en" ? "Unlike the sample above, drawn fresh to fit your face reading, saju and age range."
      : locale === "ja" ? "上のサンプルとは違い、あなたの顔相・四柱に合わせて新しく描きます。"
      : "与上方样本不同，会根据你的面相与四柱重新绘制。",
    drawPaid: locale === "ko" ? "결제한 인연 얼굴 그리기"
      : locale === "en" ? "Draw my paid match face"
      : locale === "ja" ? "購入した運命の顔を描く"
      : "绘制已购买的缘分脸",
    freeRegen: locale === "ko" ? "마음에 들지 않으면 재생성하세요 · 1회 무료"
      : locale === "en" ? "Not your type? Regenerate · 1 free redo"
      : locale === "ja" ? "気に入らなければ再生成 · 1回無料"
      : "不满意可以重新生成 · 免费1次",
    paidRegen: locale === "ko" ? "다시 그리기"
      : locale === "en" ? "Draw again"
      : locale === "ja" ? "もう一度描く"
      : "重新绘制",
    regenFailNote: locale === "ko" ? "재생성에 실패해 기존 이미지를 유지했어요. 재생성 기회는 소모되지 않았어요."
      : locale === "en" ? "Regeneration failed, so we kept your current image. Your redo chance was not used."
      : locale === "ja" ? "再生成に失敗したため、現在の画像を保持しました。再生成の機会は消費されていません。"
      : "重新生成失败，已保留当前图片。重新生成机会未被消耗。",
    ageDecadeLabel: locale === "ko" ? "인연 나이대를 고르면 이미 그린 나이대는 저장된 이미지를 무료로 보여드려요"
      : locale === "en" ? "Pick an age range — already-drawn ranges show the saved image for free"
      : locale === "ja" ? "年代を選ぶと、描画済みの年代は保存画像を無料で表示します"
      : "选择年龄段后，已绘制的年龄段会免费显示保存的图片",
    decade: (d: number) => locale === "ko" ? `${d}대` : locale === "en" ? `${d}s` : locale === "ja" ? `${d}代` : `${d}多岁`,
    bundle: locale === "ko" ? "인연 얼굴 + 고민 1개, 10번 주고받기 묶음"
      : locale === "en" ? "Bundle: match face + 1 worry, 10 exchanges"
      : locale === "ja" ? "セット：運命の顔＋悩み1つ、10回やり取り"
      : "套装：缘分脸＋1个烦恼，交流10次",
    ageTitle: locale === "ko" ? "🕰️ 나의 미래 모습 보기"
      : locale === "en" ? "🕰️ See my future self"
      : locale === "ja" ? "🕰️ 私の未来の姿を見る"
      : "🕰️ 看看我的未来模样",
    ageDesc: locale === "ko" ? "내 사진으로 지금 나이대부터 70대까지 미래 모습을 그려드려요. 같은 나이대 인연 얼굴(60대까지)도 함께 다시 그려요."
      : locale === "en" ? "We draw your future self from your photo, from your current age range up to your 70s, and redraw your match face in the same age range (up to the 60s)."
      : locale === "ja" ? "あなたの写真から今の年代〜70代の未来の姿を描きます。同じ年代の運命の顔（60代まで）も一緒に描き直します。"
      : "用你的照片绘制从当前年龄段到70多岁的未来模样，并按同一年龄段（到60多岁）重绘缘分脸。",
    ageRecognized: (d: number) => locale === "ko" ? `지금 사진은 ${d}대로 인식했어요. 아래에서 먼저 골라뒀어요.`
      : locale === "en" ? `This photo reads as your ${d}s, so we pre-selected it below.`
      : locale === "ja" ? `今の写真は${d}代と認識しました。下で先に選んであります。`
      : `这张照片识别为${d}多岁，已在下方预先选好。`,
    ageRecognizedUnknown: locale === "ko" ? "나이 인식이 어려워 30대부터 골라뒀어요."
      : locale === "en" ? "Age was hard to read, so we pre-selected your 30s."
      : locale === "ja" ? "年齢判定が難しかったため、30代を選んであります。"
      : "年龄较难判断，已预先选择30多岁。",
    ageOpen: locale === "ko" ? "나의 미래 모습 보기"
      : locale === "en" ? "See my future self"
      : locale === "ja" ? "私の未来の姿を見る"
      : "看看我的未来模样",
    agePickLabel: locale === "ko" ? "보고 싶은 나이대를 골라주세요"
      : locale === "en" ? "Pick the age range you want to see"
      : locale === "ja" ? "見たい年代を選んでください"
      : "请选择想看的年龄段",
    ageView: (d: number) => locale === "ko" ? `나의 ${d}대 모습 보기`
      : locale === "en" ? `See me in my ${d}s`
      : locale === "ja" ? `私の${d}代の姿を見る`
      : `看看我${d}多岁的模样`,
    ageNow: locale === "ko" ? "지금" : locale === "en" ? "now" : locale === "ja" ? "今" : "现在",
    ageCurrentFreeHint: locale === "ko" ? "현재 나이대는 무료예요 · 지금 셀카 그대로 보여드려요"
      : locale === "en" ? "Your current age range is free · we show your selfie as-is"
      : locale === "ja" ? "現在の年代は無料です · 今のセルカをそのまま表示します"
      : "当前年龄段免费 · 直接显示现在的自拍",
    ageSavedHint: locale === "ko" ? "이미 그린 나이대예요 · 저장된 이미지를 무료로 보고 있어요"
      : locale === "en" ? "Already drawn · you're viewing the saved image for free"
      : locale === "ja" ? "描画済みの年代です · 保存画像を無料で表示しています"
      : "已绘制的年龄段 · 正在免费查看保存的图片",
    ageSavedMark: locale === "ko" ? "저장됨" : locale === "en" ? "saved" : locale === "ja" ? "保存済" : "已保存",
    partnerSavedHint: locale === "ko" ? "이미 그린 나이대예요 · 저장된 이미지를 무료로 보고 있어요. 새로 그리려면 아래 다시 그리기 버튼을 눌러주세요."
      : locale === "en" ? "Already drawn · you're viewing the saved image for free. Use the redraw button below to draw a new one."
      : locale === "ja" ? "描画済みの年代です · 保存画像を無料で表示しています。新しく描く場合は下の再生成ボタンを押してください。"
      : "已绘制的年龄段 · 正在免费查看保存的图片。如需重新绘制，请点下方按钮。",
    ageSameHint: locale === "ko" ? "지금 보고 있는 나이대예요 · 다른 나이대를 골라주세요"
      : locale === "en" ? "You're already viewing this age range · pick another"
      : locale === "ja" ? "今見ている年代です · 別の年代を選んでください"
      : "这是当前查看的年龄段 · 请选择其他年龄段",
    ageFreeHint: locale === "ko" ? "1회 무료 재생성권이 있어요 · 누르면 차감 안내 팝업이 떠요"
      : locale === "en" ? "You have 1 free redo · tapping shows a deduction notice"
      : locale === "ja" ? "無料再生成1回分があります · 押すと消費の案内が出ます"
      : "你有1次免费重新生成 · 点击会弹出扣除提示",
    agePaidHint: locale === "ko" ? "결제한 내모습보기 1회가 남아 있어요"
      : locale === "en" ? "You have 1 paid self-view left"
      : locale === "ja" ? "購入済みの自分の姿1回分が残っています"
      : "你还剩1次已购买的自我形象查看",
    agePriceHint: locale === "ko" ? "3,900원 · 같은 나이대 인연 얼굴 재생성 + 1회 무료 재생성 포함"
      : locale === "en" ? "3,900 KRW · includes same-age match redraw + 1 free redo"
      : locale === "ja" ? "3,900ウォン · 同年代の運命の顔再生成＋無料再生成1回分込み"
      : "3,900韩元 · 含同年龄段缘分脸重绘＋免费重新生成1次",
    ageDrawing: locale === "ko" ? "내 모습을 그리는 중이에요… 인연 얼굴도 함께 다시 그려요."
      : locale === "en" ? "Drawing your other-age self… and redrawing your match face too."
      : locale === "ja" ? "あなたの姿を描いています…運命の顔も一緒に描き直します。"
      : "正在绘制你的模样…也会一起重绘缘分脸。",
    ageFailNote: locale === "ko" ? "생성에 실패했어요. 무료 재생성권·결제분은 차감되지 않았으니 다시 눌러주세요."
      : locale === "en" ? "Generation failed. Your free redo / paid credit was not used — please tap again."
      : locale === "ja" ? "生成に失敗しました。無料再生成・購入分は消費されていないので、もう一度押してください。"
      : "生成失败。免费次数/已购买次数未被扣除，请再点一次。",
    agePendingNote: locale === "ko" ? "내 모습은 그렸는데 인연 얼굴 재생성이 실패했어요. 추가 결제 없이 이어서 그릴 수 있고, 권리는 아직 차감되지 않았어요. 다른 나이대를 골라 내 모습부터 다시 볼 수도 있어요."
      : locale === "en" ? "Your self image is done, but the match redraw failed. Finish it with no extra payment — nothing has been deducted yet. You can also pick another age range to view yourself first."
      : locale === "ja" ? "あなたの姿は描けましたが、運命の顔の再生成に失敗しました。追加支払いなしで続けられ、権利はまだ消費されていません。別の年代を選んで、まず自分の姿を見ることもできます。"
      : "你的形象已绘制，但缘分脸重绘失败。可以免费继续，次数尚未扣除。也可以选择其他年龄段，先看自己的模样。",
    agePendingButton: locale === "ko" ? "인연 얼굴 이어서 그리기 (추가 결제 없음)"
      : locale === "en" ? "Finish drawing my match face (no extra payment)"
      : locale === "ja" ? "運命の顔を続けて描く（追加支払いなし）"
      : "继续绘制缘分脸（无需额外付款）",
    ageSave: locale === "ko" ? "📥 내 모습 이미지 저장하기"
      : locale === "en" ? "📥 Save my self image"
      : locale === "ja" ? "📥 自分の姿の画像を保存"
      : "📥 保存我的形象图片",
    agePhotoMissing: locale === "ko" ? "이 브라우저에 사진이 남아 있지 않아 내 모습을 그릴 수 없어요. 다시 찍으면 볼 수 있어요."
      : locale === "en" ? "Your photo isn't in this browser anymore, so we can't draw your self image. Retake to use it."
      : locale === "ja" ? "このブラウザに写真が残っていないため描けません。再撮影すると使えます。"
      : "此浏览器中已没有照片，无法绘制。重新拍摄后即可使用。",
    agePrivacy: locale === "ko" ? "사진은 나이 변환 생성에만 전송되고 서버에 저장되지 않아요. 그린 이미지는 이 기기 브라우저에만 30일 보관돼요."
      : locale === "en" ? "Your photo is sent only for the age transformation and never stored on our server. The result stays in this browser for 30 days."
      : locale === "ja" ? "写真は年齢変換の生成にのみ送信され、サーバーには保存されません。生成画像はこのブラウザにのみ30日間保管されます。"
      : "照片仅用于年龄转换生成，不会保存在服务器。生成图片仅在此浏览器保存30天。",
    ageConfirmFreeTitle: locale === "ko" ? "1회 무료 재생성권이 차감돼요"
      : locale === "en" ? "Your 1 free redo will be used"
      : locale === "ja" ? "無料再生成1回分が消費されます"
      : "将扣除1次免费重新生成",
    ageConfirmFreeDesc: (d: number) => locale === "ko" ? `나의 ${d}대 모습과 같은 나이대 인연 얼굴을 함께 다시 그려요. 진행하면 1회 무료 재생성권이 차감돼요.`
      : locale === "en" ? `We'll draw you in your ${d}s and redraw your match face in the same age range. This uses your 1 free redo.`
      : locale === "ja" ? `あなたの${d}代の姿と同年代の運命の顔を一緒に描き直します。進めると無料再生成1回分が消費されます。`
      : `将绘制你${d}多岁的模样并按同年龄段重绘缘分脸。继续将扣除1次免费重新生成。`,
    ageConfirmPaidTitle: locale === "ko" ? "결제한 1회가 차감돼요"
      : locale === "en" ? "Your paid view will be used"
      : locale === "ja" ? "購入済みの1回分が消費されます"
      : "将扣除已购买的1次",
    ageConfirmPaidDesc: (d: number) => locale === "ko" ? `나의 ${d}대 모습과 같은 나이대 인연 얼굴을 함께 다시 그려요. 1회 무료 재생성도 함께 포함돼요.`
      : locale === "en" ? `We'll draw you in your ${d}s and redraw your match face in the same age range. 1 free redo is included.`
      : locale === "ja" ? `あなたの${d}代の姿と同年代の運命の顔を一緒に描き直します。無料再生成1回分も含まれます。`
      : `将绘制你${d}多岁的模样并按同年龄段重绘缘分脸，并包含1次免费重新生成。`,
    ageConfirmGo: locale === "ko" ? "차감하고 보기"
      : locale === "en" ? "Use it and view"
      : locale === "ja" ? "消費して見る"
      : "扣除并查看",
    cancel: locale === "ko" ? "취소" : locale === "en" ? "Cancel" : locale === "ja" ? "キャンセル" : "取消",
  };

  // 인연 나이대 선택 — 이성만 이전/다른 나이대로 그려 저장할 때도 쓴다.
  // 내 모습과는 연동하지 않는다 (연동은 내 미래 모습 선택 때만).
  const partnerDecadeSelector = (
    <>
          <p className="mt-3 text-[12px] font-extrabold text-pink-100">{L.ageDecadeLabel}</p>
          <div className="mt-1.5 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={L.ageDecadeLabel}>
            {AGE_DECADES.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={ageDecade === d}
                disabled={ageBusy}
                onClick={() => handlePartnerDecadeSelect(d)}
                className={ageDecade === d
                  ? "rounded-xl border-2 border-pink-300 bg-pink-500/45 px-2 py-2.5 text-[13px] font-extrabold text-white"
                  : "rounded-xl border border-white/20 bg-black/20 px-2 py-2.5 text-[13px] font-bold text-white/70"}>
                {L.decade(d)}
                {savedPartnerDecades.includes(d) ? (
                  <span className="block text-[9px] font-extrabold text-pink-200">✓ {L.ageSavedMark}</span>
                ) : null}
              </button>
            ))}
          </div>
    </>
  );

  return (
    <>
    {/* 내 미래 모습 보기 — 현재 인식 나이대부터 70대까지만, 버튼 → 나이대 선택 → 보기 */}
    <div id="age-transform-section" className="mt-2.5 scroll-mt-20 rounded-2xl border border-violet-300/40 bg-violet-500/10 p-3.5">
      <p className="text-[13px] font-extrabold leading-snug text-violet-100">{L.ageTitle}</p>
      <p className="mt-1 text-[11.5px] leading-relaxed text-white/70">{L.ageDesc}</p>
      <p className="mt-2 text-[12px] font-extrabold text-violet-100">
        {myAge !== null ? L.ageRecognized(recognizedDecade) : L.ageRecognizedUnknown}
      </p>
      {ageExpanded ? (
        <p className="mt-2 text-[12px] font-extrabold text-white/85">{L.agePickLabel}</p>
      ) : null}
      <div className="mt-1.5 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${availableSelfDecades.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label={L.agePickLabel}>
        {availableSelfDecades.map((d) => (
          <button key={d} type="button" role="radio" aria-checked={selfDecade === d}
            disabled={!ageExpanded || ageBusy}
            onClick={() => handleSelfDecadeSelect(d)}
            className={selfDecade === d
              ? "rounded-xl border-2 border-violet-300 bg-violet-500/45 px-1 py-2 text-[12.5px] font-extrabold text-white disabled:opacity-90"
              : "rounded-xl border border-white/20 bg-black/20 px-1 py-2 text-[12.5px] font-bold text-white/70 disabled:opacity-60"}>
            {L.decade(d)}
            {d === recognizedDecade ? (
              <span className="block text-[9px] font-extrabold text-violet-200">{L.ageNow}</span>
            ) : savedSelfDecades.includes(d) ? (
              <span className="block text-[9px] font-extrabold text-violet-200">✓ {L.ageSavedMark}</span>
            ) : null}
          </button>
        ))}
      </div>

      {selfImage && selfImageDecade ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={filteredSelfImage ?? selfImage} alt="my future self" onClick={() => setAgeZoom(true)}
            className="mt-3 aspect-square w-full cursor-zoom-in rounded-xl object-cover" />
          {ageZoom ? <Lightbox src={filteredSelfImage ?? selfImage} alt="my future self" onClose={() => setAgeZoom(false)} /> : null}
          <p className="mt-1.5 text-center text-[11.5px] font-extrabold text-violet-100">
            {L.ageView(selfImageDecade)}
          </p>
          <p className="mt-0.5 text-center text-[10.5px] font-bold text-violet-100/70">
            {selfFilterBusy
              ? (locale === "ko" ? "필터 적용 중…" : locale === "en" ? "Applying filter…" : locale === "ja" ? "フィルター適用中…" : "正在应用滤镜…")
              : `${beautyLabel(beautyMode, locale).chip} ${beautyLabel(beautyMode, locale).name} ${t("filterApplied")}`}
          </p>
          <button type="button" onClick={() => void saveImageToPhone(filteredSelfImage ?? selfImage, "gwansanglab-my-self")}
            className="mt-2 w-full rounded-xl border-2 border-violet-300/70 bg-violet-500/25 px-3 py-2.5 text-[13px] font-extrabold text-violet-50">
            {L.ageSave}
          </button>
        </>
      ) : null}

      {ageBusy ? (
        <div className="mt-3 flex items-center justify-center gap-2.5 rounded-xl bg-black/25 px-3 py-4">
          <span className="h-5 w-5 animate-spin rounded-full border-[3px] border-violet-300/30 border-t-violet-200" />
          <p className="text-[12px] font-bold text-white/75">{L.ageDrawing}</p>
        </div>
      ) : null}
      {ageFailed && !ageBusy ? (
        <p className="mt-2 text-[11.5px] font-bold leading-relaxed text-rose-100/90">{L.ageFailNote}</p>
      ) : null}
      {pendingPartner && !ageBusy ? (
        <>
          <p className="mt-2 text-[11.5px] font-bold leading-relaxed text-amber-100/90">{L.agePendingNote}</p>
          <button type="button" onClick={() => void retryPendingPartner()}
            className="mt-2 w-full rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5 text-[13px] font-extrabold text-gold-soft">
            ↻ {L.agePendingButton}
          </button>
        </>
      ) : null}

      {!photo ? (
        <p className="mt-2.5 text-[11.5px] font-bold leading-relaxed text-white/60">{L.agePhotoMissing}</p>
      ) : !ageExpanded ? (
        <button type="button" disabled={ageBusy} onClick={() => setAgeExpanded(true)}
          className="btn-primary mt-3 w-full disabled:opacity-50">
          🕰️ {L.ageOpen}
        </button>
      ) : (
        <button type="button" disabled={ageBusy || ageSameDecadeShown}
          onClick={handleAgeViewClick}
          className="btn-primary mt-3 w-full disabled:opacity-50">
          🕰️ {L.ageView(selfDecade)}
        </button>
      )}
      <p className="mt-1.5 text-center text-[11px] font-bold text-white/60">
        {isCurrentDecade ? L.ageCurrentFreeHint : ageSameDecadeShown && savedSelfDecades.includes(selfDecade) ? L.ageSavedHint : ageSameDecadeShown ? L.ageSameHint : pendingPartner?.entitlement === "free" || freeRegenAvailable ? L.ageFreeHint : pendingPartner?.entitlement === "paid" || ageCredits > 0 ? L.agePaidHint : L.agePriceHint}
      </p>
      <p className="mt-1 text-[10px] leading-relaxed text-white/40">{L.agePrivacy}</p>
    </div>

    <div id="soulmate-section" className="mt-2.5 scroll-mt-20 rounded-2xl border border-pink-400/35 bg-pink-500/8 p-3.5">
      <p className="text-[13px] font-extrabold text-white">{t("soulmate")}</p>
      <p className="mt-1.5 text-[12px] font-extrabold leading-relaxed text-pink-100">{state === "done" ? L.paidTitle : L.sampleTop}</p>
      <p className="mt-1 text-[11.5px] font-bold text-white/70">
        {locale === "ko"
          ? `사진 속 인물은 ${myGender === "female" ? "여자" : myGender === "male" ? "남자" : "자동 인식 어려움"}로 인식했어요. 틀렸으면 아래 버튼으로 바꿔주세요.`
          : locale === "en"
            ? `We read the photo as ${myGender === "female" ? "a woman" : myGender === "male" ? "a man" : "unsure"}. If that's wrong, switch below.`
            : locale === "ja"
              ? `写真の人物は${myGender === "female" ? "女性" : myGender === "male" ? "男性" : "判定困難"}と認識しました。違えば下のボタンで切り替えてください。`
              : `照片人物识别为${myGender === "female" ? "女生" : myGender === "male" ? "男生" : "难以判断"}。如果不对，请用下方按钮切换。`}
      </p>
      {state !== "done" ? (
        <button
          type="button"
          onClick={() => setPartner(partner === "female" ? "male" : "female")}
          disabled={state === "loading"}
          className="mt-2 w-full rounded-xl border-2 border-pink-300/70 bg-pink-500/25 px-3 py-2.5 text-[13px] font-extrabold text-pink-50 disabled:opacity-50"
        >
          {partner === "female" ? t("toMale") : t("toFemale")}
        </button>
      ) : null}
      {corruptRecovered ? (
        <p className="mt-2 rounded-xl border border-gold/50 bg-gold/10 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-gold-soft">
          {locale === "ko" ? "저장된 이미지가 빈 화면으로 손상돼 있어 지웠어요. 결제 없이 무료로 다시 그릴 수 있게 복구했으니 아래 그리기 버튼을 눌러주세요."
            : locale === "en" ? "A saved image was corrupted (blank), so we removed it and restored a free redraw — use the draw button below."
            : locale === "ja" ? "保存画像が黒く破損していたため削除し、無料で描き直せるよう復旧しました。下のボタンからどうぞ。"
            : "保存的图片已损坏（黑屏），已删除并恢复免费重绘，请点击下方按钮。"}
        </p>
      ) : null}
      <p className="mt-2 rounded-xl border border-pink-300/25 bg-black/20 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-pink-100/90">
        {t("partnerIs")} {localizedAnimalBase(partnerBase, locale)} · {locale === "ko" ? profile.traitsKo : profile.traitsEn}
        {locale === "ko" ? <span className="mt-0.5 block font-semibold text-white/65">{profile.reason}</span> : null}
      </p>

      {state === "sample" && savedPartnerDecades.length > 0 && !savedPartnerDecades.includes(ageDecade) ? (
        <p className="mt-2 rounded-xl border border-pink-300/25 bg-black/20 px-3 py-2 text-[11.5px] font-bold leading-relaxed text-pink-100/90">
          {locale === "ko" ? `${ageDecade}대 인연은 아직 그린 적이 없어요. 아래 버튼으로 ${ageDecade}대 인연을 그릴 수 있어요.`
            : locale === "en" ? `You haven't drawn a match in their ${ageDecade}s yet. Use the button below to draw one.`
            : locale === "ja" ? `${ageDecade}代の運命の顔はまだ描いていません。下のボタンで描けます。`
            : `还没有绘制${ageDecade}多岁的缘分脸，可用下方按钮绘制。`}
        </p>
      ) : null}
      {state === "sample" && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sampleSrc} alt="soulmate sample" onClick={() => setZoom(true)}
            className="mt-3 aspect-square w-full cursor-zoom-in rounded-xl object-cover" />
          {zoom ? <Lightbox src={sampleSrc} alt="soulmate sample" onClose={() => setZoom(false)} /> : null}
        </>
      )}

      {state === "sample" && savedPartnerDecades.length > 0 ? partnerDecadeSelector : null}

      {state === "loading" && (
        <div className="mt-3 flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-xl bg-black/25">
          <span className="h-8 w-8 animate-spin rounded-full border-[3px] border-pink-300/30 border-t-pink-200" />
          <p className="text-[12px] font-bold text-white/70">{t("drawing")}</p>
        </div>
      )}

      {state === "done" && image && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="virtual soulmate face" onClick={() => setZoom(true)}
            className="mt-3 aspect-square w-full cursor-zoom-in rounded-xl object-cover" />
          {zoom ? <Lightbox src={image} alt="virtual soulmate face" onClose={() => setZoom(false)} /> : null}
          <button type="button" onClick={() => void saveImageToPhone(image, "gwansanglab-soulmate")}
            className="mt-2.5 w-full rounded-xl border-2 border-pink-300/70 bg-pink-500/25 px-3 py-2.5 text-[13px] font-extrabold text-pink-50">
            {t("saveSoulmate")}
          </button>
          {partnerDecadeSelector}
          {savedPartnerDecades.includes(ageDecade) ? (
            <p className="mt-2 text-[11.5px] font-bold leading-relaxed text-pink-100/85">{L.partnerSavedHint}</p>
          ) : null}
          {regenFailed ? (
            <p className="mt-2 text-[11.5px] font-bold leading-relaxed text-pink-100/85">{L.regenFailNote}</p>
          ) : null}
          {!freeRegenUsed ? (
            <button type="button" disabled={ageBusy} onClick={() => void generate(partner, { freeRegen: true, ageDecade })}
              className="mt-2.5 w-full rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5 text-[13px] font-extrabold text-gold-soft">
              ↻ {L.freeRegen}
            </button>
          ) : credits > 0 ? (
            <button type="button" disabled={ageBusy} onClick={() => void generate(partner, { ageDecade })}
              className="mt-2.5 w-full rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5 text-[13px] font-extrabold text-gold-soft">
              ↻ {L.paidRegen} · {L.drawPaid}
            </button>
          ) : (
            <button type="button" disabled={ageBusy} onClick={() => openPay("single")}
              className="mt-2.5 w-full rounded-xl border border-gold/50 bg-gold/10 px-3 py-2.5 text-[13px] font-extrabold text-gold-soft disabled:opacity-50">
              ↻ {L.paidRegen} · 2,900{locale === "ko" ? "원" : " KRW"}
            </button>
          )}
        </>
      )}

      {state === "fallback" && (
        <div className="mt-3 flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-xl bg-black/25 px-6 text-center">
          <span className="text-4xl" aria-hidden="true">🫥</span>
          <p className="text-[12px] leading-relaxed text-white/65">{t("drawFail")}</p>
          <button type="button" onClick={() => void generate(partner, { ageDecade })}
            className="mt-1 rounded-lg border border-white/20 px-3 py-1.5 text-[12px] font-bold text-white/85">
            {t("redraw")}
          </button>
        </div>
      )}

      {state !== "done" && state !== "loading" ? (
        <div className="mt-3 rounded-xl border border-gold/40 bg-gold/10 p-3">
          <p className="text-[13px] font-extrabold leading-snug text-gold-soft">{L.paidTitle}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-white/70">{L.paidDesc}</p>
          {freeRegenAvailable ? (
            <button type="button" onClick={() => void generate(partner, { freeRegen: true, ageDecade })} className="btn-primary mt-2.5 w-full">
              ↻ {L.freeRegen}
            </button>
          ) : credits > 0 ? (
            <button type="button" onClick={() => void generate(partner, { ageDecade })} className="btn-primary mt-2.5 w-full">
              ✦ {L.drawPaid}
            </button>
          ) : (
            <div className="mt-2.5 space-y-2">
              <button type="button" onClick={() => openPay("single")} className="btn-primary w-full">
                ✦ {L.paidTitle} · 2,900{locale === "ko" ? "원" : " KRW"}
              </button>
              <button type="button" onClick={() => openPay("bundle")}
                className="w-full rounded-2xl border border-gold/50 bg-white/5 px-3 py-3 text-[12.5px] font-extrabold text-gold-soft">
                {L.bundle} · 7,900{locale === "ko" ? "원" : " KRW"}
              </button>
            </div>
          )}
        </div>
      ) : null}

      <p className="mt-2 text-center text-[10px] text-white/35">{t("virtualFace")}</p>

      {payOpen ? (
        <SoulmatePayModal
          defaultPack={payDefaultPack}
          pendingDraw={{ resultKey, partner, ageDecade }}
          onClose={() => setPayOpen(false)}
          onPaid={() => { clearPendingSoulmateDraw(); setPayOpen(false); setCredits(soulmateCreditsLeft()); void generate(partner, { ageDecade }); }}
        />
      ) : null}
      {agePayOpen ? (
        <AgeTransformPayModal
          pendingDraw={{ resultKey, decade: selfDecade, partner }}
          onClose={() => setAgePayOpen(false)}
          onPaid={() => {
            clearPendingAgeTransformDraw();
            setAgePayOpen(false);
            setAgeCredits(ageTransformCreditsLeft());
            void generateAge(selfDecade, "paid", partner);
          }}
        />
      ) : null}
      {ageConfirm ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 px-4 py-4 backdrop-blur-sm"
          role="dialog" aria-modal="true"
          aria-label={ageConfirm === "free" ? L.ageConfirmFreeTitle : L.ageConfirmPaidTitle}
          onClick={(e) => { if (e.target === e.currentTarget) setAgeConfirm(null); }}>
          <div className="glass-strong max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto p-5 fade-up">
            <h3 className="section-title text-[19px]">
              {ageConfirm === "free" ? L.ageConfirmFreeTitle : L.ageConfirmPaidTitle}
            </h3>
            <p className="mt-2 text-[12.5px] leading-relaxed text-white/70">
              {ageConfirm === "free" ? L.ageConfirmFreeDesc(selfDecade) : L.ageConfirmPaidDesc(selfDecade)}
            </p>
            <button type="button" disabled={ageBusy}
              onClick={() => {
                const kind = ageConfirm;
                setAgeConfirm(null);
                void generateAge(selfDecade, kind, partner);
              }}
              className="btn-primary mt-4 w-full">
              🕰️ {L.ageConfirmGo}
            </button>
            <button type="button" onClick={() => setAgeConfirm(null)} className="btn-ghost mt-2.5 w-full">
              {L.cancel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
    </>
  );
}

function SoulmatePayModal({ defaultPack, pendingDraw, onClose, onPaid }: {
  defaultPack: SoulmatePackId;
  pendingDraw: { resultKey: string; partner: "female" | "male"; ageDecade?: AgeDecade };
  onClose: () => void;
  onPaid: () => void;
}) {
  const { t, locale } = useLocale();
  const config = useMemo(() => getPortOneClientConfig(), []);
  const methods = useMemo(() => availablePaymentMethods(config), [config]);
  const [busyMethod, setBusyMethod] = useState<PaymentMethodId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [packId, setPackId] = useState<SoulmatePackId>(defaultPack);
  const pack = soulmatePackById(packId);

  async function handlePay(method: PaymentMethodId) {
    if (busyMethod) return;
    setBusyMethod(method);
    setError(null);
    // 리다이렉트로 나갔다 돌아와도 고른 나이대 그대로 그리도록 결제 전에 저장한다.
    savePendingSoulmateDraw({ ...pendingDraw, scrollY: window.scrollY });
    gaEvent("soulmate_payment_request", { method, pack: pack.id, amount: pack.price });
    const result = await requestGenericPayment({
      productKey: `soulmate-${pack.id}`,
      orderName: pack.orderName,
      amount: pack.price,
      method,
      redirectUrl: buildSoulmateRedirectUrl(window.location.origin, method, pack.id),
    });
    if (!result.success) {
      clearPendingSoulmateDraw();
      setError(result.message ?? t("payCancelled"));
      setBusyMethod(null);
      return;
    }
    if (result.redirected) return;
    grantSoulmateCredit(result.paymentId ?? "", pack.soulmateCredits);
    if (pack.counselCredits > 0) grantExtraCounselCredit(result.paymentId ?? "", pack.counselCredits);
    gaEvent("soulmate_purchase", { method, pack: pack.id, amount: pack.price, currency: "KRW" });
    onPaid();
  }

  const packLabel = (id: SoulmatePackId) =>
    id === "single"
      ? (locale === "ko" ? "관상 정밀분석으로 그린 나만의 인연 얼굴" : locale === "en" ? "Your own match face, drawn in detail" : locale === "ja" ? "顔相精密分析で描く運命の顔" : "面相精密分析绘制的缘分脸")
      : (locale === "ko" ? "인연 얼굴 + 고민 1개, 10번 주고받기" : locale === "en" ? "Match face + 1 worry, 10 exchanges" : locale === "ja" ? "運命の顔＋悩み1つ、10回やり取り" : "缘分脸＋1个烦恼，交流10次");

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 px-4 py-4 backdrop-blur-sm"
      role="dialog" aria-modal="true" aria-label={packLabel(pack.id)}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass-strong max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto p-5 fade-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="label-eyebrow">SOULMATE</span>
            <h3 className="section-title mt-1.5 text-[19px]">{packLabel(pack.id)}</h3>
            <p className="mt-1 text-[11px] font-bold text-gold-soft/90">{t("counselPayDesc")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("close")}
            className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70">✕</button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="soulmate pack">
          {SOULMATE_PACKS.map((option) => {
            const active = packId === option.id;
            return (
              <button key={option.id} type="button" aria-pressed={active} onClick={() => setPackId(option.id)}
                className={`rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${active ? "border-gold/70 bg-gold/15" : "border-white/12 bg-white/5"}`}>
                <p className="text-[12px] font-extrabold leading-snug text-white">
                  {packLabel(option.id)}
                  {option.id === "bundle" ? (
                    <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[9px] font-extrabold text-[#1a1025]">{t("recommended")}</span>
                  ) : null}
                </p>
                <p className="mt-1 text-[16px] font-extrabold text-gold-soft">{option.priceLabel}</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/50">
                  {option.id === "single"
                    ? (locale === "ko" ? "내 관상·사주에 맞춰 1장 새로 그려드려요" : locale === "en" ? "One face drawn to fit your reading" : locale === "ja" ? "あなたの顔相・四柱に合わせて1枚描きます" : "根据你的面相与四柱绘制1张")
                    : (locale === "ko" ? "따로 사면 8,800원 · 묶으면 7,900원" : locale === "en" ? "8,800 KRW separately · 7,900 bundled" : locale === "ja" ? "別々で8,800ウォン・セット7,900ウォン" : "单买8,800韩元·套装7,900韩元")}
                </p>
              </button>
            );
          })}
        </div>
        {error ? (
          <p role="alert" className="mt-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-3 text-[11.5px] text-rose-100">{error}</p>
        ) : null}
        <div className="mt-4 space-y-2">
          {methods.includes("kakaopay") ? (
            <button type="button" onClick={() => handlePay("kakaopay")} disabled={busyMethod !== null}
              className="flex w-full items-center justify-center rounded-2xl bg-[#FEE500] px-4 py-3.5 text-[13.5px] font-extrabold text-[#191600] transition active:scale-[0.98] disabled:opacity-60">
              {busyMethod === "kakaopay" ? t("openingKakao") : `💛 ${PAYMENT_METHOD_LABELS.kakaopay} ${t("payWith")} · ${pack.priceLabel}`}
            </button>
          ) : null}
          {methods.includes("tosspay") ? (
            <button type="button" onClick={() => handlePay("tosspay")} disabled={busyMethod !== null}
              className="flex w-full items-center justify-center rounded-2xl bg-[#3182F6] px-4 py-3.5 text-[13.5px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-60">
              {busyMethod === "tosspay" ? t("openingToss") : `💙 ${PAYMENT_METHOD_LABELS.tosspay} ${t("payWith")} · ${pack.priceLabel}`}
            </button>
          ) : null}
          {methods.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-[12px] text-white/60">{t("errPayMethod")}</p>
          ) : null}
        </div>
        <p className="mt-3 text-center text-[10.5px] leading-relaxed text-white/45">
          {t("agreePrefix")}
          <Link href={SITE_CONFIG.links.terms} className="underline decoration-white/30 underline-offset-2">{t("terms")}</Link>{" "}
          {t("andWord")}
          <Link href={SITE_CONFIG.links.refund} className="underline decoration-white/30 underline-offset-2">{t("refundFull")}</Link>
          {t("agreeSuffix")}
        </p>
        <button type="button" onClick={onClose} className="btn-ghost mt-3 w-full">{t("close")}</button>
      </div>
    </div>
  );
}

function AgeTransformPayModal({ pendingDraw, onClose, onPaid }: {
  pendingDraw: { resultKey: string; decade: SelfAgeDecade; partner: "female" | "male" };
  onClose: () => void;
  onPaid: () => void;
}) {
  const { t, locale } = useLocale();
  const config = useMemo(() => getPortOneClientConfig(), []);
  const methods = useMemo(() => availablePaymentMethods(config), [config]);
  const [busyMethod, setBusyMethod] = useState<PaymentMethodId | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 기본 선택은 내모습보기 3,900원(single), 묶음은 사용자가 고를 때만 8,900원(bundle)
  const [packId, setPackId] = useState<AgeTransformPackId>("single");
  const pack = ageTransformPackById(packId);

  async function handlePay(method: PaymentMethodId) {
    if (busyMethod) return;
    setBusyMethod(method);
    setError(null);
    // 리다이렉트로 나갔다 돌아와도 고른 나이대 그대로 그리도록 결제 전에 저장한다.
    savePendingAgeTransformDraw({ ...pendingDraw, scrollY: window.scrollY });
    gaEvent("age_transform_payment_request", { method, pack: pack.id, amount: pack.price });
    const result = await requestGenericPayment({
      productKey: `age-transform-${pack.id}`,
      orderName: pack.orderName,
      amount: pack.price,
      method,
      redirectUrl: buildAgeTransformRedirectUrl(window.location.origin, method, pack.id),
    });
    if (!result.success) {
      clearPendingAgeTransformDraw();
      setError(result.message ?? t("payCancelled"));
      setBusyMethod(null);
      return;
    }
    if (result.redirected) return;
    grantAgeTransformCredit(result.paymentId ?? "", pack.ageCredits);
    if (pack.counselCredits > 0) grantExtraCounselCredit(result.paymentId ?? "", pack.counselCredits);
    gaEvent("age_transform_purchase", { method, pack: pack.id, amount: pack.price, currency: "KRW" });
    onPaid();
  }

  const packLabel = (id: AgeTransformPackId) =>
    id === "single"
      ? (locale === "ko" ? "나의 미래 모습 보기" : locale === "en" ? "See my future self" : locale === "ja" ? "私の未来の姿を見る" : "看看我的未来模样")
      : (locale === "ko" ? "내모습보기 + 고민 1개, 10번 주고받기" : locale === "en" ? "My other-age self + 1 worry, 10 exchanges" : locale === "ja" ? "自分の姿＋悩み1つ、10回やり取り" : "我的模样＋1个烦恼，交流10次");
  const freeRegenIncluded = locale === "ko" ? "1회 무료 재생성 포함 · 같은 나이대 인연 얼굴 재생성도 함께 해드려요"
    : locale === "en" ? "Includes 1 free redo · same-age match face redraw included"
    : locale === "ja" ? "無料再生成1回分込み · 同年代の運命の顔の再生成も一緒に行います"
    : "包含1次免费重新生成 · 同时重绘同年龄段缘分脸";

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 px-4 py-4 backdrop-blur-sm"
      role="dialog" aria-modal="true" aria-label={packLabel(pack.id)}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass-strong max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto p-5 fade-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="label-eyebrow">MY SELF</span>
            <h3 className="section-title mt-1.5 text-[19px]">{packLabel(pack.id)}</h3>
            <p className="mt-1 text-[11px] font-bold text-gold-soft/90">{t("counselPayDesc")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("close")}
            className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70">✕</button>
        </div>
        <p className="mt-3 rounded-2xl border border-violet-300/40 bg-violet-500/15 px-3.5 py-2.5 text-center text-[12px] font-extrabold text-violet-100">
          ✦ {freeRegenIncluded}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="age transform pack">
          {AGE_TRANSFORM_PACKS.map((option) => {
            const active = packId === option.id;
            return (
              <button key={option.id} type="button" aria-pressed={active} onClick={() => setPackId(option.id)}
                className={`rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${active ? "border-gold/70 bg-gold/15" : "border-white/12 bg-white/5"}`}>
                <p className="text-[12px] font-extrabold leading-snug text-white">
                  {packLabel(option.id)}
                  {option.id === "bundle" ? (
                    <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[9px] font-extrabold text-[#1a1025]">{t("recommended")}</span>
                  ) : null}
                </p>
                <p className="mt-1 text-[16px] font-extrabold text-gold-soft">{option.priceLabel}</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/50">
                  {option.id === "single"
                    ? (locale === "ko" ? "20~70대 내 모습 1장 + 같은 나이대 인연 얼굴 재생성" : locale === "en" ? "One self image in your 20s–70s + same-age match redraw" : locale === "ja" ? "20〜70代の自分の姿1枚＋同年代の運命の顔再生成" : "20到70多岁的模样1张＋同年龄段缘分脸重绘")
                    : (locale === "ko" ? "따로 사면 9,800원 · 묶으면 8,900원" : locale === "en" ? "9,800 KRW separately · 8,900 bundled" : locale === "ja" ? "別々で9,800ウォン・セット8,900ウォン" : "单买9,800韩元·套装8,900韩元")}
                </p>
              </button>
            );
          })}
        </div>
        {error ? (
          <p role="alert" className="mt-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-3 text-[11.5px] text-rose-100">{error}</p>
        ) : null}
        <div className="mt-4 space-y-2">
          {methods.includes("kakaopay") ? (
            <button type="button" onClick={() => handlePay("kakaopay")} disabled={busyMethod !== null}
              className="flex w-full items-center justify-center rounded-2xl bg-[#FEE500] px-4 py-3.5 text-[13.5px] font-extrabold text-[#191600] transition active:scale-[0.98] disabled:opacity-60">
              {busyMethod === "kakaopay" ? t("openingKakao") : `💛 ${PAYMENT_METHOD_LABELS.kakaopay} ${t("payWith")} · ${pack.priceLabel}`}
            </button>
          ) : null}
          {methods.includes("tosspay") ? (
            <button type="button" onClick={() => handlePay("tosspay")} disabled={busyMethod !== null}
              className="flex w-full items-center justify-center rounded-2xl bg-[#3182F6] px-4 py-3.5 text-[13.5px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-60">
              {busyMethod === "tosspay" ? t("openingToss") : `💙 ${PAYMENT_METHOD_LABELS.tosspay} ${t("payWith")} · ${pack.priceLabel}`}
            </button>
          ) : null}
          {methods.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-[12px] text-white/60">{t("errPayMethod")}</p>
          ) : null}
        </div>
        <p className="mt-3 text-center text-[10.5px] leading-relaxed text-white/45">
          {t("agreePrefix")}
          <Link href={SITE_CONFIG.links.terms} className="underline decoration-white/30 underline-offset-2">{t("terms")}</Link>{" "}
          {t("andWord")}
          <Link href={SITE_CONFIG.links.refund} className="underline decoration-white/30 underline-offset-2">{t("refundFull")}</Link>
          {t("agreeSuffix")}
        </p>
        <button type="button" onClick={onClose} className="btn-ghost mt-3 w-full">{t("close")}</button>
      </div>
    </div>
  );
}

export function PowerSummary({ result, photo, beautyMode }: { result: AnalysisResult; photo: string | null; beautyMode: BeautyMode }) {
  const { t, locale } = useLocale();
  const [zoomKey, setZoomKey] = useState<string | null>(null);
  const wealthScore = clampScore(result.fortunes?.wealth?.score, result.score ?? 70);
  const loveScore = clampScore(result.fortunes?.love?.score, result.score ?? 70);
  const achieveScore = clampScore(result.fortunes?.career?.score, result.score ?? 70);
  const lottoScore = clampScore(Math.round(((result.fortunes?.wealth?.score ?? 70) + (result.fortunes?.overall?.score ?? result.score ?? 70)) / 2), result.score ?? 70);

  // 카드 문구 개인화: 결론은 구간 템플릿(결론 먼저 원칙 유지), 좋은 점·제목은
  // AI가 이 사람 얼굴 특징을 근거로 쓴 조언으로 교체해 사람마다 다르게 보이게 한다.
  const FALLBACK_ADVICE = "서두르지 않고 자신의 리듬을 지킬 때 좋은 흐름이 이어집니다.";
  const personalize = (
    copy: CardCopy,
    fortune: { headline?: string; advice?: string } | undefined,
  ): CardCopy => {
    const advice = fortune?.advice?.trim();
    const headline = fortune?.headline?.trim();
    return {
      ...copy,
      good: advice && advice !== FALLBACK_ADVICE ? advice : copy.good,
      headline:
        headline && !/의 흐름$/.test(headline) && headline.length >= 6
          ? headline
          : copy.headline,
    };
  };

  const cards = [
    {
      key: "money" as const,
      emoji: "💰",
      label: t("money"),
      score: wealthScore,
      copy: personalize(localizedCopy("money", wealthScore, locale), result.fortunes?.wealth),
      timing: localizedTiming("money", locale, result.timeline),
      accent: "border-gold/55 bg-linear-to-br from-gold/18 via-amber-500/10 to-transparent",
      scoreClass: "text-gold-soft",
    },
    {
      key: "love" as const,
      emoji: "💘",
      label: t("love"),
      score: loveScore,
      copy: personalize(localizedCopy("love", loveScore, locale, result.animal?.displayName ?? result.animal?.name), result.fortunes?.love),
      timing: localizedTiming("love", locale, result.timeline),
      accent: "border-pink-400/45 bg-linear-to-br from-pink-500/16 via-violet-500/10 to-transparent",
      scoreClass: "text-pink-200",
    },
    {
      key: "achieve" as const,
      emoji: "🏆",
      label: t("achieve"),
      score: achieveScore,
      copy: personalize(localizedCopy("achieve", achieveScore, locale), result.fortunes?.career),
      timing: localizedTiming("achieve", locale, result.timeline),
      accent: "border-emerald-400/45 bg-linear-to-br from-emerald-500/16 via-teal-500/10 to-transparent",
      scoreClass: "text-emerald-200",
    },
    {
      key: "lotto" as const,
      emoji: "🎰",
      label: t("lotto"),
      score: lottoScore,
      copy: localizedCopy("lotto", lottoScore, locale),
      timing: localizedTiming("lotto", locale, result.timeline),
      accent: "border-yellow-400/45 bg-linear-to-br from-yellow-500/16 via-orange-500/10 to-transparent",
      scoreClass: "text-yellow-200",
    },
  ];

  const renderCard = (card: (typeof cards)[number], large: boolean) => (
    <article
      key={card.key}
      onClick={large ? undefined : () => setZoomKey(card.key)}
      className={`${large ? "w-[min(92vw,560px)] p-6" : "cursor-zoom-in p-3.5"} rounded-2xl border shadow-[0_14px_40px_-22px_rgba(0,0,0,0.9)] ${card.accent} ${large ? "bg-[#17122b]" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className={`${large ? "text-[16px]" : "text-[11px]"} font-extrabold tracking-wide text-white/70`}>
          <span aria-hidden="true">{card.emoji} </span>
          {card.label}
        </p>
        <p className="shrink-0 text-right leading-none">
          <span className={`${large ? "text-[34px]" : "text-[22px]"} font-black ${card.scoreClass}`}>{card.score}{t("points")}</span>
          <span className={`block mt-1 ${large ? "text-[13px]" : "text-[9.5px]"} font-extrabold text-white/55`}>
            {t(gradeKey(card.score))}
          </span>
        </p>
      </div>
      <p className={`mt-2 rounded-xl bg-white/12 ${large ? "px-4 py-3.5 text-[19px]" : "px-2.5 py-2 text-[12.5px]"} font-extrabold leading-snug text-white`}>
        {t("conclusion")}: {card.copy.conclusion}
      </p>
      <h2 className={`mt-2 ${large ? "text-[22px]" : "text-[14px]"} font-extrabold leading-snug text-white/90`}>
        {card.copy.headline}
      </h2>
      <p className={`mt-2 ${large ? "text-[17px]" : "text-[11.5px]"} leading-relaxed text-white/72`}>
        <span className="font-extrabold text-white/90">{t("good")} </span>
        {card.copy.good}
      </p>
      <p className={`mt-1.5 ${large ? "text-[17px]" : "text-[11.5px]"} leading-relaxed text-white/72`}>
        <span className="font-extrabold text-white/90">{t("caution")} </span>
        {card.copy.caution}
      </p>
      <p className={`mt-2 rounded-xl border border-white/10 bg-black/20 ${large ? "px-4 py-3 text-[16px]" : "px-2.5 py-2 text-[11px]"} font-bold leading-relaxed text-white/82`}>
        ⏰ {card.timing}
      </p>
    </article>
  );
  const zoomCard = cards.find((c) => c.key === zoomKey);

  return (
    <section aria-label="summary" className="mt-3 fade-up">
      <div className="grid grid-cols-2 gap-2.5">
        {cards.map((card) => renderCard(card, false))}
      </div>
      {zoomCard ? (
        <ZoomLightbox label={zoomCard.label} onClose={() => setZoomKey(null)}>
          {renderCard(zoomCard, true)}
        </ZoomLightbox>
      ) : null}
      <SoulmateFace result={result} loveScore={loveScore} photo={photo} beautyMode={beautyMode} />
      <p className="mt-2 text-center text-[10px] text-white/35">
        {t("funNote")}
      </p>
    </section>
  );
}
