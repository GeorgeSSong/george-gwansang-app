import type { AnalysisResult } from "./types";
import type { Locale } from "./i18n";

/** 결과에서 번역 대상 텍스트를 순서대로 수집/재주입 */
function collect(r: AnalysisResult): string[] {
  const texts: string[] = [
    r.title, r.summary, r.animal.reason, r.animal.expression ?? "", r.energy,
    ...r.keywords,
    ...r.features.flatMap((f) => [f.label, f.headline, f.description]),
    r.threeZones.comment,
    ...(["wealth","love","career","yearly","overall"] as const).flatMap((k) => [r.fortunes[k].headline, r.fortunes[k].advice]),
    ...r.timeline.flatMap((i) => [i.keyword, i.headline, i.teaser, i.advice, ...i.detail]),
    r.sajuInsight, r.luckyTip, r.meta.notice ?? "",
    ...(r.faceReading ? [r.faceReading.typeTitle, r.faceReading.typeConclusion,
      ...r.faceReading.parts.flatMap((p) => [p.label, p.term, p.trait, p.reading, p.advice])] : []),
  ];
  return texts;
}

function apply(r: AnalysisResult, texts: string[]): AnalysisResult {
  const next: AnalysisResult = JSON.parse(JSON.stringify(r));
  let i = 0;
  const take = () => texts[i++] ?? "";
  next.title = take(); next.summary = take(); next.animal.reason = take();
  const expr = take(); if (expr) next.animal.expression = expr;
  next.energy = take();
  next.keywords = next.keywords.map(() => take());
  next.features = next.features.map((f) => ({ ...f, label: take(), headline: take(), description: take() }));
  next.threeZones.comment = take();
  (["wealth","love","career","yearly","overall"] as const).forEach((k) => {
    next.fortunes[k].headline = take(); next.fortunes[k].advice = take();
  });
  next.timeline = next.timeline.map((item) => ({
    ...item, keyword: take(), headline: take(), teaser: take(), advice: take(),
    detail: item.detail.map(() => take()),
  }));
  next.sajuInsight = take(); next.luckyTip = take();
  const notice = take(); if (notice) next.meta.notice = notice;
  if (next.faceReading) {
    next.faceReading.typeTitle = take(); next.faceReading.typeConclusion = take();
    next.faceReading.parts = next.faceReading.parts.map((p) => ({
      ...p, label: take(), term: take(), trait: take(), reading: take(), advice: take(),
    }));
  }
  return next;
}

const cache = new Map<string, AnalysisResult>();

/** 결과 원문 언어를 글자 종류로 추정 — 같은 언어면 번역 호출 자체를 생략 */
export function detectLocale(r: AnalysisResult): Locale {
  const sample = `${r.title} ${r.summary}`;
  if (/[가-힣]/.test(sample)) return "ko";
  if (/[぀-ヿ]/.test(sample)) return "ja";
  if (/[一-鿿]/.test(sample)) return "zh";
  return "en";
}

function cacheKey(r: AnalysisResult, locale: Locale): string {
  return `${locale}:${r.title}:${r.summary.slice(0, 40)}:${r.meta.generatedAt}`;
}

export function hasCachedTranslation(r: AnalysisResult, locale: Locale): boolean {
  if (detectLocale(r) === locale) return true;
  const key = cacheKey(r, locale);
  if (cache.has(key)) return true;
  try { return Boolean(sessionStorage.getItem(`gwansang-tr-${key}`)); } catch { return false; }
}

/** 결과 표시 직후 나머지 언어를 백그라운드로 미리 번역해 전환을 즉시로 만든다 */
export function prefetchTranslations(r: AnalysisResult, current: Locale): void {
  const others = (["ko", "en", "ja", "zh"] as Locale[]).filter((l) => l !== current && !hasCachedTranslation(r, l));
  others.forEach((locale, i) => {
    setTimeout(() => { void translateResult(r, locale).catch(() => {}); }, 400 + i * 500);
  });
}

export async function translateResult(r: AnalysisResult, locale: Locale): Promise<AnalysisResult> {
  if (detectLocale(r) === locale) return r;
  const key = cacheKey(r, locale);
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const stored = sessionStorage.getItem(`gwansang-tr-${key}`);
    if (stored) { const parsed = JSON.parse(stored); cache.set(key, parsed); return parsed; }
  } catch {}
  const texts = collect(r);
  const res = await fetch("/api/translate", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texts, locale }),
  });
  if (!res.ok) return r;
  const data = await res.json();
  if (!Array.isArray(data.texts)) return r;
  const translated = apply(r, data.texts);
  cache.set(key, translated);
  try { sessionStorage.setItem(`gwansang-tr-${key}`, JSON.stringify(translated)); } catch {}
  return translated;
}
