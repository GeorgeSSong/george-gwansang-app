"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Locale = "ko" | "en" | "ja" | "zh";
export const LOCALES: Array<{ id: Locale; label: string }> = [
  { id: "ko", label: "한국어" },
  { id: "en", label: "English" },
  { id: "ja", label: "日本語" },
  { id: "zh", label: "中文" },
];
export const LOCALE_STORAGE_KEY = "gwansang-locale";
export function isLocale(v: unknown): v is Locale {
  return v === "ko" || v === "en" || v === "ja" || v === "zh";
}
export function storedLocale(): Locale {
  if (typeof window === "undefined") return "ko";
  const v = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  return isLocale(v) ? v : "ko";
}

/** AI 응답 언어 지시문 */
export const LOCALE_AI_NAME: Record<Locale, string> = {
  ko: "한국어",
  en: "English",
  ja: "日本語",
  zh: "简体中文",
};

const dict = {
  ko: {
    homeEyebrow: "AI 관상 × 사주", homeTitle1: "셀카 한 장으로", homeTitle2: "내 얼굴 운세 보기",
    chipAnimal: "🐾 동물상", chipTitle: "✦ 한 줄 관상", chipFortune: "🧭 3개월 운세",
    homeCta: "✦ 셀카 찍고 무료로 보기", homeFree: "🌟 프리오픈 · 3개월 운세 전원 무료 · 가입 없음",
    homeNoSignup: "가입 없음 · 사진은 분석 직후 즉시 폐기", homeDemo: "사진 없이 데모로 먼저 보기",
    animal: "동물상", energy: "타고난 기운", expression: "표정", scoreLabel: "관상 조화 지수",
    reportOf: "의 관상 리포트", interest: "관심", facePoints: "이목구비 3대 포인트",
    money: "금전운", love: "이성·인연운", achieve: "성취운 · 시험/합격/사업", conclusion: "결론", good: "좋은 점", caution: "조심할 점",
    soulmate: "💘 나와 어울리는 인연의 얼굴", toMale: "⇄ 남자 얼굴로 전환", toFemale: "⇄ 여자 얼굴로 전환",
    drawing: "어울리는 얼굴을 그리고 있어요…", drawFail: "지금은 얼굴을 그릴 수 없어요. 잠시 뒤 다시 눌러보세요.",
    redraw: "다시 그려보기", virtualFace: "실제 사람이 아닌, 가상의 인연 이미지예요.",
    partnerIs: "궁합 상대는", funNote: "재미로 가볍게 봐주세요. 결정은 언제나 본인 몫이에요.",
    points: "점", gradeGreat: "아주 좋아요", gradeGood: "좋아요", gradeOk: "괜찮아요", gradeMid: "보통이에요", gradeSlow: "천천히 좋아져요",
  },
  en: {
    homeEyebrow: "AI Face Reading × Saju", homeTitle1: "One selfie,", homeTitle2: "your face fortune",
    chipAnimal: "🐾 Animal look-alike", chipTitle: "✦ One-line reading", chipFortune: "🧭 3-month fortune",
    homeCta: "✦ Take a selfie — free", homeFree: "🌟 Pre-open · 3-month fortune free for everyone · No sign-up",
    homeNoSignup: "No sign-up · Photo deleted right after analysis", homeDemo: "Try the demo without a photo",
    animal: "Animal look-alike", energy: "Innate energy", expression: "Expression", scoreLabel: "Harmony score",
    reportOf: "'s face report", interest: "focus", facePoints: "3 key facial points",
    money: "Money luck", love: "Love luck", achieve: "Achievement · Exams/Business", conclusion: "Bottom line", good: "Good", caution: "Watch out",
    soulmate: "💘 A face that matches yours", toMale: "⇄ Switch to a man", toFemale: "⇄ Switch to a woman",
    drawing: "Drawing your match…", drawFail: "Can't draw a face right now. Try again shortly.",
    redraw: "Draw again", virtualFace: "A virtual face, not a real person.",
    partnerIs: "Your match is", funNote: "Just for fun — decisions are always yours.",
    points: " pts", gradeGreat: "Excellent", gradeGood: "Good", gradeOk: "Pretty good", gradeMid: "Average", gradeSlow: "Improving slowly",
  },
  ja: {
    homeEyebrow: "AI 顔相 × 四柱推命", homeTitle1: "自撮り1枚で", homeTitle2: "顔の運勢を見る",
    chipAnimal: "🐾 動物顔", chipTitle: "✦ 一言顔相", chipFortune: "🧭 3か月の運勢",
    homeCta: "✦ 自撮りして無料で見る", homeFree: "🌟 プレオープン · 3か月の運勢 全員無料 · 登録不要",
    homeNoSignup: "登録不要 · 写真は分析後すぐに破棄", homeDemo: "写真なしでデモを見る",
    animal: "動物顔", energy: "生まれ持った気", expression: "表情", scoreLabel: "顔相調和指数",
    reportOf: "の顔相レポート", interest: "関心", facePoints: "顔のパーツ 3ポイント",
    money: "金運", love: "恋愛運", achieve: "成就運 · 試験/合格/事業", conclusion: "結論", good: "良い点", caution: "注意点",
    soulmate: "💘 あなたに合う運命の顔", toMale: "⇄ 男性の顔に切替", toFemale: "⇄ 女性の顔に切替",
    drawing: "合う顔を描いています…", drawFail: "今は顔を描けません。少し待って再試行してください。",
    redraw: "もう一度描く", virtualFace: "実在の人物ではなく、仮想の顔です。",
    partnerIs: "相性の相手は", funNote: "楽しみとして軽く見てください。決めるのはいつも自分です。",
    points: "点", gradeGreat: "とても良い", gradeGood: "良い", gradeOk: "まあまあ良い", gradeMid: "普通", gradeSlow: "ゆっくり良くなる",
  },
  zh: {
    homeEyebrow: "AI 面相 × 四柱", homeTitle1: "一张自拍", homeTitle2: "看你的面相运势",
    chipAnimal: "🐾 动物相", chipTitle: "✦ 一句话面相", chipFortune: "🧭 3个月运势",
    homeCta: "✦ 拍自拍免费查看", homeFree: "🌟 预开放 · 3个月运势全员免费 · 无需注册",
    homeNoSignup: "无需注册 · 照片分析后立即删除", homeDemo: "不拍照先看演示",
    animal: "动物相", energy: "天生气场", expression: "表情", scoreLabel: "面相和谐指数",
    reportOf: "的面相报告", interest: "关注", facePoints: "五官3大要点",
    money: "财运", love: "桃花运", achieve: "成就运 · 考试/合格/事业", conclusion: "结论", good: "优点", caution: "注意",
    soulmate: "💘 与你相配的缘分脸", toMale: "⇄ 切换为男生", toFemale: "⇄ 切换为女生",
    drawing: "正在绘制相配的脸…", drawFail: "现在无法绘制，请稍后再试。",
    redraw: "重新绘制", virtualFace: "这是虚拟形象，不是真人。",
    partnerIs: "相配对象是", funNote: "仅供娱乐，决定永远在你自己。",
    points: "分", gradeGreat: "非常好", gradeGood: "好", gradeOk: "还不错", gradeMid: "一般", gradeSlow: "慢慢变好",
  },
} as const;
export type DictKey = keyof (typeof dict)["ko"];

interface LocaleCtx { locale: Locale; setLocale: (l: Locale) => void; t: (k: DictKey) => string }
const Ctx = createContext<LocaleCtx>({ locale: "ko", setLocale: () => {}, t: (k) => dict.ko[k] });

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("ko");
  useEffect(() => { setLocaleState(storedLocale()); }, []);
  const setLocale = (l: Locale) => {
    setLocaleState(l);
    try { window.localStorage.setItem(LOCALE_STORAGE_KEY, l); } catch {}
    document.documentElement.lang = l === "zh" ? "zh-CN" : l;
  };
  return <Ctx.Provider value={{ locale, setLocale, t: (k) => dict[locale][k] ?? dict.ko[k] }}>{children}</Ctx.Provider>;
}
export function useLocale() { return useContext(Ctx); }

export function LanguageSelector() {
  const { locale, setLocale } = useLocale();
  const short: Record<Locale, string> = { ko: "한", en: "EN", ja: "日", zh: "中" };
  return (
    <div role="group" aria-label="Language" className="flex shrink-0 items-center gap-0.5 rounded-full border border-white/15 bg-white/5 p-0.5">
      {LOCALES.map((l) => (
        <button
          key={l.id}
          type="button"
          aria-label={l.label}
          aria-pressed={locale === l.id}
          onClick={() => setLocale(l.id)}
          className={`min-h-[32px] min-w-[32px] rounded-full px-1.5 text-[11px] font-extrabold ${locale === l.id ? "bg-white text-black" : "text-white/70"}`}
        >
          {short[l.id]}
        </button>
      ))}
    </div>
  );
}
