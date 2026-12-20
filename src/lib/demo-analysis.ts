import { SITE_CONFIG } from "@/config/site";
import type {
  AnalysisResult,
  FocusId,
  FortuneItem,
  Gender,
  SajuSummary,
} from "./types";

/**
 * 데모 분석 결과 생성기.
 * OPENAI_API_KEY 가 없거나 ?demo=1 로 요청한 경우, UI/UX 를 그대로 체험할 수 있도록
 * 입력값(이름·생년월일·관심 분야·사주 요약)에 맞춰 결정적인(같은 입력 → 같은 결과) 샘플 리포트를 만듭니다.
 */

interface Archetype {
  key: string;
  title: string;
  summary: string;
  animal: { name: string; emoji: string; reason: string };
  energy: string;
  keywords: string[];
  features: [
    { label: string; headline: string; description: string },
    { label: string; headline: string; description: string },
    { label: string; headline: string; description: string },
  ];
  threeZones: { upper: number; middle: number; lower: number; comment: string };
  fortunes: Record<"wealth" | "love" | "career" | "yearly" | "overall", Omit<FortuneItem, "score">>;
  sajuInsightLead: string;
  luckyTip: string;
}

const ARCHETYPES: Archetype[] = [
  {
    key: "lake",
    title: "고요한 호수처럼 깊은 현명함",
    summary:
      "겉은 차분한데 눈빛에 맑은 집중력이 담긴 인상이에요. 감정의 파도가 크지 않아 어려운 순간에도 중심을 잃지 않고, 사람들은 당신 곁에서 이상하게 마음이 놓이는 안정감을 느낍니다.",
    animal: {
      name: "고양이상",
      emoji: "🐱",
      reason: "눈매의 끝이 살짝 올라가고 시선이 또렷해 고양이처럼 도도하고 영리한 인상을 줍니다.",
    },
    energy: "맑은 물의 기운",
    keywords: ["직관", "품격", "섬세함", "내면의 힘"],
    features: [
      {
        label: "눈·눈썹",
        headline: "맑고 또렷한 시선의 지혜",
        description:
          "눈동자가 또렷하고 눈꼬리가 가볍게 올라가 있어 첫인상에 영리함이 돋보입니다. 눈썹 산이 고르게 자리해 생각과 감정의 균형도 좋은 편이에요.",
      },
      {
        label: "코·입",
        headline: "단정한 콧날과 결을 가진 입술",
        description:
          "콧대가 곧게 뻗어 자기 기준이 분명하고, 입술이 단정하게 다물어져 말보다 행동으로 신뢰를 쌓는 스타일입니다. 콧끝이 둥근 편이라 재물의 문턱도 부드러워요.",
      },
      {
        label: "턱선·삼정 균형",
        headline: "삼정이 고른 안정형 얼굴",
        description:
          "이마(상정)·중안면(중정)·아래턱(하정)이 고르게 나뉘어 20대의 총명함과 40대의 안정감이 함께 읽힙니다. 턱선이 부드럽게 마무리되어 말년운의 여유도 기대할 수 있어요.",
      },
    ],
    threeZones: {
      upper: 82,
      middle: 78,
      lower: 84,
      comment:
        "세 구역이 고르게 이어지는 '삼정 균형형'이에요. 특히 하정이 받쳐주어 시간이 지날수록 존재감이 깊어지는 얼굴입니다.",
    },
    fortunes: {
      wealth: {
        headline: "벼는 익을수록 고개를 숙이는 재물운",
        advice:
          "한 번에 크게 버는 스타일보다 꾸준히 쌓아 지키는 힘이 강해요. 사람을 통해 들어오는 기회가 많으니, 신뢰를 재산으로 여기고 신용을 지키면 중년 이후 재물의 그릇이 넓어집니다.",
      },
      love: {
        headline: "천천히, 그러나 깊게 스며드는 인연",
        advice:
          "첫눈에 불타기보다 대화가 통하는 상대에게 마음이 열리는 편입니다. 감정을 아끼지 말고 표현하는 한 마디가 관계의 온도를 크게 올려요.",
      },
      career: {
        headline: "틀을 세우고 완성해내는 전문성",
        advice:
          "꼼꼼함과 직관을 함께 쓰는 업무에서 강점을 보입니다. 기획·분석·전문직처럼 디테일과 판단이 필요한 분야, 또는 사람의 신뢰를 기반으로 하는 사업이 잘 맞아요.",
      },
      yearly: {
        headline: "흐름을 읽으면 기회가 보이는 해",
        advice:
          "변화가 많은 한 해일 수 있지만, 판단력이 맑아지는 시기예요. 상반기에는 배움과 정리에 집중하고 하반기에는 미뤄둔 결정을 실행에 옮기면 좋습니다.",
      },
      overall: {
        headline: "고요함 속에 이미 답이 있는 사람",
        advice:
          "당신의 가장 큰 무기는 조용한 집중력이에요. 남들의 속도에 맞추려 애쓰기보다 자신만의 리듬을 지킬 때 운의 흐름이 매끄러워집니다.",
      },
    },
    sajuInsightLead:
      "관상의 맑은 물 기운과 사주의 균형 잡힌 기운이 만나 '차분한 통찰형'으로 풀이됩니다.",
    luckyTip: "아침에 물 한 잔을 천천히 마시며 그날의 가장 중요한 일 하나만 정해보세요.",
  },
  {
    key: "sun",
    title: "따뜻한 햇살 같은 포용력의 인상",
    summary:
      "눈을 웃을 때 시선이 부드럽게 퍼지고 볼의 윤곽이 둥글어, 함께 있으면 마음이 풀어지는 따뜻한 인상이에요. 사람을 끌어안는 기운이 커서 인복과 중년 이후의 안정감이 기대됩니다.",
    animal: {
      name: "강아지상",
      emoji: "🐶",
      reason: "눈매가 둥글고 입꼬리가 자연스럽게 올라가 강아지처럼 친화력 있고 신뢰감 있는 인상을 줍니다.",
    },
    energy: "온화한 불의 기운",
    keywords: ["온기", "인복", "포용력", "성실"],
    features: [
      {
        label: "눈·눈썹",
        headline: "웃을 때 시선이 번지는 온기",
        description:
          "눈매가 부드럽게 곡선을 그려 상대의 긴장을 풀어주는 힘이 있습니다. 눈썹이 자연스러운 아치형이라 정감 있고 편안한 인상을 더해요.",
      },
      {
        label: "코·입",
        headline: "복스러운 콧끝과 미소 짓는 입",
        description:
          "콧끝이 둥글고 입술이 도톰해 재물과 인정이 함께 들어오는 상이에요. 웃음이 잦은 입은 말로 사람을 살리는 힘이 있어, 사람들 사이에서 다리 역할을 잘합니다.",
      },
      {
        label: "턱선·삼정 균형",
        headline: "안정된 하정과 동그란 턱선",
        description:
          "중정과 하정이 충실해 중년 이후의 삶이 든든하게 받쳐지는 얼굴입니다. 턱선이 부드럽게 둥글어 가족·조직을 품는 그릇이 크고 말년운도 따뜻해요.",
      },
    ],
    threeZones: {
      upper: 76,
      middle: 84,
      lower: 88,
      comment:
        "중정과 하정이 넉넉한 '복스러운 균형형'이에요. 시간이 지날수록 얼굴에 여유가 붙어 운의 온도가 올라가는 상입니다.",
    },
    fortunes: {
      wealth: {
        headline: "사람을 통해 굴러 들어오는 재물",
        advice:
          "복스러운 인상 덕분에 장사나 영업, 서비스처럼 사람을 만나는 일에서 재물의 문이 잘 열립니다. 주변에 베푼 호의가 신용으로 돌아오는 해이니, 인情(정)을 관리하되 큰 지출은 한 번 더 계산하는 습관이 필요해요.",
      },
      love: {
        headline: "안정적이고 든든한 연애",
        advice:
          "연인에게 따뜻한 보호자가 되어주는 스타일이에요. 다만 혼자 감당하려다 지치지 않도록, 내 기분도 솔직하게 말하는 연습이 든든한 관계를 오래 이어줍니다.",
      },
      career: {
        headline: "팀을 하나로 묶는 연결의 힘",
        advice:
          "사람과 사람 사이를 잇는 커뮤니케이션 능력이 최고의 무기예요. 영업·교육·서비스·조직관리 분야에서 빛나며, 팀에 한 명쯤 꼭 필요한 존재입니다.",
      },
      yearly: {
        headline: "인복이 움직이는 한 해",
        advice:
          "오래된 인연에서 반가운 소식이 들려오는 해예요. 새로운 사람보다 오래된 관계를 잘 챙기고, 추천과 소개를 흔쾌히 받아들이면 좋은 기회가 따라옵니다.",
      },
      overall: {
        headline: "곁에 두면 따뜻해지는 사람",
        advice:
          "당신의 미소는 그 자체로 행운을 부르는 부적이에요. 다만 모두를 챙기느라 나를 뒤로 미루지 않도록, 스스로를 챙기는 시간을 꼭 남겨두세요.",
      },
    },
    sajuInsightLead:
      "관상의 따뜻한 불 기운이 사주의 기운과 어우러져 '사람을 살리는 온기형'으로 풀이됩니다.",
    luckyTip: "감사한 사람에게 오늘 짧은 안부 메시지 한 통을 보내보세요.",
  },
  {
    key: "fox",
    title: "날카로운 지혜의 여우 같은 인상",
    summary:
      "얼굴선이 매끄럽고 시선의 초점이 빠르게 잡히는 세련된 인상이에요. 순간의 기회를 잡아내는 감각이 뛰어나고, 세상과 사람의 흐름을 읽는 눈이 밝습니다.",
    animal: {
      name: "여우상",
      emoji: "🦊",
      reason: "얼굴선이 V자에 가깝고 눈매가 날렵해 여우처럼 세련되고 머리 좋은 인상을 줍니다.",
    },
    energy: "예리한 금의 기운",
    keywords: ["재치", "감각", "세련됨", "실행력"],
    features: [
      {
        label: "눈·눈썹",
        headline: "각도 있는 눈매와 정확한 시선",
        description:
          "눈매가 길고 날렵해 중요한 것을 한눈에 캐치하는 관찰력이 있습니다. 눈썹이 또렷하게 자리해 결단력과 당당한 인상이 함께 읽혀요.",
      },
      {
        label: "코·입",
        headline: "선명한 콧날과 절제된 입술",
        description:
          "콧날이 선명해 자존심과 추진력이 강하고, 입술선이 또렷해 말로 사람을 설득하는 능력이 좋아요. 군더더기 없이 핵심만 남기는 화술이 장점입니다.",
      },
      {
        label: "턱선·삼정 균형",
        headline: "균형 잡힌 상정과 날렵한 턱선",
        description:
          "상정이 이성의 빛을 발해 계획과 전략이 치밀합니다. 턱선이 날렵하게 마무리되며 자유를 사랑하는 기질이 엿보여요. 주변의 편안함도 함께 챙기면 더 좋습니다.",
      },
    ],
    threeZones: {
      upper: 88,
      middle: 80,
      lower: 76,
      comment:
        "이마(상정)가 특히 밝은 '지혜 우세형'이에요. 머리로 그린 그림을 마음으로 마무리하는 연습이 균형을 완성합니다.",
    },
    fortunes: {
      wealth: {
        headline: "흐름을 읽는 을(乙)의 재물운",
        advice:
          "정보와 타이밍을 잡는 능력이 뛰어나 작은 기회도 수익으로 바꾸는 재주가 있습니다. 다만 과감한 승부 뒤에는 반드시 쉼표를 두고, 재물의 씨앗은 분산해 두는 것이 안정적입니다.",
      },
      love: {
        headline: "매력이 먼저 도착하는 인연",
        advice:
          "상대가 먼저 관심을 보이는 일이 많아요. 다만 감정의 속도가 빠른 만큼, 상대의 마음을 기다려주는 여유가 오래가는 관계의 비결입니다.",
      },
      career: {
        headline: "아이디어를 돈으로 바꾸는 재능",
        advice:
          "사업·마케팅·기획·영업 등 사람의 심리를 읽어야 하는 분야에서 유리합니다. 혼자보다 실무를 함께할 믿음직한 파트너가 있을 때 성취가 커져요.",
      },
      yearly: {
        headline: "기회와 선택이 많은 해",
        advice:
          "여러 제안이 오가는 한 해예요. 모두를 잡으려 하기보다 진짜 내 것 하나를 골라 집중하면 큰 성과를 얻습니다. 말을 아끼는 순간에 운이 따릅니다.",
      },
      overall: {
        headline: "재능이 눈부시게 빛나는 사람",
        advice:
          "당신의 센스는 타고난 축복이에요. 그 센스를 혼자 쓰지 않고 주변과 나눌 때 재물과 인복이 함께 커집니다.",
      },
    },
    sajuInsightLead:
      "관상의 예리한 금 기운이 사주의 기운과 만나 '또렷한 실행형'으로 풀이됩니다.",
    luckyTip: "머릿속 생각을 종이에 적고, 당장 시작할 수 있는 것 하나에 표시해보세요.",
  },
  {
    key: "bear",
    title: "대지처럼 든든한 신뢰의 인상",
    summary:
      "얼굴의 골격이 단단하고 시선이 무게감 있어 곁에 있으면 자꾸 기대고 싶어지는 인상이에요. 말보다 행동으로 약속을 지키는 사람, 오래 봐도 변하지 않는 신뢰가 당신의 무기입니다.",
    animal: {
      name: "곰상",
      emoji: "🐻",
      reason: "둥글면서도 단단한 얼굴형과 묵직한 시선이 곰처럼 든든하고 신뢰감 있는 인상을 줍니다.",
    },
    energy: "묵직한 토의 기운",
    keywords: ["신뢰", "중재", "내구력", "포용"],
    features: [
      {
        label: "눈·눈썹",
        headline: "무게감 있는 눈빛과 두터운 눈썹",
        description:
          "시선에 힘이 있고 눈썹이 두터워 어떤 일이든 끝까지 해내는 끈기가 읽힙니다. 감정 기복이 적어 위기에도 흔들리지 않는 인상을 줘요.",
      },
      {
        label: "코·입",
        headline: "넉넉한 코와 두툼한 입술",
        description:
          "코가 크고 콧방울이 넉넉해 재물을 담는 그릇이 크다고 보는 상이에요. 입술이 도톰해 의리와 정이 많고, 한 번 정한 사람에게 끝까지 잘해요.",
      },
      {
        label: "턱선·삼정 균형",
        headline: "각이 잡힌 턱선과 묵직한 하정",
        description:
          "턱선이 넓고 단단해 말년운이 강하게 받쳐지는 얼굴입니다. 하정이 두터워 가족과 조직의 기둥 역할을 맡기 좋아요.",
      },
    ],
    threeZones: {
      upper: 76,
      middle: 82,
      lower: 90,
      comment:
        "하정이 두터운 '만년 대운형'이에요. 젊을수록 아는 것이 적을 수 있지만 경험이 쌓일수록 가치가 훨씬 커집니다.",
    },
    fortunes: {
      wealth: {
        headline: "쌓고 지키는 데 강한 재물운",
        advice:
          "부동산·실물자산처럼 시간이 내 편이 되어주는 곳에서 재물이 불어나는 유형이에요. 서두르지 말고 길게 가져가면 안정적인 결실이 옵니다.",
      },
      love: {
        headline: "오래 볼수록 좋아지는 든든한 사랑",
        advice:
          "연인에게 산처럼 의지가 되는 스타일이에요. 표현이 조금 서툴 수 있으니, 마음은 말로도 가끔 꺼내어 상대에게 확신을 주세요.",
      },
      career: {
        headline: "조직의 기둥이 되는 사람",
        advice:
          "책임감과 실행력으로 큰 프로젝트를 완수하는 능력이 있어요. 건설·제조·부동산·행정·관리 분야처럼 시간과 신뢰가 중요한 일에서 인정받습니다.",
      },
      yearly: {
        headline: "기초를 다지는 한 해",
        advice:
          "화려함보다 내실이 빛나는 해예요. 지금 하고 있는 일의 뿌리를 단단히 다지고, 몸과 마음의 체력을 챙기면 다음 도약이 쉬워집니다.",
      },
      overall: {
        headline: "시간이 당신 편인 사람",
        advice:
          "느리게 보여도 한 걸음씩 확실히 나아가는 힘이 있어요. 남과 비교하지 말고 자신의 페이스를 믿어주세요.",
      },
    },
    sajuInsightLead:
      "관상의 묵직한 토 기운이 사주의 기운과 어우러져 '기둥 같은 안정형'으로 풀이됩니다.",
    luckyTip: "오늘은 미뤄둔 정리 하나를 끝내보세요. 내 공간이 정돈되면 운도 함께 정돈됩니다.",
  },
  {
    key: "deer",
    title: "새벽 숲의 사슴 같은 청초한 인상",
    summary:
      "이목구비가 맑고 균형이 좋아 보는 사람마다 시선이 오래 머무는 인상이에요. 섬세한 감수성과 예술적인 소녀 감성이 살아 있어, 평범한 일상에서도 아름다움을 발견하는 재능이 있습니다.",
    animal: {
      name: "사슴상",
      emoji: "🦌",
      reason: "눈이 크고 맑으며 턱이 갸름해 사슴처럼 청초하고 우아한 인상을 줍니다.",
    },
    energy: "싱그러운 나무의 기운",
    keywords: ["청순", "감수성", "우아함", "성장"],
    features: [
      {
        label: "눈·눈썹",
        headline: "맑고 깊은 눈동자의 감수성",
        description:
          "눈이 크고 맑아 세상에 대한 호기심과 감수성이 그대로 드러납니다. 눈썹이 부드러운 곡선이라 순수하고 우아한 인상을 더해요.",
      },
      {
        label: "코·입",
        headline: "오똑한 콧날과 작고 단정한 입",
        description:
          "콧날이 가늘고 오똑해 섬세한 미적 감각이 돋보여요. 입술이 작고 앙증맞아 말하기보다 마음에 담아두는 일이 많고, 키워드 감각이 뛰어납니다.",
      },
      {
        label: "턱선·삼정 균형",
        headline: "갈끔한 V라인과 매끄러운 얼굴선",
        description:
          "얼굴선이 매끄럽고 턱이 갸름해 현대적인 세련미가 있어요. 상정이 밝고 중정이 고르게 자리해 머리와 마음의 균형도 좋은 편입니다.",
      },
    ],
    threeZones: {
      upper: 86,
      middle: 82,
      lower: 78,
      comment:
        "상정이 밝고 얼굴선이 매끄러운 '우아한 성장형'이에요. 시간이 지날수록 감성의 깊이가 얼굴에 배어납니다.",
    },
    fortunes: {
      wealth: {
        headline: "재능이 결실로 이어지는 재물운",
        advice:
          "좋아하는 일과 감각을 살린 분야에서 성장하며 재물이 따라옵니다. 충동적인 지출을 줄이고, 작게라도 꾸준히 모으는 습관이 큰 자산이 됩니다.",
      },
      love: {
        headline: "설레는 첫인상, 깊어지는 마음",
        advice:
          "상대가 먼저 당신의 분위기에 끌리는 일이 많아요. 이상적인 그림보다 지금의 나를 편안하게 해주는 사람을 바라보면 오래가는 인연을 만납니다.",
      },
      career: {
        headline: "감각이 경쟁력이 되는 일",
        advice:
          "디자인·콘텐츠·예술·뷰티·기획 등 감수성이 곧 실력이 되는 분야에서 재능을 꽃피우기 좋아요. 생각만 하지 말고 작은 결과물로 꾸준히 세상에 내보이세요.",
      },
      yearly: {
        headline: "싹이 트고 꽃이 피는 해",
        advice:
          "그동안 준비해 온 것들이 서서히 모습을 드러내는 한 해예요. 새로운 사람과 취미에 열린 마음을 두면 예상치 못한 행운을 만납니다.",
      },
      overall: {
        headline: "있으면 공간이 맑아지는 사람",
        advice:
          "당신의 맑은 기운은 주변까지 환하게 만듭니다. 돌보고 싶은 마음만큼이나 자신의 마음도 소중하게 지켜주세요.",
      },
    },
    sajuInsightLead:
      "관상의 싱그러운 나무 기운이 사주의 기운과 어우러져 '감성 성장형'으로 풀이됩니다.",
    luckyTip: "오늘 좋았던 순간 하나를 사진이나 짧은 글로 남겨보세요. 행운은 기록을 좋아해요.",
  },
];

const FOCUS_ADVICE_SUFFIX: Record<FocusId, string> = {
  wealth: "특히 요즘 재물의 흐름을 궁금해하셨으니, 수입보다 '새는 지출'을 먼저 점검하면 좋은 소식이 생깁니다.",
  love: "특히 요즘 인연에 마음이 가 있으셨으니, 마음을 여는 작은 표현 하나가 관계의 흐름을 바꿉니다.",
  career: "특히 요즘 일의 방향을 고민 중이시니, 잘하는 일과 하고 싶은 일 사이의 접점을 한 가지 정해보세요.",
  overall: "전반적인 균형을 중요하게 보시는 만큼, 올해는 몸과 마음의 리듬을 고르게 챙기는 것이 가장 좋은 운을 부립니다.",
};

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampScore(n: number, min = 70, max = 97): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export interface DemoBuildInput {
  name: string;
  gender: Gender;
  focus: FocusId;
  birthDate: string;
  calendarType: "solar" | "lunar";
  birthTimeKnown: boolean;
}

export function buildDemoAnalysis(input: DemoBuildInput, saju: SajuSummary): AnalysisResult {
  const seed = hashString(
    `${input.name}|${input.birthDate}|${input.calendarType}|${input.birthTimeKnown}|${input.focus}`,
  );
  const rng = mulberry32(seed);
  const archetype = ARCHETYPES[seed % ARCHETYPES.length];
  const jitter = (base: number) => clampScore(base + Math.floor((rng() - 0.5) * 9));
  const pick = <T,>(variants: T[]): T => variants[Math.floor(rng() * variants.length) % variants.length];

  const score = clampScore(78 + Math.floor(rng() * 16), 76, 96);

  const overallScore = clampScore(score - 2 + Math.floor(rng() * 5));
  const fortunes: AnalysisResult["fortunes"] = {
    wealth: { score: jitter(82), ...archetype.fortunes.wealth },
    love: { score: jitter(80), ...archetype.fortunes.love },
    career: { score: jitter(83), ...archetype.fortunes.career },
    yearly: { score: jitter(79), ...archetype.fortunes.yearly },
    overall: { score: overallScore, ...archetype.fortunes.overall },
  };

  // 관심 분야에 맞춰 한 줄 덧붙여 개인화 느낌 강화
  const focusKey = input.focus === "overall" ? "overall" : (input.focus as "wealth" | "love" | "career");
  fortunes[focusKey] = {
    ...fortunes[focusKey],
    advice: `${fortunes[focusKey].advice} ${FOCUS_ADVICE_SUFFIX[input.focus]}`,
  };

  const yearly = {
    ...fortunes.yearly,
    advice: `올해는 ${saju.thisYear.label}이에요. ${fortunes.yearly.advice}`,
  };

  const elementSentence =
    saju.lackingElements.length > 0
      ? `일간 ${saju.dayMaster} 기준으로 ${saju.dominantElement} 기운이 가장 강하고, ${saju.lackingElements.join("·")} 기운은 상대적으로 옅은 사주예요. 부족한 기운은 주변 사람과 환경, 습관으로 채워가면 균형이 좋아집니다.`
      : `일간 ${saju.dayMaster} 기준으로 다섯 기운이 고르게 자리한 사주예요. 어느 한쪽으로 치우치지 않는 안정감이 강점입니다.`;

  const sajuInsight = `${archetype.sajuInsightLead} ${elementSentence} ${input.name}님의 관상에서 읽히는 인상과 사주의 흐름을 겹쳐보면, 타고난 성향을 살리면서 서두르지 않을 때 운이 가장 자연스럽게 열립니다.`;

  const threeZones = {
    upper: clampScore(archetype.threeZones.upper + Math.floor((rng() - 0.5) * 6), 60, 98),
    middle: clampScore(archetype.threeZones.middle + Math.floor((rng() - 0.5) * 6), 60, 98),
    lower: clampScore(archetype.threeZones.lower + Math.floor((rng() - 0.5) * 6), 60, 98),
    comment: archetype.threeZones.comment,
  };

  return {
    title: archetype.title,
    summary: `${input.name}님, ${archetype.summary}`,
    score,
    animal: {
      name: archetype.animal.name,
      emoji: archetype.animal.emoji,
      reason: archetype.animal.reason,
    },
    energy: pick([archetype.energy, archetype.energy, archetype.energy]),
    keywords: archetype.keywords,
    features: [
      { part: "eyes", ...archetype.features[0] },
      { part: "noseMouth", ...archetype.features[1] },
      { part: "jawBalance", ...archetype.features[2] },
    ],
    threeZones,
    fortunes: {
      ...fortunes,
      yearly,
    },
    sajuInsight,
    luckyTip: pick([
      archetype.luckyTip,
      archetype.luckyTip,
      "오늘 해가 지기 전에 산책을 10분만 해보세요. 발걸음이 가벼워질 때 생각의 실마리도 풀립니다.",
    ]),
    meta: {
      mode: "demo",
      model: null,
      generatedAt: new Date().toISOString(),
      notice: SITE_CONFIG.demo.notice,
    },
    saju,
    profile: {
      name: input.name,
      gender: input.gender,
      focus: input.focus,
      birthDate: input.birthDate,
      calendarType: input.calendarType,
      birthTimeKnown: input.birthTimeKnown,
    },
  };
}

export const DEMO_ARCHETYPE_COUNT = ARCHETYPES.length;
