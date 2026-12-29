import { animalDisplayName, findAnimal } from "./animal";
import { sanitizeAge } from "./soulmate-age";
import { normalizeTimeline } from "./timeline";
import type {
  AnalysisResult,
  FaceFeature,
  FacePartId,
  FaceReading,
  FortuneItem,
  FortuneKey,
} from "./types";

/**
 * OpenAI Vision 응답(JSON)을 앱의 AnalysisResult 형태로 안전하게 정리합니다.
 * 모델이 일부 필드를 빠뜨리거나 범위를 벗어난 값을 줘도 화면이 깨지지 않도록 보정합니다.
 */

const FEATURE_PARTS: Array<{ part: FaceFeature["part"]; label: string }> = [
  { part: "eyes", label: "눈·눈썹" },
  { part: "noseMouth", label: "코·입" },
  { part: "jawBalance", label: "턱선·삼정 균형" },
];

const FORTUNE_KEYS: FortuneKey[] = ["wealth", "love", "career", "yearly", "overall"];

const FORTUNE_LABELS: Record<FortuneKey, string> = {
  wealth: "재물운",
  love: "연애운",
  career: "직장·사업운",
  yearly: "올해 대운",
  overall: "총운",
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asString(v: unknown, fallback: string, max = 400): string {
  if (typeof v === "string" && v.trim()) return v.trim().slice(0, max);
  if (typeof v === "number" && Number.isFinite(v)) return String(v).slice(0, max);
  return fallback;
}

function asScore(v: unknown, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function asStringArray(v: unknown, fallback: string[], maxItems = 5): string[] {
  if (!Array.isArray(v)) return fallback;
  const arr = v
    .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    .map((x) => x.trim().slice(0, 24))
    .slice(0, maxItems);
  return arr.length > 0 ? arr : fallback;
}

/**
 * @param raw OpenAI가 반환한 JSON 객체
 * @param base 사주·프로필·meta 등 서버가 직접 채우는 부분을 제외한 기본 결과
 */
export function normalizeAiAnalysis(
  raw: unknown,
  base: Omit<AnalysisResult, "title" | "summary" | "score" | "animal" | "energy" | "keywords" | "features" | "threeZones" | "fortunes" | "timeline" | "sajuInsight" | "luckyTip">,
): AnalysisResult {
  const obj = isRecord(raw) ? raw : {};

  // features: part 기준 매칭 → 없으면 순서대로
  const rawFeatures = Array.isArray(obj.features) ? obj.features : [];
  const features: FaceFeature[] = FEATURE_PARTS.map(({ part, label }, index) => {
    const matched =
      rawFeatures.find((f) => isRecord(f) && f.part === part) ??
      rawFeatures[index] ??
      {};
    const f = isRecord(matched) ? matched : {};
    return {
      part,
      label: asString(f.label, label, 20),
      headline: asString(f.headline, `${label} 포인트`, 40),
      description: asString(f.description, "관상에서 읽히는 인상 포인트를 정리했어요.", 300),
    };
  });

  // threeZones
  const rawZones = isRecord(obj.threeZones) ? obj.threeZones : {};
  const threeZones = {
    upper: asScore(rawZones.upper, 78),
    middle: asScore(rawZones.middle, 78),
    lower: asScore(rawZones.lower, 78),
    comment: asString(
      rawZones.comment,
      "상정·중정·하정이 고르게 균형을 이루고 있어요.",
      250,
    ),
  };

  // fortunes — 모델이 점수를 빠뜨리면 전부 같은 기본값으로 뭉치지 않게
  // 삼정 점수에서 항목별로 다르게 끌어온다 (재물=중정 코, 연애=하정 입·턱, 직장=상정 이마).
  const zoneAvg = Math.round((threeZones.upper + threeZones.middle + threeZones.lower) / 3);
  const fortuneFallback: Record<FortuneKey, number> = {
    wealth: threeZones.middle,
    love: threeZones.lower,
    career: threeZones.upper,
    yearly: zoneAvg,
    overall: asScore(obj.score, zoneAvg),
  };
  const rawFortunes = isRecord(obj.fortunes) ? obj.fortunes : {};
  const fortunes = FORTUNE_KEYS.reduce(
    (acc, key) => {
      const rf = isRecord(rawFortunes[key]) ? rawFortunes[key] : {};
      acc[key] = {
        score: asScore(rf.score, fortuneFallback[key]),
        headline: asString(rf.headline, `${FORTUNE_LABELS[key]}의 흐름`, 60),
        advice: asString(
          rf.advice,
          "서두르지 않고 자신의 리듬을 지킬 때 좋은 흐름이 이어집니다.",
          300,
        ),
      };
      return acc;
    },
    {} as Record<FortuneKey, FortuneItem>,
  );

  // animal
  const rawAnimal = isRecord(obj.animal)
    ? obj.animal
    : typeof obj.animal === "string"
      ? { name: obj.animal }
      : {};
  const rawName = asString(rawAnimal.name, "고양이상", 24);
  const known = findAnimal(rawName);
  // 수식어가 name 안에 섞여 오면 기본 동물상으로 정리하고 수식어를 분리한다
  const baseName = known ? `${known.base}상` : rawName;
  const modifierFromName =
    known && rawName.replace(/상$/, "").trim() !== known.base
      ? rawName.replace(/상$/, "").replace(known.base, "").trim()
      : "";
  const modifier =
    asString(rawAnimal.modifier, "", 20) || modifierFromName || undefined;
  const animal = {
    name: baseName,
    modifier,
    displayName: animalDisplayName({ name: baseName, modifier }),
    expression: asString(rawAnimal.expression, "", 120) || undefined,
    emoji: asString(rawAnimal.emoji, known?.emoji ?? "🐱", 8),
    reason: asString(
      rawAnimal.reason,
      "동글동글한 눈매와 부드러운 인상이 사람을 편안하게 만드는 포인트예요.",
      200,
    ),
  };

  // faceReading: 이목구비 6부위 — 없으면 undefined (옛 결과는 화면에서 features로 대체)
  const PART_META: Array<{ part: FacePartId; label: string; term: string }> = [
    { part: "forehead", label: "이마", term: "관록궁" },
    { part: "eyes", label: "눈", term: "감찰관" },
    { part: "nose", label: "코", term: "재백궁 · 준두" },
    { part: "cheekbones", label: "광대", term: "관골" },
    { part: "mouth", label: "입·입술", term: "출납관" },
    { part: "chin", label: "턱", term: "지각" },
  ];
  const rawFR = isRecord(obj.faceReading) ? obj.faceReading : null;
  let faceReading: FaceReading | undefined;
  if (rawFR) {
    const rawParts = Array.isArray(rawFR.parts) ? rawFR.parts : [];
    const parts = PART_META.map((meta, i) => {
      const m = rawParts.find((x) => isRecord(x) && x.part === meta.part) ?? rawParts[i] ?? {};
      const r = isRecord(m) ? m : {};
      return {
        part: meta.part,
        label: asString(r.label, meta.label, 20),
        term: asString(r.term, meta.term, 30),
        trait: asString(r.trait, "", 200),
        reading: asString(r.reading, "", 300),
        advice: asString(r.advice, "", 160),
      };
    }).filter((p) => p.trait || p.reading);
    if (parts.length >= 3) {
      faceReading = {
        typeTitle: asString(rawFR.typeTitle, "내 얼굴이 말하는 타입", 40),
        typeConclusion: asString(rawFR.typeConclusion, "", 300),
        parts,
      };
    }
  }

  const energy = asString(obj.energy, "맑은 별빛의 기운", 30);

  // 앞으로의 운세 타임라인 — 항상 1개월·3개월·6개월·1년·3년·5년 6개 구간을 보장
  const timeline = normalizeTimeline(obj.timeline, {
    score: fortunes.overall.score,
    energy,
  });

  const rawGender = typeof obj.detectedGender === "string" ? obj.detectedGender.trim().toLowerCase() : "";
  const detectedGender =
    rawGender === "female" || rawGender === "male" ? rawGender : "unspecified";
  // 셀카 추정 나이 — 인연 얼굴 나이 매칭용(비표시). 전용 판별 호출 값이 있으면 그쪽이 우선.
  const estimatedAge = sanitizeAge(obj.estimatedAge);

  return {
    ...base,
    profile: { ...base.profile, detectedGender, estimatedAge },
    title: asString(obj.title, "빛나는 기운이 흐르는 인상", 40),
    summary: asString(obj.summary, "관상과 사주에서 읽히는 기운을 정리해 드렸어요.", 500),
    score: asScore(obj.score, 82),
    animal,
    energy,
    keywords: asStringArray(obj.keywords, ["직관", "품격", "안정", "성장"], 5),
    features,
    faceReading,
    threeZones,
    fortunes,
    timeline,
    sajuInsight: asString(
      obj.sajuInsight,
      "관상과 기운의 흐름을 함께 보면, 타고난 성향을 살리면서 서두르지 않을 때 좋은 기운이 열립니다.",
      400,
    ),
    luckyTip: asString(
      obj.luckyTip,
      "오늘은 물 한 잔을 천천히 마시며 하루의 우선순위를 정해보세요.",
      160,
    ),
  };
}
