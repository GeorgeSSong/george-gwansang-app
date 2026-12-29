/**
 * 동물상별 인연 얼굴 샘플(무료) — 미리 생성해 둔 실제 사람 얼굴 이미지.
 * public/soulmate-samples/{동물상}-{female|male}.jpg
 * 궁합 상대 동물상 21종 x 남/녀 전부 준비됨. 없는 동물상은 가장 비슷한
 * 준비된 샘플로 폴백해 동물 이모지 플레이스홀더는 쓰지 않습니다.
 */
const PREPARED_SAMPLES = new Set<string>(["강아지-female", "강아지-male", "거북-female", "거북-male", "고양이-female", "고양이-male", "곰-female", "곰-male", "기린-female", "기린-male", "낙타-female", "낙타-male", "늑대-female", "늑대-male", "독수리-female", "독수리-male", "말-female", "말-male", "미어캣-female", "미어캣-male", "백조-female", "백조-male", "부엉이-female", "부엉이-male", "사막여우-female", "사슴-female", "사슴-male", "수달-female", "수달-male", "시바견-female", "시바견-male", "양-female", "양-male", "여우-female", "여우-male", "올빼미-female", "올빼미-male", "참새-female", "참새-male", "치타-female", "치타-male", "카피바라-male", "토끼-female", "토끼-male", "펭귄-female", "펭귄-male", "햄스터-female", "햄스터-male", "호랑이-female"]);

const FALLBACK: Record<string, string> = {
  시바견: "강아지", 사막여우: "여우", 호랑이: "늑대", 올빼미: "부엉이",
  카피바라: "수달", 다람쥐: "햄스터", 쿼카: "햄스터", 랫서판다: "수달",
  판다: "곰", 코알라: "곰", 알파카: "낙타", 너구리: "수달", 사자: "곰",
  표범: "치타", 염소: "양", 돼지: "곰", 원숭이: "미어캣", 고릴라: "곰",
  까치: "참새", 두더지: "햄스터", 고슴도치: "수달", 오리: "토끼", 코끼리: "곰",
};

export function soulmateSampleSrc(partnerBase: string, gender: "female" | "male"): string {
  const key = `${partnerBase}-${gender}`;
  if (PREPARED_SAMPLES.has(key)) return `/soulmate-samples/${key}.jpg`;
  const fb = FALLBACK[partnerBase] ?? "토끼";
  return `/soulmate-samples/${fb}-${gender}.jpg`;
}
