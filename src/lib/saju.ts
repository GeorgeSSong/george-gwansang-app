import KoreanLunarCalendar from "korean-lunar-calendar";
import { Solar } from "lunar-javascript";
import { ELEMENT_HANJA, ELEMENT_KO, ELEMENT_ORDER } from "./elements";
import type { CalendarType, ElementKey, SajuSummary } from "./types";

export { ELEMENT_HANJA, ELEMENT_KO, ELEMENT_ORDER };

/**
 * 사주 요약 계산 (서버 전용).
 * - 음력 → 양력 변환: korean-lunar-calendar (한국천문연구원 음양력 데이터 기반)
 * - 사주 팔자(년·월·일·시주)와 오행: lunar-javascript (절기 기준)
 */

export class SajuInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SajuInputError";
  }
}

const HANJA_TO_KOREAN: Record<string, string> = {
  // 천간
  甲: "갑", 乙: "을", 丙: "병", 丁: "정", 戊: "무",
  己: "기", 庚: "경", 辛: "신", 壬: "임", 癸: "계",
  // 지지
  子: "자", 丑: "축", 寅: "인", 卯: "묘", 辰: "진", 巳: "사",
  午: "오", 未: "미", 申: "신", 酉: "유", 戌: "술", 亥: "해",
};

const STEM_ELEMENT: Record<string, ElementKey> = {
  갑: "wood", 을: "wood", 병: "fire", 정: "fire", 무: "earth",
  기: "earth", 경: "metal", 신: "metal", 임: "water", 계: "water",
};

const STEM_HANJA_ELEMENT: Record<string, ElementKey> = {
  甲: "wood", 乙: "wood", 丙: "fire", 丁: "fire", 戊: "earth",
  己: "earth", 庚: "metal", 辛: "metal", 壬: "water", 癸: "water",
};

const ZODIAC_BY_BRANCH: Record<string, string> = {
  자: "쥐", 축: "소", 인: "호랑이", 묘: "토끼", 진: "용", 사: "뱀",
  오: "말", 미: "양", 신: "원숭이", 유: "닭", 술: "개", 해: "돼지",
};

const WUXING_CHAR_TO_ELEMENT: Record<string, ElementKey> = {
  木: "wood",
  火: "fire",
  土: "earth",
  金: "metal",
  水: "water",
};

export function toKoreanPillar(hanjaPillar: string): string {
  return Array.from(hanjaPillar)
    .map((ch) => HANJA_TO_KOREAN[ch] ?? ch)
    .join("");
}

function parseYmd(value: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function parseTime(value: string): { hour: number; minute: number } {
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (!m) throw new SajuInputError("태어난 시간을 다시 확인해 주세요.");
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new SajuInputError("태어난 시간을 다시 확인해 주세요.");
  }
  return { hour, minute };
}

function kstNow(): { year: number; month: number; day: number } {
  // 서버 타임존과 무관하게 한국 시간(KST, UTC+9) 기준 날짜를 사용
  const k = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return { year: k.getUTCFullYear(), month: k.getUTCMonth() + 1, day: k.getUTCDate() };
}

export interface SajuInput {
  birthDate: string;
  calendarType: CalendarType;
  isLeapMonth?: boolean;
  birthTime: string | null;
}

export function computeSaju(input: SajuInput): SajuSummary {
  const parsed = parseYmd(input.birthDate);
  if (!parsed) {
    throw new SajuInputError("생년월일을 올바르게 입력해 주세요.");
  }
  const today = kstNow();
  if (parsed.year < 1920 || parsed.year > today.year) {
    throw new SajuInputError("생년월일 연도를 확인해 주세요. (1920년 ~ 올해)");
  }

  const calendar = new KoreanLunarCalendar();
  let solarYmd: { year: number; month: number; day: number };

  if (input.calendarType === "lunar") {
    const ok = calendar.setLunarDate(
      parsed.year,
      parsed.month,
      parsed.day,
      Boolean(input.isLeapMonth),
    );
    if (!ok) {
      throw new SajuInputError(
        "선택한 음력 날짜가 달력에 없어요. 날짜와 윤달 여부를 확인해 주세요.",
      );
    }
    const solar = calendar.getSolarCalendar();
    solarYmd = { year: solar.year, month: solar.month, day: solar.day };
  } else {
    const ok = calendar.setSolarDate(parsed.year, parsed.month, parsed.day);
    if (!ok) {
      throw new SajuInputError("달력에 없는 양력 날짜예요. 생년월일을 다시 확인해 주세요.");
    }
    solarYmd = { year: parsed.year, month: parsed.month, day: parsed.day };
  }

  // 미래 날짜 차단 (양력 변환 결과 기준)
  const isFuture =
    solarYmd.year > today.year ||
    (solarYmd.year === today.year &&
      (solarYmd.month > today.month ||
        (solarYmd.month === today.month && solarYmd.day > today.day)));
  if (isFuture) {
    throw new SajuInputError("아직 오지 않은 날짜예요. 생년월일을 다시 확인해 주세요.");
  }

  // 한국 음력 정보
  calendar.setSolarDate(solarYmd.year, solarYmd.month, solarYmd.day);
  const lunarCal = calendar.getLunarCalendar();
  const lunarDate = `음력 ${lunarCal.year}년 ${lunarCal.month}월 ${lunarCal.day}일${
    lunarCal.intercalation ? " (윤달)" : ""
  }`;

  const hasTime = Boolean(input.birthTime);
  const time = input.birthTime ? parseTime(input.birthTime) : { hour: 12, minute: 0 };

  const solar = Solar.fromYmdHms(solarYmd.year, solarYmd.month, solarYmd.day, time.hour, time.minute, 0);
  const eightChar = solar.getLunar().getEightChar();

  // lunar-javascript의 절기 시각은 중국 시간(UTC+8) 벽시계 기준이다.
  // 한국 출생 시각(UTC+9)을 그대로 넣으면 절기 경계 ±1시간 구간에서
  // 년·월주가 1시간 일찍 바뀐다. 년·월주는 출생 시각을 중국 시간으로
  // 환산해 계산하고, 일·시주는 한국 벽시계 그대로 둔다.
  // (1954-03-21~1961-08-09 한국 표준시는 UTC+8:30이었다)
  const birthUtcMs = Date.UTC(solarYmd.year, solarYmd.month - 1, solarYmd.day, time.hour, time.minute);
  const koreaOffsetHours =
    birthUtcMs >= Date.UTC(1954, 2, 21) && birthUtcMs < Date.UTC(1961, 7, 10) ? 8.5 : 9;
  const chinaWall = new Date(birthUtcMs - (koreaOffsetHours - 8) * 60 * 60 * 1000);
  const jieqiEightChar = Solar.fromYmdHms(
    chinaWall.getUTCFullYear(),
    chinaWall.getUTCMonth() + 1,
    chinaWall.getUTCDate(),
    chinaWall.getUTCHours(),
    chinaWall.getUTCMinutes(),
    0,
  )
    .getLunar()
    .getEightChar();

  const yearHanja = jieqiEightChar.getYear();
  const monthHanja = jieqiEightChar.getMonth();
  const dayHanja = eightChar.getDay();
  const hourHanja = hasTime ? eightChar.getTime() : null;

  const yearPillar = toKoreanPillar(yearHanja);
  const monthPillar = toKoreanPillar(monthHanja);
  const dayPillar = toKoreanPillar(dayHanja);
  const hourPillar = hourHanja ? toKoreanPillar(hourHanja) : null;

  // 오행 분포 (천간·지지 8글자, 시간 모름이면 6글자)
  const wuxingStrings = [
    jieqiEightChar.getYearWuXing(),
    jieqiEightChar.getMonthWuXing(),
    eightChar.getDayWuXing(),
    ...(hasTime ? [eightChar.getTimeWuXing()] : []),
  ];
  const elements: Record<ElementKey, number> = {
    wood: 0,
    fire: 0,
    earth: 0,
    metal: 0,
    water: 0,
  };
  for (const pair of wuxingStrings) {
    for (const ch of pair) {
      const el = WUXING_CHAR_TO_ELEMENT[ch];
      if (el) elements[el] += 1;
    }
  }

  const maxCount = Math.max(...ELEMENT_ORDER.map((k) => elements[k]));
  const dominantKey = ELEMENT_ORDER.find((k) => elements[k] === maxCount) ?? "earth";
  const lackingElements = ELEMENT_ORDER.filter((k) => elements[k] === 0).map(
    (k) => ELEMENT_KO[k],
  );

  const dayStemHanja = dayHanja.charAt(0);
  const dayStemKoTmp = HANJA_TO_KOREAN[dayStemHanja] ?? dayStemHanja;
  const dayElementKey = STEM_HANJA_ELEMENT[dayStemHanja] ?? STEM_ELEMENT[dayStemKoTmp] ?? "earth";
  const dayMaster = `${dayStemKoTmp}${ELEMENT_KO[dayElementKey]}(${dayStemHanja}${
    ELEMENT_HANJA[dayElementKey]
  })`;

  const yearBranchKo = yearPillar.charAt(1);
  const zodiac = ZODIAC_BY_BRANCH[yearBranchKo] ?? "용";

  // 만 나이 (양력 생일 기준, KST)
  let age = today.year - solarYmd.year;
  if (
    today.month < solarYmd.month ||
    (today.month === solarYmd.month && today.day < solarYmd.day)
  ) {
    age -= 1;
  }

  // 올해 세운(년주)
  const thisYearSolar = Solar.fromYmdHms(today.year, 7, 1, 12, 0, 0);
  const thisYearGanji = toKoreanPillar(thisYearSolar.getLunar().getYearInGanZhi());

  return {
    solarDate: `${solarYmd.year}-${String(solarYmd.month).padStart(2, "0")}-${String(solarYmd.day).padStart(2, "0")}`,
    lunarDate,
    isLeapMonth: Boolean(lunarCal.intercalation),
    zodiac,
    pillars: {
      year: yearPillar,
      month: monthPillar,
      day: dayPillar,
      hour: hourPillar,
    },
    dayMaster,
    elements,
    dominantElement: ELEMENT_KO[dominantKey],
    lackingElements,
    age: Math.max(age, 0),
    thisYear: {
      year: today.year,
      ganji: thisYearGanji,
      label: `${today.year} ${thisYearGanji}년`,
    },
  };
}

export function describeElements(elements: Record<ElementKey, number>): string {
  return ELEMENT_ORDER.map((k) => `${ELEMENT_KO[k]} ${elements[k]}`).join(" · ");
}
