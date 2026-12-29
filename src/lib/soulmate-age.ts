/**
 * 유료 인연 얼굴 나이 매칭.
 *
 * 본인 나이 기준 우선순위:
 * 1) 사주 생년월일로 계산한 정확한 만 나이 (result.saju.age)
 * 2) 셀카 분석 시 추정한 대략 나이 (result.profile.estimatedAge)
 * 3) 둘 다 없으면 30대 초반 기본값
 *
 * 인연 얼굴은 본인과 비슷한 나이대(±5세 안에서 살짝 젊어 보이게)로 그린다.
 * 20대 고정으로 그리면 40대 사용자에게 너무 어리게, 35세·mature 표현은
 * 실제보다 늙게 그려졌던 피드백을 반영한 규칙이다.
 * 예: 본인 44세 → 인연 40세, 본인 42세 → 38세, 본인 28세 → 27세.
 */

export const DEFAULT_MY_AGE = 32;

/** 셀카 추정·사주 나이를 안전한 범위로 정리한다. 유효하지 않으면 null. */
export function sanitizeAge(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;
  if (!Number.isFinite(n)) return null;
  const age = Math.round(n);
  if (age < 15 || age > 85) return null;
  return age;
}

/**
 * 본인 나이 → 인연 얼굴 목표 나이.
 * ±5세 안에서 매력적으로 젊어 보이도록 나이가 많을수록 조금 더 젊게 잡되,
 * 성인 하한 24세, 상한 58세를 지킨다.
 */
export function partnerAgeFor(myAge: unknown): number {
  const mine = sanitizeAge(myAge) ?? DEFAULT_MY_AGE;
  const youngerBy =
    mine < 30 ? 1 : mine < 40 ? 3 : mine < 50 ? 7 : 5;
  return Math.max(24, Math.min(58, mine - youngerBy));
}

/** 영어 나이대 표현 (이미지 프롬프트용). 예: 38 → "late thirties" */
export function ageBracketEn(age: number): string {
  const decade = Math.floor(age / 10) * 10;
  const within = age - decade;
  const part = within <= 2 ? "early" : within <= 6 ? "mid" : "late";
  const names: Record<number, string> = {
    20: "twenties",
    30: "thirties",
    40: "forties",
    50: "fifties",
    60: "sixties",
    70: "seventies",
  };
  return `${part} ${names[decade] ?? "thirties"}`;
}

/**
 * 나이대별 외모 지시문. 젊어 보이되 실제 나이대로 읽히게 한다.
 * 20대: 싱그러움, 30대: 성숙+젊음, 40대+: 우아하고 관리 잘 된 매력.
 */
export function ageLookEn(age: number, partner: "female" | "male"): string {
  const bracket = ageBracketEn(age);
  const noun = partner === "female" ? "woman" : "man";
  const base = `a Korean ${noun} in ${partner === "female" ? "her" : "his"} ${bracket}, age ${age}, clearly looking about ${age} years old`;
  if (age < 30) {
    return `${base}, fresh youthful adult face, smooth healthy glowing skin with subtle realistic skin texture, bright clear eyes, youthful and vibrant, not a teenager, not older-looking, no wrinkles, no sagging skin`;
  }
  if (age < 35) {
    // 30대: 중반으로 잡으면 40대처럼 늙게 그려져 초반+젊음 지시 강화.
    return `${base}, youthful attractive face that looks about 30 to 32 years old, fresh and vibrant like a well-kept early-thirties adult, firm smooth healthy glowing skin with subtle realistic skin texture, soft youthful facial fullness, bright clear eyes, rich dark glossy hair, absolutely not older than 34, not middle-aged, no wrinkles, no crow's feet, no deep smile lines, no sagging skin, no gray hair`;
  }
  if (age < 43) {
    // 40대 선택(목표 38세): 30대 후반으로 보이게. mature/fine lines 표현 금지.
    return `${base}, youthful attractive well-kept face that looks about 36 to 38 years old, in ${partner === "female" ? "her" : "his"} late thirties, fresh vibrant glow, firm smooth healthy luminous skin with subtle realistic skin texture, soft youthful facial fullness, bright clear eyes, rich dark glossy hair, absolutely not older than 39, not middle-aged-looking, no deep wrinkles, no crow's feet, no deep smile lines, no sagging skin, no age spots, no gray hair, not elderly`;
  }
  if (age < 50) {
    // 50대 선택(목표 45세): 40대 중후반으로 보이게 강하게 고정한다.
    return `a youthful-looking Korean ${noun} around age ${age}, clearly looking about ${age - 1} to ${age + 1} years old and no older, in ${partner === "female" ? "her" : "his"} mid-to-late forties, vibrant and energetic, attractive well-kept face with a fresh youthful glow, firm smooth healthy luminous skin with subtle realistic skin texture, soft youthful facial fullness, bright clear eyes, rich dark glossy hair with no gray, upright posture, looks like a well-kept person in ${partner === "female" ? "her" : "his"} mid-to-late forties, absolutely not older than 47 when age is 45, not in ${partner === "female" ? "her" : "his"} sixties or seventies, not elderly, no deep wrinkles, no crow's feet, no sagging skin, no age spots, no gray or thinning hair`;
  }
  if (age < 60) {
    // 60대 선택(목표 54세): 50대 중반으로 보이게, 우아하고 건강하게.
    return `a youthful-looking Korean ${noun} around age ${age}, clearly looking about ${age - 1} to ${age + 1} years old and no older, in ${partner === "female" ? "her" : "his"} mid fifties, elegant vibrant and energetic, attractive well-kept face with a fresh healthy glow, firm smooth skin with subtle realistic skin texture and only the faintest natural expression lines, bright clear eyes, rich glossy hair with at most a few silver strands, upright posture, looks like a well-kept person in ${partner === "female" ? "her" : "his"} mid fifties, absolutely not older than 56 when age is 54, not in ${partner === "female" ? "her" : "his"} seventies, not elderly or frail, no deep wrinkles, no sagging skin, no age spots, no thinning hair`;
  }
  // 본인 나이 매칭으로 60세 이상이 잡히는 경우(선택 나이대 경로는 54세가 상한).
  return `${base}, elegant healthy vibrant face, natural realistic skin texture with gentle expression lines, bright clear eyes, silver-streaked glossy hair, upright posture, dignified and energetic, not frail, not a caricature of old age`;
}

/** 사용자가 고를 수 있는 인연 나이대 (60대까지) */
export type AgeDecade = 20 | 30 | 40 | 50 | 60;
export const AGE_DECADES: AgeDecade[] = [20, 30, 40, 50, 60];

/** 본인 나이 → 인연 기본 선택 나이대. 미상이면 30대. 70대 이상은 60대로 잡는다. */
export function decadeForAge(myAge: unknown): AgeDecade {
  const mine = sanitizeAge(myAge);
  if (mine === null) return 30;
  if (mine < 30) return 20;
  if (mine < 40) return 30;
  if (mine < 50) return 40;
  if (mine < 60) return 50;
  return 60;
}

/** 나이대 선택값 검증 — 20/30/40/50/60만 허용 */
export function sanitizeAgeDecade(value: unknown): AgeDecade | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return (AGE_DECADES as number[]).includes(n) ? (n as AgeDecade) : null;
}

/**
 * 선택한 나이대 → 인연 목표 나이.
 * 20대 27세·30대 32세 유지, 40대는 30대 후반(38세), 50대는 40대 중후반(45세),
 * 60대는 50대 중반(54세)으로 보이게 잡는다.
 * 중반(36/43/53세)으로 잡으면 그 나이대보다 늙게 그려진다는 피드백 반영.
 */
export function partnerAgeForDecade(decade: AgeDecade): number {
  return { 20: 27, 30: 32, 40: 38, 50: 45, 60: 54 }[decade];
}

/** 내 미래 모습으로 고를 수 있는 본인 나이대 (20~70대 중 현재 나이대 이상만 노출) */
export type SelfAgeDecade = 20 | 30 | 40 | 50 | 60 | 70;
export const SELF_AGE_DECADES: SelfAgeDecade[] = [20, 30, 40, 50, 60, 70];

/** 현재 사진으로 인식한 나이 → 본인 기본 선택 나이대. 미상이면 30대. */
/**
 * 현재 인식 나이대부터 70대까지만 노출한다 (과거 나이대 제거, 2026-12-29).
 * 현재 40대 → 40·50·60·70대, 현재 30대 → 30~70대, 현재 20대 → 20~70대.
 * 나이 미상 기본값은 selfDecadeForAge와 같은 30대.
 */
export function selfAgeDecadesFromAge(myAge: unknown): SelfAgeDecade[] {
  const recognized = selfDecadeForAge(myAge);
  return SELF_AGE_DECADES.filter((d) => d >= recognized);
}

export function selfDecadeForAge(myAge: unknown): SelfAgeDecade {
  const mine = sanitizeAge(myAge);
  if (mine === null) return 30;
  if (mine < 30) return 20;
  if (mine < 40) return 30;
  if (mine < 50) return 40;
  if (mine < 60) return 50;
  if (mine < 70) return 60;
  return 70;
}

/** 본인 나이대 선택값 검증 — 20/30/40/50/60/70만 허용 */
export function sanitizeSelfAgeDecade(value: unknown): SelfAgeDecade | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return (SELF_AGE_DECADES as number[]).includes(n) ? (n as SelfAgeDecade) : null;
}

/**
 * 선택한 본인 나이대 → 변환 목표 나이.
 * 피드백(2026-12-28): 흰머리가 늙어 보이는 주범이라 20~60대는
 * 흰머리·회색머리를 완전히 금지하고 원본 머리색을 유지한다.
 * 50대까지는 괜찮아졌으나 60대가 50대보다 젊어 보이고 70대가
 * 80대처럼 보인다는 피드백으로, 60대 목표를 48→46세(50대 42세보다
 * 살짝 위), 70대 목표를 55→52세로 재조정하고 흰머리는 전 구간 금지한다.
 * 이후 50대가 너무 늙고 본인처럼 안 보여 42→38세로 낮추고, 70대가 60대와 비슷하거나 더 젊어 보여 48→50세로 올려 순서를 보장한다. 50대까지 흰머리 최대한 금지, 전용 모델은 프롬프트 옵션이 없어 50대 목표를 38→36세로 낮춰 흰머리를 줄인다. 40대 35세와 50대 36세는 차이가 없어 50대를 44세로 올려 약간 나이들어 보이게 한다(흰머리 억제 유지). 전용 age-modify 모델에서는 60대 46세·70대 47세가 이마 주름만 살짝 추가된 수준으로 너무 약해 60대 58세·70대 68세로 올린다. 이후 50대 44세는 40대와 거의 비슷하고 60대 58세는 갑자기 80대처럼, 70대 68세가 오히려 60대에 맞다는 피드백으로 50대 48·60대 52·70대 60세로 간격을 고르게 재조정한다. 이후 50대가 40대와 거의 똑같고 60·70대가 바뀐 것처럼 보인다는 피드백으로 50대 52·60대 50·70대 58세로 재조정한다. 이후 50대 조금 더 늙게, 60·70대가 50대와 크게 차이 없어 나이 안 먹은 사람 같고 머리숱도 까맣게 그대로라는 피드백으로 50대 55·60대 58·70대 65세로 올린다. 이후 60대가 너무 젊어 50대와 거의 비슷하고 70대는 80대처럼 너무 늙어 보인다는 피드백으로 60대 62·70대 60세로 재조정한다(70대는 모델이 과하게 늙히는 경향 보정). 목표는 20대 24·30대 30·40대 35·50대 57·60대 60·70대 64세이며 (2026-12-29: 60대가 80대처럼, 70대가 60대처럼 보여 60·70대 목표 64/60을 서로 교체, 다른 나이대 무변경, 검사·자동 재생성 없음)
 * 피부 주름·검버섯·처짐은 강하게 금지한다.
 */
export function selfAgeForDecade(decade: SelfAgeDecade, currentAge?: number | null): number {
  // 2026-12-29 단계감 수정: 고정 목표표(27/32/34/45/54/63세)는 현재 46세인
  // 사용자에게 50대 목표 45세로 "1년 젊게" 지시돼 50대가 안 늙어 보였다.
  // 목표는 인식한 현재 나이 기준으로 선택 나이대의 중간(decade+5)으로 이동하되,
  // 과거 나이대는 제거됐다. 현재 나이대보다 위를 고르면 최소 현재+4세를
  // 보장해 방향이 뒤집히지 않게 한다. 현재 나이대 이하를 고르면 현재 나이
  // 그대로 (UI에서는 필터 셀카를 무료로 보여주고, 서버는 과거를 거부한다).
  const current = sanitizeAge(currentAge);
  if (current === null) return decade + 5;
  const currentDecade = Math.floor(current / 10) * 10;
  if (decade <= currentDecade) return current;
  const target = Math.max(decade + 5, current + 4);
  return Math.max(22, Math.min(78, target));
}

/** 본인 나이대 → 함께 그릴 인연 나이대 (인연은 60대까지) */
export function partnerDecadeForSelfDecade(decade: SelfAgeDecade): AgeDecade {
  return decade === 70 ? 60 : decade;
}
