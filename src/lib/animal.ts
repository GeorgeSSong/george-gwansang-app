/**
 * 동물상 카탈로그 — 얼굴 특징으로 누구나 연상할 수 있는 동물만 모았다.
 * name 은 "낙타상"처럼 기본 동물상, modifier 는 표정에서 읽은 수식어
 * (예: 해맑은, 슬픈 눈망울의, 멍때리는)라 같은 동물이라도 매번 다르게 나온다.
 */

export interface AnimalInfo {
  /** 기본 이름 (예: "낙타") */
  base: string;
  emoji: string;
  /** 이 얼굴이면 이 동물 — 매칭 근거가 되는 얼굴 특징 */
  traits: string;
  /** 궁합 상대 기본 이름 */
  partner: string;
  partnerTraitsKo: string;
  partnerTraitsEn: string;
  partnerReason: string;
}

export const ANIMAL_CATALOG: AnimalInfo[] = [
  { base: "고양이", emoji: "🐱", traits: "살짝 올라간 눈꼬리, 도도하고 또렷한 눈매", partner: "강아지", partnerTraitsKo: "둥글고 다정한 눈, 잘 웃는 입매", partnerTraitsEn: "soft round friendly eyes, warm smiling mouth, approachable puppy-like charm", partnerReason: "도도한 고양이상인 당신에게는 먼저 다가와 주는 강아지상이 궁합이 좋아요." },
  { base: "강아지", emoji: "🐶", traits: "둥근 눈, 처진 듯 다정한 눈매, 잘 웃는 입매", partner: "고양이", partnerTraitsKo: "살짝 올라간 눈꼬리, 도도하고 또렷한 인상", partnerTraitsEn: "slightly upturned eyes, chic and distinct cat-like charm", partnerReason: "다정한 강아지상인 당신에게는 도도한 고양이상이 서로 끌리는 궁합이에요." },
  { base: "시바견", emoji: "🐕", traits: "동그란 얼굴, 웃으면 반달이 되는 눈, 통통한 볼", partner: "고양이", partnerTraitsKo: "살짝 올라간 눈꼬리, 도도하고 또렷한 인상", partnerTraitsEn: "slightly upturned eyes, chic and distinct cat-like charm", partnerReason: "해맑은 시바견상인 당신에게는 도도한 고양이상이 서로 끌리는 궁합이에요." },
  { base: "토끼", emoji: "🐇", traits: "맑고 큰 눈, 오밀조밀한 이목구비, 여린 인상", partner: "곰", partnerTraitsKo: "넓은 이마, 듬직하고 편안한 인상", partnerTraitsEn: "broad forehead, sturdy calm bear-like reassurance", partnerReason: "여린 토끼상인 당신에게는 듬직하게 지켜주는 곰상이 궁합이 좋아요." },
  { base: "곰", emoji: "🐻", traits: "넓은 이마, 둥글고 듬직한 하관, 편안한 인상", partner: "토끼", partnerTraitsKo: "맑고 큰 눈, 부드럽고 사랑스러운 인상", partnerTraitsEn: "clear big eyes, soft lovable bunny-like charm", partnerReason: "듬직한 곰상인 당신에게는 부드러운 토끼상이 마음을 녹이는 궁합이에요." },
  { base: "여우", emoji: "🦊", traits: "길고 또렷한 눈매, 뾰족한 턱선, 영리한 분위기", partner: "사슴", partnerTraitsKo: "맑고 순한 눈, 깨끗하고 단정한 인상", partnerTraitsEn: "clear gentle eyes, clean neat deer-like purity", partnerReason: "매력적인 여우상인 당신에게는 맑은 사슴상이 균형을 잡아주는 궁합이에요." },
  { base: "사막여우", emoji: "🦊", traits: "크고 동그란 눈, 작고 갸름한 얼굴, 도도한 분위기", partner: "사슴", partnerTraitsKo: "맑고 순한 눈, 깨끗하고 단정한 인상", partnerTraitsEn: "clear gentle eyes, clean neat deer-like purity", partnerReason: "도도한 사막여우상인 당신에게는 맑은 사슴상이 균형을 잡아주는 궁합이에요." },
  { base: "사슴", emoji: "🦌", traits: "맑고 촉촉한 눈망울, 갸름한 얼굴, 깨끗한 인상", partner: "여우", partnerTraitsKo: "또렷한 눈매, 영리하고 매력적인 인상", partnerTraitsEn: "defined eyes, clever charming fox-like allure", partnerReason: "맑은 사슴상인 당신에게는 영리한 여우상이 서로 자극이 되는 궁합이에요." },
  { base: "호랑이", emoji: "🐅", traits: "짙은 눈썹, 강렬한 눈빛, 각진 턱선", partner: "햄스터", partnerTraitsKo: "동글동글한 볼, 귀엽고 순한 인상", partnerTraitsEn: "round soft cheeks, cute gentle hamster-like charm", partnerReason: "강한 호랑이상인 당신에게는 순하고 귀여운 햄스터상이 부드럽게 어울려요." },
  { base: "늑대", emoji: "🐺", traits: "날렵한 턱선, 서늘하고 시크한 눈매", partner: "햄스터", partnerTraitsKo: "동글동글한 볼, 귀엽고 순한 인상", partnerTraitsEn: "round soft cheeks, cute gentle hamster-like charm", partnerReason: "시크한 늑대상인 당신에게는 순하고 귀여운 햄스터상이 부드럽게 어울려요." },
  { base: "수달", emoji: "🦦", traits: "동글동글한 눈, 말랑한 볼살, 느긋한 웃음", partner: "늑대", partnerTraitsKo: "날렵한 턱선, 시크하고 믿음직한 인상", partnerTraitsEn: "sharp jawline, chic dependable wolf-like charm", partnerReason: "느긋한 수달상인 당신에게는 시크하게 챙겨주는 늑대상이 궁합이 좋아요." },
  { base: "부엉이", emoji: "🦉", traits: "깊고 동그란 눈, 차분하고 지적인 인상", partner: "백조", partnerTraitsKo: "긴 목선, 우아하고 깨끗한 인상", partnerTraitsEn: "elegant neck line, graceful swan-like cleanliness", partnerReason: "지적인 부엉이상인 당신에게는 우아한 백조상이 서로 빛나는 궁합이에요." },
  { base: "올빼미", emoji: "🦉", traits: "크고 둥근 눈, 또렷한 이마, 밤에도 맑은 눈빛", partner: "백조", partnerTraitsKo: "긴 목선, 우아하고 깨끗한 인상", partnerTraitsEn: "elegant neck line, graceful swan-like cleanliness", partnerReason: "맑은 올빼미상인 당신에게는 우아한 백조상이 서로 빛나는 궁합이에요." },
  { base: "카피바라", emoji: "🦫", traits: "느긋한 눈매, 무던하고 온화한 분위기, 편안한 하관", partner: "늑대", partnerTraitsKo: "날렵한 턱선, 시크하고 믿음직한 인상", partnerTraitsEn: "sharp jawline, chic dependable wolf-like charm", partnerReason: "느긋한 카피바라상인 당신에게는 시크하게 챙겨주는 늑대상이 궁합이 좋아요." },
  { base: "낙타", emoji: "🐫", traits: "긴 얼굴형, 도톰한 입술, 느긋하고 순한 눈매", partner: "미어캣", partnerTraitsKo: "또렷한 눈, 발랄하고 재빠른 인상", partnerTraitsEn: "bright alert eyes, lively quick meerkat-like charm", partnerReason: "느긋한 낙타상인 당신에게는 발랄하게 이끌어주는 미어캣상이 궁합이 좋아요." },
  { base: "햄스터", emoji: "🐹", traits: "동글동글한 볼, 작고 오밀조밀한 이목구비", partner: "늑대", partnerTraitsKo: "날렵한 턱선, 시크하고 믿음직한 인상", partnerTraitsEn: "sharp jawline, chic dependable wolf-like charm", partnerReason: "귀여운 햄스터상인 당신에게는 시크하게 챙겨주는 늑대상이 궁합이 좋아요." },
  { base: "다람쥐", emoji: "🐿️", traits: "총기 넘치는 동그란 눈, 볼록한 볼, 발랄한 인상", partner: "늑대", partnerTraitsKo: "날렵한 턱선, 시크하고 믿음직한 인상", partnerTraitsEn: "sharp jawline, chic dependable wolf-like charm", partnerReason: "발랄한 다람쥐상인 당신에게는 시크하게 챙겨주는 늑대상이 궁합이 좋아요." },
  { base: "쿼카", emoji: "🐨", traits: "항상 웃는 듯 올라간 입꼬리, 동그란 얼굴", partner: "늑대", partnerTraitsKo: "날렵한 턱선, 시크하고 믿음직한 인상", partnerTraitsEn: "sharp jawline, chic dependable wolf-like charm", partnerReason: "해맑은 쿼카상인 당신에게는 시크하게 챙겨주는 늑대상이 궁합이 좋아요." },
  { base: "랫서판다", emoji: "🦝", traits: "둥근 얼굴, 또렷한 눈가, 장난기 있는 인상", partner: "늑대", partnerTraitsKo: "날렵한 턱선, 시크하고 믿음직한 인상", partnerTraitsEn: "sharp jawline, chic dependable wolf-like charm", partnerReason: "장난기 있는 랫서판다상인 당신에게는 시크하게 챙겨주는 늑대상이 궁합이 좋아요." },
  { base: "판다", emoji: "🐼", traits: "둥근 얼굴, 처진 듯 순한 눈매, 느긋한 분위기", partner: "여우", partnerTraitsKo: "또렷한 눈매, 영리하고 매력적인 인상", partnerTraitsEn: "defined eyes, clever charming fox-like allure", partnerReason: "느긋한 판다상인 당신에게는 영리한 여우상이 활력을 주는 궁합이에요." },
  { base: "코알라", emoji: "🐨", traits: "동그란 코, 졸린 듯 순한 눈, 둥근 얼굴", partner: "미어캣", partnerTraitsKo: "또렷한 눈, 발랄하고 재빠른 인상", partnerTraitsEn: "bright alert eyes, lively quick meerkat-like charm", partnerReason: "순한 코알라상인 당신에게는 발랄한 미어캣상이 궁합이 좋아요." },
  { base: "알파카", emoji: "🦙", traits: "긴 얼굴, 순하고 멍한 눈매, 도톰한 입술", partner: "미어캣", partnerTraitsKo: "또렷한 눈, 발랄하고 재빠른 인상", partnerTraitsEn: "bright alert eyes, lively quick meerkat-like charm", partnerReason: "순한 알파카상인 당신에게는 발랄한 미어캣상이 궁합이 좋아요." },
  { base: "기린", emoji: "🦒", traits: "긴 목선, 갸름하고 긴 얼굴, 큰 눈망울", partner: "펭귄", partnerTraitsKo: "동그란 얼굴, 아기자기하고 다정한 인상", partnerTraitsEn: "round face, cute friendly penguin-like charm", partnerReason: "우아한 기린상인 당신에게는 아기자기한 펭귄상이 마음을 녹이는 궁합이에요." },
  { base: "펭귄", emoji: "🐧", traits: "동그란 얼굴, 또렷한 눈, 아기자기한 인상", partner: "기린", partnerTraitsKo: "긴 목선, 갸름한 얼굴, 큰 눈망울", partnerTraitsEn: "long neck line, slim face, big gentle giraffe-like eyes", partnerReason: "아기자기한 펭귄상인 당신에게는 우아한 기린상이 서로 빛나는 궁합이에요." },
  { base: "너구리", emoji: "🦝", traits: "또렷한 눈가, 장난기 있는 눈빛, 둥근 얼굴", partner: "부엉이", partnerTraitsKo: "깊고 차분한 눈, 지적인 인상", partnerTraitsEn: "deep calm eyes, intellectual owl-like composure", partnerReason: "장난기 있는 너구리상인 당신에게는 차분한 부엉이상이 균형을 잡아줘요." },
  { base: "사자", emoji: "🦁", traits: "풍성한 인상, 넓은 이마, 당당한 분위기", partner: "햄스터", partnerTraitsKo: "동글동글한 볼, 귀엽고 순한 인상", partnerTraitsEn: "round soft cheeks, cute gentle hamster-like charm", partnerReason: "당당한 사자상인 당신에게는 순하고 귀여운 햄스터상이 부드럽게 어울려요." },
  { base: "표범", emoji: "🐆", traits: "날카로운 눈매, 매끈한 턱선, 서늘한 카리스마", partner: "햄스터", partnerTraitsKo: "동글동글한 볼, 귀엽고 순한 인상", partnerTraitsEn: "round soft cheeks, cute gentle hamster-like charm", partnerReason: "서늘한 표범상인 당신에게는 순하고 귀여운 햄스터상이 부드럽게 어울려요." },
  { base: "치타", emoji: "🐆", traits: "길고 날렵한 눈매, 갸름한 얼굴, 경쾌한 인상", partner: "거북", partnerTraitsKo: "느긋하고 차분한 눈, 안정감 있는 인상", partnerTraitsEn: "calm steady eyes, grounded turtle-like stability", partnerReason: "경쾌한 치타상인 당신에게는 차분한 거북상이 중심을 잡아주는 궁합이에요." },
  { base: "말", emoji: "🐴", traits: "긴 얼굴형, 또렷한 콧날, 시원한 인상", partner: "양", partnerTraitsKo: "부드러운 눈매, 온화하고 포근한 인상", partnerTraitsEn: "soft eyes, warm gentle sheep-like comfort", partnerReason: "시원한 말상인 당신에게는 포근한 양상이 마음을 편하게 해주는 궁합이에요." },
  { base: "양", emoji: "🐑", traits: "부드러운 눈매, 둥근 얼굴, 온화한 분위기", partner: "말", partnerTraitsKo: "긴 얼굴형, 또렷한 콧날, 시원한 인상", partnerTraitsEn: "long face, defined nose line, refreshing horse-like charm", partnerReason: "온화한 양상인 당신에게는 시원한 말상이 활력을 주는 궁합이에요." },
  { base: "염소", emoji: "🐐", traits: "갸름한 턱, 또렷한 눈, 고집 있어 보이는 인상", partner: "양", partnerTraitsKo: "부드러운 눈매, 온화하고 포근한 인상", partnerTraitsEn: "soft eyes, warm gentle sheep-like comfort", partnerReason: "또렷한 염소상인 당신에게는 포근한 양상이 마음을 편하게 해주는 궁합이에요." },
  { base: "돼지", emoji: "🐷", traits: "동그란 코, 통통한 볼, 복스러운 인상", partner: "고양이", partnerTraitsKo: "살짝 올라간 눈꼬리, 도도하고 또렷한 인상", partnerTraitsEn: "slightly upturned eyes, chic and distinct cat-like charm", partnerReason: "복스러운 돼지상인 당신에게는 도도한 고양이상이 서로 끌리는 궁합이에요." },
  { base: "원숭이", emoji: "🐵", traits: "장난기 있는 눈빛, 활발한 표정, 오밀조밀한 얼굴", partner: "부엉이", partnerTraitsKo: "깊고 차분한 눈, 지적인 인상", partnerTraitsEn: "deep calm eyes, intellectual owl-like composure", partnerReason: "활발한 원숭이상인 당신에게는 차분한 부엉이상이 균형을 잡아줘요." },
  { base: "고릴라", emoji: "🦍", traits: "짙은 눈썹, 묵직한 하관, 듬직한 인상", partner: "토끼", partnerTraitsKo: "맑고 큰 눈, 부드럽고 사랑스러운 인상", partnerTraitsEn: "clear big eyes, soft lovable bunny-like charm", partnerReason: "듬직한 고릴라상인 당신에게는 부드러운 토끼상이 마음을 녹이는 궁합이에요." },
  { base: "독수리", emoji: "🦅", traits: "매서운 눈빛, 높은 콧대, 날카로운 인상", partner: "참새", partnerTraitsKo: "동그란 눈, 발랄하고 사랑스러운 인상", partnerTraitsEn: "round bright eyes, lively lovable sparrow-like charm", partnerReason: "매서운 독수리상인 당신에게는 발랄한 참새상이 부드럽게 어울려요." },
  { base: "참새", emoji: "🐦", traits: "작고 동그란 눈, 오밀조밀한 얼굴, 발랄한 인상", partner: "독수리", partnerTraitsKo: "매서운 눈빛, 높은 콧대, 날카로운 인상", partnerTraitsEn: "sharp gaze, high nose bridge, keen eagle-like presence", partnerReason: "발랄한 참새상인 당신에게는 든든한 독수리상이 지켜주는 궁합이에요." },
  { base: "까치", emoji: "🐦", traits: "또렷한 눈, 경쾌하고 영리한 인상", partner: "부엉이", partnerTraitsKo: "깊고 차분한 눈, 지적인 인상", partnerTraitsEn: "deep calm eyes, intellectual owl-like composure", partnerReason: "영리한 까치상인 당신에게는 차분한 부엉이상이 잘 맞아요." },
  { base: "두더지", emoji: "🦔", traits: "작은 눈, 동그란 코, 순하고 수줍은 인상", partner: "미어캣", partnerTraitsKo: "또렷한 눈, 발랄하고 재빠른 인상", partnerTraitsEn: "bright alert eyes, lively quick meerkat-like charm", partnerReason: "수줍은 두더지상인 당신에게는 발랄한 미어캣상이 이끌어주는 궁합이에요." },
  { base: "고슴도치", emoji: "🦔", traits: "뾰족한 인상 속에 순한 눈, 시크한 분위기", partner: "수달", partnerTraitsKo: "동글동글한 눈, 느긋한 웃음", partnerTraitsEn: "round eyes, relaxed otter-like smile", partnerReason: "시크한 고슴도치상인 당신에게는 느긋한 수달상이 마음을 풀어주는 궁합이에요." },
  { base: "미어캣", emoji: "🦦", traits: "또렷하고 동그란 눈, 호기심 많은 표정, 갸름한 얼굴", partner: "낙타", partnerTraitsKo: "긴 얼굴형, 도톰한 입술, 느긋하고 순한 눈매", partnerTraitsEn: "long face, full lips, relaxed gentle camel-like eyes", partnerReason: "발랄한 미어캣상인 당신에게는 느긋한 낙타상이 중심을 잡아주는 궁합이에요." },
  { base: "백조", emoji: "🦢", traits: "긴 목선, 갸름한 얼굴, 우아하고 깨끗한 인상", partner: "부엉이", partnerTraitsKo: "깊고 차분한 눈, 지적인 인상", partnerTraitsEn: "deep calm eyes, intellectual owl-like composure", partnerReason: "우아한 백조상인 당신에게는 차분하고 지적인 부엉이상이 잘 맞아요." },
  { base: "오리", emoji: "🦆", traits: "도톰한 입술, 경쾌하고 귀여운 인상", partner: "백조", partnerTraitsKo: "긴 목선, 우아하고 깨끗한 인상", partnerTraitsEn: "elegant neck line, graceful swan-like cleanliness", partnerReason: "귀여운 오리상인 당신에게는 우아한 백조상이 서로 빛나는 궁합이에요." },
  { base: "거북", emoji: "🐢", traits: "느긋한 눈매, 안정감 있는 하관, 차분한 분위기", partner: "치타", partnerTraitsKo: "길고 날렵한 눈매, 경쾌한 인상", partnerTraitsEn: "long sleek eyes, light cheetah-like energy", partnerReason: "차분한 거북상인 당신에게는 경쾌한 치타상이 활력을 주는 궁합이에요." },
  { base: "코끼리", emoji: "🐘", traits: "넓은 이마, 둥글고 중후한 하관, 온화한 눈", partner: "참새", partnerTraitsKo: "동그란 눈, 발랄하고 사랑스러운 인상", partnerTraitsEn: "round bright eyes, lively lovable sparrow-like charm", partnerReason: "온화한 코끼리상인 당신에게는 발랄한 참새상이 부드럽게 어울려요." },
];

/** 표정 → 수식어 풀. 분석 모델이 사진 표정에 맞춰 이 안에서 고르거나 비슷하게 변주한다. */
export const EXPRESSION_MODIFIERS: Array<{ mood: string; modifiers: string[] }> = [
  { mood: "밝음·웃음", modifiers: ["해맑은", "걱정없는", "햇살같은", "신난", "방긋 웃는"] },
  { mood: "슬픔·촉촉함", modifiers: ["슬픈 눈망울의", "촉촉한 눈망울의", "아련한", "그리움 가득한"] },
  { mood: "멍함·느긋함", modifiers: ["멍때리는", "느긋한", "여유만만한", "생각에 잠긴"] },
  { mood: "진지함·카리스마", modifiers: ["성난", "카리스마 넘치는", "진지한", "도도한", "시크한"] },
  { mood: "귀여움·장난기", modifiers: ["귀여운", "장난꾸러기", "깜찍한", "호기심 많은"] },
  { mood: "졸림·나른함", modifiers: ["졸린", "나른한", "꿈꾸는 듯한", "포근한"] },
  { mood: "놀람·또렷함", modifiers: ["깜짝 놀란", "눈이 동그래진", "또렷한 눈빛의"] },
  { mood: "차분함·지적임", modifiers: ["차분한", "지적인", "고요한", "우아한"] },
];

export function findAnimal(name?: string): AnimalInfo | undefined {
  if (!name) return undefined;
  const base = name.replace(/상$/, "").trim();
  // "해맑은 수달"처럼 수식어가 붙어 와도 기본 동물을 찾는다
  return (
    ANIMAL_CATALOG.find((a) => a.base === base) ??
    ANIMAL_CATALOG.find((a) => base.includes(a.base))
  );
}

/** "해맑은 수달상" 표시 이름 */
export function animalDisplayName(animal: {
  name: string;
  modifier?: string;
  displayName?: string;
}): string {
  if (animal.displayName?.trim()) return animal.displayName.trim();
  const name = animal.name.trim();
  const modifier = animal.modifier?.trim();
  if (!modifier || name.startsWith(modifier)) return name;
  return `${modifier} ${name}`;
}
