export type Gender = "female" | "male" | "unspecified";
export type CalendarType = "solar" | "lunar";
export type FocusId = "wealth" | "love" | "career" | "overall";
export type FeaturePart = "eyes" | "noseMouth" | "jawBalance";
export type FortuneKey = "wealth" | "love" | "career" | "yearly" | "overall";

export interface AnalyzeRequest {
  image: string; // data:image/jpeg;base64,...
  name: string;
  gender: Gender;
  birthDate: string; // YYYY-MM-DD
  calendarType: CalendarType;
  isLeapMonth?: boolean;
  birthTime: string | null; // "HH:MM" | null (모름)
  focus: FocusId;
  demo?: boolean;
}

export type ElementKey = "wood" | "fire" | "earth" | "metal" | "water";

export interface SajuSummary {
  /** 음력 입력을 양력으로 변환한 날짜 (입력이 양력이면 그대로) */
  solarDate: string;
  lunarDate: string;
  isLeapMonth: boolean;
  zodiac: string;
  pillars: {
    year: string;
    month: string;
    day: string;
    hour: string | null;
  };
  dayMaster: string;
  elements: Record<ElementKey, number>;
  dominantElement: string;
  lackingElements: string[];
  age: number;
  thisYear: { year: number; ganji: string; label: string };
}

export interface FaceFeature {
  part: FeaturePart;
  label: string;
  headline: string;
  description: string;
}

export interface FortuneItem {
  score: number;
  headline: string;
  advice: string;
}

export interface AnalysisResult {
  title: string;
  summary: string;
  score: number;
  animal: { name: string; emoji: string; reason: string };
  energy: string;
  keywords: string[];
  features: FaceFeature[];
  threeZones: {
    upper: number;
    middle: number;
    lower: number;
    comment: string;
  };
  fortunes: Record<FortuneKey, FortuneItem>;
  sajuInsight: string;
  luckyTip: string;
  meta: {
    mode: "live" | "demo";
    model: string | null;
    generatedAt: string;
    notice?: string;
  };
  saju: SajuSummary;
  profile: {
    name: string;
    gender: Gender;
    focus: FocusId;
    birthDate: string;
    calendarType: CalendarType;
    birthTimeKnown: boolean;
  };
}
