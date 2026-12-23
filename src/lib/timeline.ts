import { PREOPEN_FREE_3M } from "@/config/site";
import type { TimelineItem, TimelineKey, TimelineTier } from "./types";

/**
 * 앞으로의 운세 타임라인 공통 규격 — 6개 구간 / 3단 유료 리포트.
 * 유료 상품은 모두 "결제 즉시 1회 제공되는 디지털 운세 리포트"다.
 * (기간형 이용권·장기 선결제 상품이 아니므로 "이용 기간"이나 "구독"으로 표기하지 않는다.)
 * - 1개월: 무료 맛보기 (점수·흐름·행동 팁 전체 공개)
 * - 3개월: 3개월 운세 리포트 (1,900원) — 🌟 프리오픈 감사 이벤트(PREOPEN_FREE_3M=true) 동안 무료 전체 공개
 * - 1년: 1년 운세 리포트 (7,900원, 고민 상담 1회 포함) — 결제 즉시 1회 제공
 * - 3년: 3년 운세 리포트 (19,900원, 고민 상담 3회 포함) — 결제 즉시 1회 제공 · 디지털 콘텐츠
 *
 * 상위 유료 리포트를 결제하면 그 하위 기간의 유료 리포트도 모두 함께 잠금 해제됩니다.
 * (3년 → 1년 + 3개월 / 1년 → 3개월 / 3개월 → 3개월)
 * 판정·해제 규칙은 아래 tiersUnlockedByPurchase·unlockingTierFor 를 사용하세요.
 */
export interface TimelineSpec {
  key: TimelineKey;
  label: string;
  range: string;
  tier: TimelineTier;
  /** 기본 잠금 상태 — false면 항상 전체 공개(1개월) */
  locked: boolean;
  /** 🌟 프리오픈 감사 이벤트(PREOPEN_FREE_3M=true) 동안 무료로 여는 구간 */
  preopenFree?: boolean;
  /** AI 응답에서 이 구간을 찾을 때 허용하는 키 별칭 */
  aliases: string[];
  flowLabels: string[];
  fallbackKeyword: string;
  fallbackHeadline: string;
  fallbackTeaser: string;
  fallbackAdvice: string;
  fallbackDetail: string[];
}

export const TIMELINE_SPEC: TimelineSpec[] = [
  {
    key: "month1",
    label: "1개월",
    range: "지금부터 1개월",
    tier: "free",
    locked: false,
    aliases: ["month1", "1m", "m1", "1month", "1개월", "한달", "1달"],
    flowLabels: ["1주차", "2주차", "3주차", "4주차"],
    fallbackKeyword: "정리의 달",
    fallbackHeadline: "흐름을 정리하고 첫걸음을 떼는 한 달",
    fallbackTeaser: "지금부터 한 달, 무엇에 집중하면 좋을지 구체적으로 알려드려요.",
    fallbackAdvice:
      "작은 습관 하나를 정해 매일 같은 시간에 반복해 보세요. 한 달 뒤 운의 흐름이 한결 부드러워집니다.",
    fallbackDetail: [
      "미뤄둔 일 하나를 골라 이번 주 안에 끝내보세요.",
      "하루 10분, 오늘의 컨디션과 할 일을 짧게 기록해 보세요.",
      "가장 중요한 목표 하나에만 에너지를 집중해 보세요.",
    ],
  },
  {
    key: "month3",
    label: "3개월",
    range: "앞으로 3개월",
    tier: "lite",
    locked: true,
    preopenFree: true,
    aliases: ["month3", "3m", "m3", "3month", "3개월", "석달", "분기"],
    flowLabels: ["1개월 차", "2개월 차", "3개월 차", "그 이후"],
    fallbackKeyword: "안정의 분기",
    fallbackHeadline: "흐름이 자리 잡기 시작하는 3개월",
    fallbackTeaser: "3개월 동안 기운이 어떤 자리로 이어지는지 미리 보여드려요.",
    fallbackAdvice:
      "작은 습관이 자리 잡고 주변과의 흐름이 구체적으로 드러나는 시기예요. 서두르지 않고 꾸준히 이어가 보세요.",
    fallbackDetail: [
      "첫 달에 정한 습관이 두 달째에 몸에 익기 시작해요.",
      "주변과의 약속과 일정을 정리하면 신뢰가 한층 단단해집니다.",
      "한 분기의 끝에서 지금까지의 변화를 돌아보고 다음 계획을 세워보세요.",
    ],
  },
  {
    key: "month6",
    label: "6개월",
    range: "앞으로 6개월",
    tier: "standard",
    locked: true,
    aliases: ["month6", "6m", "m6", "6month", "6개월", "반년"],
    flowLabels: ["1~2개월", "3~4개월", "5개월", "6개월"],
    fallbackKeyword: "작은 결실",
    fallbackHeadline: "흐름이 보이기 시작하는 6개월",
    fallbackTeaser: "6개월 동안 기운이 어떤 계기로 이어지는지 미리 보여드려요.",
    fallbackAdvice:
      "꾸준히 쌓아온 노력이 작은 결실로 보이기 시작하는 시기예요. 서두르지 않고 흐름을 지켜보세요.",
    fallbackDetail: [
      "작게 시작한 일이 꾸준함을 만나 결실로 이어지는 시기예요.",
      "주변과의 신뢰가 가장 큰 자산이 됩니다. 중요한 약속은 꼭 지켜보세요.",
      "새로운 기회는 준비된 사람에게 먼저 찾아옵니다.",
    ],
  },
  {
    key: "year1",
    label: "1년",
    range: "앞으로 1년",
    tier: "gold",
    locked: true,
    aliases: ["year1", "1y", "y1", "1year", "1년", "일년"],
    flowLabels: ["1분기", "2분기", "3분기", "4분기"],
    fallbackKeyword: "방향이 열리는 해",
    fallbackHeadline: "방향이 열리는 한 해",
    fallbackTeaser: "1년 뒤 당신의 자리와 관계, 재물의 흐름이 어디로 향하는지 담았어요.",
    fallbackAdvice:
      "머뭇거렸던 선택을 실행으로 옮기기 좋은 해예요. 배움과 정리에 쓴 시간이 든든한 밑천이 됩니다.",
    fallbackDetail: [
      "올해의 흐름을 타고 일과 관계의 방향이 한 단계 또렷해지는 해예요.",
      "중요한 결정은 상반기에 정리하고 하반기에 실행해 보세요.",
      "새로운 인연과 배움에 마음을 열면 예상치 못한 행운이 찾아옵니다.",
    ],
  },
  {
    key: "year3",
    label: "3년",
    range: "앞으로 3년",
    tier: "premium",
    locked: true,
    aliases: ["year3", "3y", "y3", "3year", "3년", "삼년"],
    flowLabels: ["1년 차", "2년 차", "3년 차", "그 이후"],
    fallbackKeyword: "대운의 전환점",
    fallbackHeadline: "인생의 전환점이 보이는 3년",
    fallbackTeaser: "3년 뒤의 대운 전환점과 일·관계의 큰 변화를 짚어드려요.",
    fallbackAdvice:
      "3년 안에 한 번은 일과 삶의 방향이 크게 바뀌는 대운 전환점이 찾아와요. 그 시기를 미리 준비하면 도약의 발판이 됩니다.",
    fallbackDetail: [
      "3년 안에 한 번은 일과 삶의 방향이 크게 바뀌는 대운 전환점이 찾아와요.",
      "그 전환점을 타고난 강점으로 준비하면 도약의 발판이 됩니다.",
      "중·장기 재물의 그릇이 넓어지고 전문성이 인정받는 시기예요.",
    ],
  },
  {
    key: "year5",
    label: "5년",
    range: "앞으로 5년",
    tier: "premium",
    locked: true,
    aliases: ["year5", "5y", "y5", "5year", "5년", "오년"],
    flowLabels: ["1~2년 차", "3년 차", "4년 차", "5년 차"],
    fallbackKeyword: "큰 그림의 완성",
    fallbackHeadline: "큰 그림이 완성되는 5년",
    fallbackTeaser: "5년 뒤의 삶의 그릇과 가장 빛나는 자리를 미리 내다봐요.",
    fallbackAdvice:
      "5년 뒤의 모습은 지금 쌓아가는 선택 위에 세워져요. 조용히 쌓아온 힘이 가장 큰 자산이 되는 시기입니다.",
    fallbackDetail: [
      "5년 뒤 당신은 지금보다 한 단계 넓은 무대에서 결실을 누리고 있어요.",
      "가족·관계·일의 균형이 자리 잡으며 주변에서 신뢰받는 존재가 됩니다.",
      "지금의 선택이 5년 뒤의 삶을 만듭니다. 큰 그림을 천천히 그려보세요.",
    ],
  },
];

/**
 * 이 구간이 지금 잠겨 있는지 계산합니다.
 * 🌟 프리오픈 감사 이벤트(PREOPEN_FREE_3M=true) 동안에는 preopenFree 구간(3개월)이
 * 무료로 풀립니다. 결제 정식 오픈 시 플래그 한 줄만 false로 바꾸면 다시 잠깁니다.
 */
export function isTimelineLocked(spec: TimelineSpec): boolean {
  if (!spec.locked) return false;
  if (spec.preopenFree && PREOPEN_FREE_3M) return false;
  return true;
}

export interface TimelineTierInfo {
  name: string;
  priceLabel: string;
  /** 결제 금액(원) — 0이면 무료 */
  price: number;
  summary: string;
  /** 포트원 결제창 주문명 (유료 상품만) */
  orderName: string;
  /** 디지털 콘텐츠 고지 */
  digitalNotice?: string;
  /** 상위 결제 시 함께 열리는 하위 기간 리포트 안내 (하위 상품 포함 상품에만) */
  includesNote?: string;
}

export const TIMELINE_TIERS: Record<TimelineTier, TimelineTierInfo> = {
  free: {
    name: "무료 공개",
    priceLabel: "무료",
    price: 0,
    summary: "지금부터 1개월 운세 흐름 전체",
    orderName: "",
  },
  lite: {
    name: "3개월 운세 리포트",
    priceLabel: "1,900원",
    price: 1900,
    summary: "앞으로 3개월 운세 리포트 · 결제 즉시 1회 제공",
    orderName: "관상랩 3개월 운세 리포트 (디지털 콘텐츠)",
    digitalNotice: "결제 즉시 1회 제공 · 디지털 콘텐츠",
  },
  standard: {
    name: "6개월 운세 리포트",
    priceLabel: "3,900원",
    price: 3900,
    summary: "앞으로 6개월 운세 리포트 · 3개월 리포트 포함 · 결제 즉시 1회 제공",
    orderName: "관상랩 6개월 운세 리포트 (디지털 콘텐츠)",
    digitalNotice: "결제 즉시 1회 제공 · 디지털 콘텐츠",
    includesNote: "6개월 결제 시 3개월 리포트 포함",
  },
  gold: {
    name: "1년 운세 리포트",
    priceLabel: "7,900원",
    price: 7900,
    summary: "앞으로 1년 운세 리포트 · 3개월 리포트·고민 상담 1회 포함 · 결제 즉시 1회 제공",
    orderName: "관상랩 1년 운세 리포트 (디지털 콘텐츠)",
    digitalNotice: "결제 즉시 1회 제공 · 디지털 콘텐츠",
    includesNote: "1년 결제 시 3개월 리포트·고민 상담 1회 포함",
  },
  premium: {
    name: "3년 운세 리포트",
    priceLabel: "19,900원",
    price: 19900,
    summary:
      "앞으로 3년 운세 리포트 · 1년·3개월 리포트·고민 상담 3회 모두 포함 · 결제 즉시 1회 제공 · 디지털 콘텐츠",
    orderName: "관상랩 3년 운세 리포트 (디지털 콘텐츠)",
    digitalNotice: "결제 즉시 1회 제공 · 디지털 콘텐츠",
    includesNote: "3년 결제 시 1년·3개월 리포트·고민 상담 3회 모두 포함",
  },
};

/** 유료 리포트 정렬 순서 — 3단 (3개월 1,900원 → 1년 7,900원 → 3년 19,900원) */
export const PAID_TIER_ORDER = ["lite", "gold", "premium"] as const;

export type PaidTier = (typeof PAID_TIER_ORDER)[number];

export function isPaidTier(value: string): value is PaidTier {
  return (PAID_TIER_ORDER as readonly string[]).includes(value);
}

/** 유료 팩 하나에 포함된 기간 라벨 목록 (예: lite → ["3개월"]) */
export function timelineLabelsForTier(tier: TimelineTier): string[] {
  // premium(3년) 상품 표기는 3년만 — 5년 구간은 판매·표시하지 않습니다.
  return TIMELINE_SPEC.filter(
    (spec) => spec.tier === tier && spec.key !== "year5",
  ).map((spec) => spec.label);
}

/* ------------------------------------------------------------------ */
/* 상위 결제 → 하위 기간 리포트 자동 해금 규칙                            */
/* ------------------------------------------------------------------ */

/** 가격 오름차순 순번 (lite 0 → gold 1 → premium 2) */
export function tierRank(tier: PaidTier): number {
  return PAID_TIER_ORDER.indexOf(tier);
}

/**
 * 상위 상품 `ownedTier` 결제로 함께 잠금 해제되는 티어 목록 (자기 자신 포함).
 * 예: gold(1년) → ["lite", "gold"] (3개월·1년)
 */
export function tiersUnlockedByPurchase(ownedTier: PaidTier): PaidTier[] {
  return PAID_TIER_ORDER.slice(0, tierRank(ownedTier) + 1);
}

/** `ownedTier` 결제로 `tier` 가 잠금 해제되는지 (같은 상품 또는 상위 상품이면 true) */
export function tierIsUnlockedBy(tier: PaidTier, ownedTier: PaidTier): boolean {
  return tierRank(ownedTier) >= tierRank(tier);
}

/**
 * 보유한 결제 티어 중 `tier` 를 잠금 해제해 주는 가장 상위 티어를 반환합니다.
 * (직접 결제한 티어가 있으면 그 티어, 없으면 그보다 높은 티어 중 가장 높은 것 — 없으면 null)
 */
export function unlockingTierFor(
  tier: PaidTier,
  ownedTiers: Iterable<PaidTier>,
): PaidTier | null {
  let best: PaidTier | null = null;
  for (const owned of ownedTiers) {
    if (!tierIsUnlockedBy(tier, owned)) continue;
    if (best === null || tierRank(owned) > tierRank(best)) best = owned;
  }
  return best;
}

/** `ownedTier` 결제에 함께 포함되는 하위 기간 라벨 — 긴 기간부터 (예: premium → ["1년", "3개월"]) */
export function includedPeriodLabels(ownedTier: PaidTier): string[] {
  return tiersUnlockedByPurchase(ownedTier)
    .filter((t) => t !== ownedTier)
    .reverse()
    .flatMap((t) => timelineLabelsForTier(t));
}

export interface TimelineFallback {
  /** 전체 운세 지수 — AI가 점수를 빠뜨렸을 때 구간별 기본값의 기준 */
  score?: number;
  /** 한 줄 기운 (예: "맑은 물의 기운") */
  energy?: string;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function clampScore(v: number, min = 40, max = 98): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function asString(v: unknown, fallback: string, max = 400): string {
  if (typeof v === "string" && v.trim()) return v.trim().slice(0, max);
  if (typeof v === "number" && Number.isFinite(v)) return String(v).slice(0, max);
  return fallback;
}

function asScore(v: unknown, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return clampScore(fallback);
  return clampScore(n);
}

function asStringArray(v: unknown, fallback: string[], maxItems = 4): string[] {
  if (!Array.isArray(v)) return fallback;
  const arr = v
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .map((x) => x.trim().slice(0, 160))
    .slice(0, maxItems);
  return arr.length > 0 ? arr : fallback;
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[\s_\-]/g, "");
}

/** AI 응답의 timeline(배열 또는 객체)을 [{ keys, value }] 목록으로 펼칩니다. */
function toEntries(raw: unknown): Array<{ keys: string[]; value: Record<string, unknown> }> {
  if (Array.isArray(raw)) {
    return raw.map((item, index) => ({
      keys: isRecord(item)
        ? [
            ...(typeof item.key === "string" ? [item.key] : []),
            ...(typeof item.period === "string" ? [item.period] : []),
            ...(typeof item.label === "string" ? [item.label] : []),
            String(index),
          ]
        : [String(index)],
      value: isRecord(item) ? item : {},
    }));
  }
  if (isRecord(raw)) {
    if (Array.isArray(raw.items)) return toEntries(raw.items);
    if (Array.isArray(raw.timeline)) return toEntries(raw.timeline);
    if (isRecord(raw.timeline)) return toEntries(raw.timeline);
    return Object.entries(raw).map(([key, value]) => ({
      keys: [key],
      value: isRecord(value) ? value : {},
    }));
  }
  return [];
}

const FLOW_OFFSETS: number[][] = [
  [-5, -1, 2, 4],
  [-4, -1, 1, 4],
  [-3, 0, 2, 5],
  [-2, 1, 4, 6],
  [-1, 2, 5, 8],
  [0, 3, 6, 9],
];

function defaultFlow(score: number, index: number): number[] {
  const offsets = FLOW_OFFSETS[index] ?? FLOW_OFFSETS[0];
  return offsets.map((offset) => clampScore(score + offset, 45, 98));
}

function normalizeFlow(v: unknown, score: number, index: number): number[] {
  const fallback = defaultFlow(score, index);
  if (!Array.isArray(v)) return fallback;
  const nums = v
    .map((x) => {
      const n = typeof x === "number" ? x : typeof x === "string" ? Number(x) : NaN;
      return Number.isFinite(n) ? clampScore(n, 30, 99) : null;
    })
    .filter((x): x is number => x !== null)
    .slice(0, 4);
  if (nums.length === 0) return fallback;
  while (nums.length < 4) nums.push(nums[nums.length - 1]);
  return nums;
}

/**
 * 어떤 형태의 AI 응답이 와도 항상 1개월·3개월·6개월·1년·3년·5년 6개 구간을
 * 안전하게 만들어 돌려줍니다. (누락·범위 초과·타입 오류 보정)
 */
export function normalizeTimeline(raw: unknown, fallback: TimelineFallback = {}): TimelineItem[] {
  const baseScore = clampScore(fallback.score ?? 82, 55, 97);
  const energy = fallback.energy?.trim();
  const entries = toEntries(raw);
  const useIndexFallback = entries.length === TIMELINE_SPEC.length;
  const baseScoreOffsets = [0, -1, 0, 1, 2, 3];

  return TIMELINE_SPEC.map((spec, index) => {
    const tokens = new Set([spec.key, spec.label, ...spec.aliases].map(normalizeToken));
    const matched =
      entries.find((entry) => entry.keys.some((k) => tokens.has(normalizeToken(k)))) ??
      (useIndexFallback ? entries[index] : undefined);
    const c = matched?.value ?? {};

    const score = asScore(c.score, clampScore(baseScore + baseScoreOffsets[index], 55, 97));
    const keyword = asString(c.keyword, spec.fallbackKeyword, 24);
    const headline = asString(c.headline, spec.fallbackHeadline, 70);
    const fallbackTeaser =
      index === 0 && energy
        ? `${energy}을 살려 이번 달에 무엇을 해야 하는지 구체적으로 안내해요.`
        : spec.fallbackTeaser;
    const teaser = asString(c.teaser, fallbackTeaser, 220);
    const advice = asString(c.advice, spec.fallbackAdvice, 340);
    const detail = asStringArray(
      c.detail ?? c.tips ?? c.points ?? c.items,
      spec.fallbackDetail,
      4,
    );
    const flow = normalizeFlow(c.flow ?? c.trend ?? c.scores, score, index);

    return {
      key: spec.key,
      label: spec.label,
      range: spec.range,
      tier: spec.tier,
      locked: isTimelineLocked(spec),
      preopenFree: Boolean(spec.preopenFree && PREOPEN_FREE_3M),
      score,
      keyword,
      headline,
      teaser,
      advice,
      detail,
      flow,
    };
  });
}

/** 기간 라벨을 짧게 붙일 때 쓰는 도우미 (예: 1개월 → "앞으로 1개월") */
export function timelineRangeLabel(key: TimelineKey): string {
  return TIMELINE_SPEC.find((spec) => spec.key === key)?.range ?? "";
}
