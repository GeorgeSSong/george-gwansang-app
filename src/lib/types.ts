export type Gender = "female" | "male" | "unspecified";
export type CalendarType = "solar" | "lunar";
export type FocusId = "wealth" | "love" | "career" | "overall";
export type FeaturePart = "eyes" | "noseMouth" | "jawBalance";
export type FortuneKey = "wealth" | "love" | "career" | "yearly" | "overall";
export type TimelineKey = "month1" | "month3" | "month6" | "year1" | "year3" | "year5";
export type TimelineTier = "free" | "lite" | "standard" | "gold" | "premium";

export interface AnalyzeRequest {
  image: string; // data:image/jpeg;base64,...
  /** 비어 있으면 서버에서 기본 호칭("회원님")으로 채웁니다. */
  name: string;
  gender: Gender;
  /** null 이면 사주 없이 관상 단독 분석 (사진만으로 진행) */
  birthDate: string | null; // YYYY-MM-DD
  calendarType: CalendarType;
  isLeapMonth?: boolean;
  birthTime: string | null; // "HH:MM" | null (모름)
  focus: FocusId;
  demo?: boolean;
  locale?: "ko" | "en" | "ja" | "zh";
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

export type FacePartId = "forehead" | "eyes" | "nose" | "cheekbones" | "mouth" | "chin";

export interface FacePartReading {
  part: FacePartId;
  /** 부위명 (예: "코") */
  label: string;
  /** 관상학 전문용어 (예: "재백궁 · 준두") */
  term: string;
  /** 사진에서 관찰한 특징 1문장 */
  trait: string;
  /** 관상 해석 1~2문장 */
  reading: string;
  /** 한 줄 조언 */
  advice: string;
}

export interface FaceReading {
  /** 총평 타입 결론 먼저 (예: "사업할 상이에요") */
  typeTitle: string;
  /** 타입 결론 근거 1~2문장 */
  typeConclusion: string;
  parts: FacePartReading[];
}

export interface FortuneItem {
  score: number;
  headline: string;
  advice: string;
}

export interface TimelineItem {
  key: TimelineKey;
  /** "1개월" · "3개월" · "6개월" · "1년" · "3년" · "5년" */
  label: string;
  /** "지금부터 1개월" 처럼 기간을 풀어 쓴 문구 */
  range: string;
  /** 무료 공개 / 3개월·1년·3년 유료 디지털 운세 리포트 */
  tier: TimelineTier;
  /**
   * 잠금 여부 — false면 점수·흐름 그래프·핵심 조언·행동 팁까지 전체 공개.
   * 1개월은 항상 무료, 3개월은 🌟 프리오픈 감사 이벤트(PREOPEN_FREE_3M=true) 동안 무료 공개.
   */
  locked: boolean;
  /** 프리오픈 감사 이벤트로 무료 개방된 유료 구간인지 (예: 3개월 운세 리포트 1,900원 → 0원) */
  preopenFree?: boolean;
  /** 0~100 운세 지수 */
  score: number;
  /** 한 줄 키워드 (예: "정리의 달") */
  keyword: string;
  /** 한 줄 요약 제목 */
  headline: string;
  /** 잠금 카드에서도 살짝 보여주는 티저 문장 */
  teaser: string;
  /** 핵심 조언 — 무료 공개 구간(1개월·프리오픈 3개월)은 전체 공개, 유료 구간은 잠금 상세 */
  advice: string;
  /** 세부 포인트·행동 팁 — 무료 공개 구간은 3개 공개, 유료 구간은 잠금 상세 */
  detail: string[];
  /** 구간을 4등분한 흐름 점수(0~100). 1개월은 1~4주차 흐름 */
  flow: number[];
}

export interface AnalysisResult {
  title: string;
  summary: string;
  score: number;
  animal: {
    /** 기본 동물상 (예: "수달상") */
    name: string;
    /** 표정 수식어 (예: "해맑은") */
    modifier?: string;
    /** 수식어+동물상 표시 이름 (예: "해맑은 수달상") */
    displayName?: string;
    /** 사진에서 읽은 표정·분위기 한 줄 */
    expression?: string;
    emoji: string;
    reason: string;
  };
  energy: string;
  keywords: string[];
  features: FaceFeature[];
  /** 이목구비별 관상 해석 — 옛 저장 결과에는 없을 수 있음 */
  faceReading?: FaceReading;
  threeZones: {
    upper: number;
    middle: number;
    lower: number;
    comment: string;
  };
  fortunes: Record<FortuneKey, FortuneItem>;
  /** 앞으로의 운세 타임라인 — 항상 1개월·3개월·6개월·1년·3년·5년 6개 구간 */
  timeline: TimelineItem[];
  /** 생년월일을 입력한 경우 사주 × 관상 인사이트, 사진만으로 본 경우 관상 핵심 인사이트 */
  sajuInsight: string;
  luckyTip: string;
  meta: {
    mode: "live" | "demo";
    model: string | null;
    generatedAt: string;
    notice?: string;
  };
  /** 생년월일을 입력하지 않으면 null (관상 단독 리포트) */
  saju: SajuSummary | null;
  profile: {
    /** 표시용 호칭 — 이름을 비워 두면 기본 호칭("회원님") */
    name: string;
    gender: Gender;
    /** 셀카에서 자동 구분한 성별 추정 (입력 성별이 없을 때 인연 얼굴 기본값) */
    detectedGender?: Gender;
    /**
     * 셀카에서 추정한 대략 만 나이 (화면에 표시하지 않음).
     * 유료 인연 얼굴 나이 매칭용이며, 사주 생년월일이 있으면
     * 정확한 만 나이(saju.age)가 이 값보다 우선한다.
     */
    estimatedAge?: number | null;
    focus: FocusId;
    /** 생년월일을 입력하지 않았으면 null */
    birthDate: string | null;
    calendarType: CalendarType;
    birthTimeKnown: boolean;
  };
}
