/**
 * 🌟 프리오픈 감사 이벤트 — 결제 정식 오픈 전까지 3개월 운세 리포트(990원)를
 * 전원 무료로 공개합니다. 기본값 true.
 * 결제를 정식 오픈할 때 NEXT_PUBLIC_PREOPEN_FREE_3M=false (또는 서버 PREOPEN_FREE_3M=false)
 * 한 줄만 바꾸면 3개월 구간이 다시 유료 잠금으로 돌아갑니다.
 */
function readEnvBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return !["false", "0", "off", "no"].includes(value.trim().toLowerCase());
}

const PREOPEN_FREE_3M_ENV =
  process.env.NEXT_PUBLIC_PREOPEN_FREE_3M ??
  (typeof window === "undefined" ? process.env.PREOPEN_FREE_3M : undefined);

export const PREOPEN_FREE_3M = readEnvBool(PREOPEN_FREE_3M_ENV, true);

/**
 * 서비스 전역 설정 — 브랜드명·연락처·프리미엄 훅·문구를 한 곳에서 바꿀 수 있습니다.
 * 브랜드명은 .env의 NEXT_PUBLIC_BRAND_NAME 으로도 덮어쓸 수 있어요.
 */
export const SITE_CONFIG = {
  brand: {
    name: process.env.NEXT_PUBLIC_BRAND_NAME ?? "관상랩",
    nameEn: process.env.NEXT_PUBLIC_BRAND_NAME_EN ?? "Gwansang Lab",
    /** 로고·공유 카드에 쓰는 한자 표식 */
    mark: "相",
    tagline: "얼굴 사진 한 장으로 읽는 나의 관상과 사주",
    description:
      "AI가 얼굴 사진 한 장으로 관상(삼정·이목구비·동물상)을 읽고, 생년월일을 입력하면 사주와 결합해 재물운·연애운·올해 대운까지 무료로 풀어드려요.",
  },
  /** 이름을 입력하지 않았을 때 표시하는 기본 호칭 */
  defaultName: "회원님",
  /** 배포 도메인. Vercel 배포 시 NEXT_PUBLIC_SITE_URL 을 설정하세요. (끝에 / 없이) */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  contact: {
    /** 카카오톡 채널 URL 예: https://pf.kakao.com/_xxxxxxxx — 비어 있으면 "준비 중"으로 표시 */
    kakaoChannelUrl: process.env.NEXT_PUBLIC_KAKAO_CHANNEL_URL ?? "",
    kakaoChannelLabel: "카카오톡 채널",
    /** 고객센터 이메일 — 비어 있으면 세일즈뱅크 고객센터 대표 메일 사용 */
    email: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || "help@elf-galaxy-astrology.com",
    hours: "평일 10:00 – 18:00 (KST)",
  },
  /**
   * 사업자 정보 — 포트원 PG 심사 요건에 따라 푸터·이용약관·결제 화면에 상시 표시합니다.
   * (ELF Galaxy site-config.ts 와 동일한 세일즈뱅크 사업자 정보)
   */
  business: {
    tradeName: "세일즈뱅크",
    representative: "송진환",
    businessRegistrationNumber: "495-29-01659",
    mailOrderReportNumber: "2024-수원영통-1401",
    address: "경기도 수원시 영통구 센트럴파크로 60, 6303-1804",
    phone: "0508-4804-6687",
    email: "help@elf-galaxy-astrology.com",
    customerServiceHours: "평일 10:00 ~ 18:00",
  },
  /** 약관·정책 페이지 링크 */
  links: {
    terms: "/terms",
    privacy: "/privacy",
    refund: "/terms#refund",
  },
  /** 🌟 프리오픈 감사 이벤트 — 결제 오픈 전까지 3개월(990원) 운세 전원 무료 */
  preopen: {
    free3m: PREOPEN_FREE_3M,
    badge: "🌟 프리오픈 감사 이벤트",
    banner: "🌟 프리오픈 감사 이벤트 · 결제 오픈 전까지 3개월(990원) 운세 전원 무료",
    shortLine: "프리오픈 기념 3개월(990원) 운세 전원 무료",
    notice: "결제 오픈 전까지 먼저 찾아주신 분들께 3개월 집중 운세까지 무료로 열어드려요",
    originalPrice: "990원",
    freePrice: "0원 (전원 무료)",
  },
  premium: {
    name: "3·5년 대운 심층 리포트 팩",
    priceLabel: "9,900원",
    /** 디지털 콘텐츠 고지 — 카카오페이 위험업종(장기 선결제) 오해를 막기 위한 1회성 리포트 표기 */
    digitalNotice: "결제 즉시 1회 제공 · 디지털 콘텐츠",
    /** 확정 가격표 요약 — 랜딩·안내 문구에 사용 */
    ladderSummary: PREOPEN_FREE_3M
      ? "🌟 프리오픈 감사 이벤트 — 1개월·3개월(990원) 전원 무료 · 6개월 운세 리포트 3,900원 · 1년 운세 리포트 6,900원 · 3·5년 대운 심층 리포트 팩 9,900원"
      : "무료 맛보기 1개월(0원) · 3개월 운세 리포트 990원 · 6개월 운세 리포트 3,900원 · 1년 운세 리포트 6,900원 · 3·5년 대운 심층 리포트 팩 9,900원",
    /** 출시 알림 신청 외부 폼(구글폼 등) URL. 비어 있으면 카카오톡 채널/이메일로 안내 */
    alertFormUrl: process.env.NEXT_PUBLIC_PREMIUM_ALERT_URL ?? "",
    highlights: [
      { title: "3년 · 5년 대운 전환점", desc: "중장기 인생의 큰 흐름과 전환 시기" },
      { title: "관상 40포인트 정밀 해부", desc: "이마·눈썹·눈·코·입·귀·턱선까지 세밀하게" },
      { title: "사주 십신·격국 심층 풀이", desc: "일간·오행·십신 구조를 관상과 교차 분석" },
      { title: "재물·연애 캘린더", desc: "앞으로 3~5년 시기별 흐름과 행운 행동 가이드" },
    ],
  },
  legal: {
    disclaimer:
      "이 서비스는 자기 이해와 즐거움을 위한 오락·참고용 콘텐츠이며, 의학적·법률적·재정적 의사결정의 근거가 아닙니다. 결과는 개인의 노력과 선택에 따라 얼마든지 달라질 수 있어요.",
    photoNotice:
      "업로드된 얼굴 사진은 AI 관상 분석 직후 서버에서 즉시 폐기되며, 어디에도 저장되지 않습니다.",
  },
  demo: {
    notice:
      "지금은 데모 모드로 보여드리고 있어요. 운영 환경에 OPENAI_API_KEY를 설정하면 실제 AI가 사진을 읽어 맞춤 분석을 제공합니다.",
  },
} as const;

export const FOCUS_OPTIONS = [
  { id: "wealth", label: "재물운", emoji: "💰", desc: "돈의 그릇과 재물의 흐름" },
  { id: "love", label: "연애운", emoji: "💘", desc: "인연과 관계의 결" },
  { id: "career", label: "직장·사업운", emoji: "🚀", desc: "일과 성취의 방향" },
  { id: "overall", label: "총운", emoji: "✨", desc: "전체적인 흐름과 균형" },
] as const;

export const GENDER_OPTIONS = [
  { id: "female", label: "여성" },
  { id: "male", label: "남성" },
  { id: "unspecified", label: "선택 안 함" },
] as const;

export function focusLabel(id: string): string {
  return FOCUS_OPTIONS.find((o) => o.id === id)?.label ?? "총운";
}

export function genderLabel(id: string): string {
  return GENDER_OPTIONS.find((o) => o.id === id)?.label ?? "선택 안 함";
}

/** 결과 문구에 붙일 호칭 — "회원님"·"별이님"처럼 '님'을 한 번만 붙입니다. */
export function honorificName(name: string | null | undefined): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return SITE_CONFIG.defaultName;
  return trimmed.endsWith("님") ? trimmed : `${trimmed}님`;
}
