import { findAnimal } from "@/lib/animal";

/**
 * 동물상별 인연 얼굴 샘플(무료) — 미리 준비한 이미지 구조.
 * 실제 샘플 파일을 넣을 때는 public/soulmate-samples/{동물상기본이름}-{female|male}.jpg
 * 경로로 두고 아래 PREPARED_SAMPLES 에 키를 추가하면 그 파일이 우선 표시됩니다.
 * 파일이 없는 동물상은 생성 API를 호출하지 않는 샘플 플레이스홀더(SVG)로 표시해
 * 동시 접속이 많아도 무료 구간 비용이 들지 않습니다.
 */
const PREPARED_SAMPLES = new Set<string>([]);

export function soulmateSamplePath(partnerBase: string, gender: "female" | "male"): string {
  return `/soulmate-samples/${partnerBase}-${gender}.jpg`;
}

export function soulmateSampleSrc(partnerBase: string, gender: "female" | "male"): string {
  const key = `${partnerBase}-${gender}`;
  if (PREPARED_SAMPLES.has(key)) return soulmateSamplePath(partnerBase, gender);
  const info = findAnimal(partnerBase);
  const emoji = info?.emoji ?? "💘";
  const label = `${partnerBase}상 샘플`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 768 768">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#3b1454"/><stop offset=".55" stop-color="#7c2d5e"/><stop offset="1" stop-color="#1c1033"/>
</linearGradient></defs>
<rect width="768" height="768" fill="url(#g)"/>
<circle cx="384" cy="330" r="190" fill="rgba(255,255,255,.10)"/>
<text x="384" y="405" font-size="190" text-anchor="middle">${emoji}</text>
<text x="384" y="590" font-size="44" font-weight="700" fill="#fff" text-anchor="middle" font-family="sans-serif">${label}</text>
<text x="384" y="645" font-size="28" fill="rgba(255,255,255,.72)" text-anchor="middle" font-family="sans-serif">SAMPLE</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
