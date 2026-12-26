import { SITE_CONFIG, PREOPEN_FREE_3M } from "@/config/site";
import { TIMELINE_SPEC, isTimelineLocked } from "./timeline";
import type {
  AnalysisResult,
  FocusId,
  FortuneItem,
  Gender,
  SajuSummary,
  TimelineItem,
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
  animal: { name: string; modifier: string; expression: string; emoji: string; reason: string };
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
  /** 생년월일 없이 사진만으로 본 경우의 관상 인사이트 도입 문장 */
  faceInsightLead: string;
  luckyTip: string;
  /** 앞으로의 운세 타임라인 맛보기 — [1개월, 3개월, 6개월, 1년, 3년, 5년] (프리오픈 동안 3개월까지 전체 공개) */
  timeline: Array<{ keyword: string; advice: string }>;
}

const ARCHETYPES: Archetype[] = [
  {
    key: "lake",
    title: "고요한 호수처럼 깊은 현명함",
    summary:
      "겉은 차분한데 눈빛에 맑은 집중력이 담긴 인상이에요. 감정의 파도가 크지 않아 어려운 순간에도 중심을 잃지 않고, 사람들은 당신 곁에서 이상하게 마음이 놓이는 안정감을 느낍니다.",
    animal: {
      name: "고양이상",
      modifier: "도도한",
      expression: "또렷한 눈빛에 살짝 올라간 입꼬리, 도도하면서도 여유 있는 표정이에요.",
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
    faceInsightLead:
      "관상의 맑은 물 기운이 '차분한 통찰형'으로 풀이됩니다.",
    luckyTip: "아침에 물 한 잔을 천천히 마시며 그날의 가장 중요한 일 하나만 정해보세요.",
    timeline: [
      {
        keyword: "정리의 달",
        advice: "미뤄둔 일 하나를 정리하고 하루 10분의 조용한 기록 습관을 들이면, 흔들리던 마음의 중심이 또렷해집니다.",
      },
      {
        keyword: "고요한 정착",
        advice: "정리한 습관이 자리를 잡는 석 달이에요. 조용히 이어온 기록과 루틴이 주변의 신뢰로 돌아오기 시작합니다.",
      },
      {
        keyword: "작은 결실",
        advice: "그동안 쌓아온 노력이 작은 결실로 보이기 시작해요. 서두르지 않고 지켜온 신뢰가 첫 번째 기회로 돌아옵니다.",
      },
      {
        keyword: "넓어지는 물결",
        advice: "머뭇거렸던 선택을 실행으로 옮기기 좋은 해예요. 배움과 정리에 투자한 시간이 든든한 밑천이 됩니다.",
      },
      {
        keyword: "깊어지는 지혜",
        advice: "직업이나 삶의 방향이 한 단계 깊어지는 전환점이 찾아와요. 그동안 쌓은 전문성이 사람들에게 인정받기 시작합니다.",
      },
      {
        keyword: "호수의 완성",
        advice: "5년 뒤의 모습은 지금보다 훨씬 넓고 안정된 자리에 서 있어요. 조용히 쌓아온 힘이 가장 큰 자산이 되는 시기입니다.",
      },
    ],
  },
  {
    key: "sun",
    title: "따뜻한 햇살 같은 포용력의 인상",
    summary:
      "눈을 웃을 때 시선이 부드럽게 퍼지고 볼의 윤곽이 둥글어, 함께 있으면 마음이 풀어지는 따뜻한 인상이에요. 사람을 끌어안는 기운이 커서 인복과 중년 이후의 안정감이 기대됩니다.",
    animal: {
      name: "강아지상",
      modifier: "해맑은",
      expression: "방긋 웃는 밝은 표정이라 보는 사람까지 기분이 좋아져요.",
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
    faceInsightLead:
      "관상의 따뜻한 불 기운이 '사람을 살리는 온기형'으로 풀이됩니다.",
    luckyTip: "감사한 사람에게 오늘 짧은 안부 메시지 한 통을 보내보세요.",
    timeline: [
      {
        keyword: "온기의 달",
        advice: "가까운 사람에게 먼저 안부를 전하고, 감사한 일 세 가지를 적는 습관이 한 달의 기분 좋은 흐름을 만들어요.",
      },
      {
        keyword: "온기가 번지는 석 달",
        advice: "전한 안부와 호의가 주변으로 퍼지는 시기예요. 꾸준히 챙긴 관계에서 따뜻한 도움과 기회가 돌아옵니다.",
      },
      {
        keyword: "인연의 싹",
        advice: "오래된 인연에서 반가운 연락이 오는 시기예요. 베푼 호의가 예상치 못한 곳에서 도움으로 돌아옵니다.",
      },
      {
        keyword: "햇살이 퍼지는 해",
        advice: "사람을 통해 새로운 기회가 열리는 해예요. 모임이나 소개 자리에 기분 좋게 나가 보면 뜻밖의 좋은 인연을 만납니다.",
      },
      {
        keyword: "풍요의 정원",
        advice: "가정과 일 모두에 안정이 자리 잡아요. 주변을 챙긴 만큼 따뜻한 결실이 따라오는 시기입니다.",
      },
      {
        keyword: "큰 나무 그늘",
        advice: "5년 뒤에는 많은 사람이 당신에게 기대어 쉬는 든든한 존재가 되어 있어요. 오늘의 온기가 그 미래를 만듭니다.",
      },
    ],
  },
  {
    key: "fox",
    title: "날카로운 지혜의 여우 같은 인상",
    summary:
      "얼굴선이 매끄럽고 시선의 초점이 빠르게 잡히는 세련된 인상이에요. 순간의 기회를 잡아내는 감각이 뛰어나고, 세상과 사람의 흐름을 읽는 눈이 밝습니다.",
    animal: {
      name: "여우상",
      modifier: "시크한",
      expression: "서늘하고 또렷한 눈빛, 시크한 표정이 매력을 더해요.",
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
    faceInsightLead:
      "관상의 예리한 금 기운이 '또렷한 실행형'으로 풀이됩니다.",
    luckyTip: "머릿속 생각을 종이에 적고, 당장 시작할 수 있는 것 하나에 표시해보세요.",
    timeline: [
      {
        keyword: "집중의 달",
        advice: "벌여둔 일 중 하나만 골라 마무리하고, 머릿속 생각을 매일 세 줄로 정리하면 기회를 잡는 감각이 더 날카로워져요.",
      },
      {
        keyword: "감각이 트이는 석 달",
        advice: "하나에 집중한 경험이 판단의 감각으로 이어지는 시기예요. 작은 성과를 확인하며 자신만의 속도를 다져보세요.",
      },
      {
        keyword: "감각의 결실",
        advice: "상황을 읽는 빠른 판단이 빛을 발해요. 모든 제안을 받기보다 내 것은 하나만 골라 집중할 때 성과가 커집니다.",
      },
      {
        keyword: "기회의 갈림길",
        advice: "여러 선택지가 오가는 한 해예요. 핵심에 집중하고 말을 아끼는 순간에 운이 따라옵니다.",
      },
      {
        keyword: "실력의 궤도",
        advice: "아이디어가 실질적인 성과와 수익으로 이어지는 궤도에 올라요. 믿을 수 있는 파트너와의 협업이 힘이 됩니다.",
      },
      {
        keyword: "빛나는 자리",
        advice: "5년 뒤에는 세련된 판단력과 실행력으로 분야 안에서 자리를 인정받아요. 그 센스를 주변과 나눌수록 그릇이 커집니다.",
      },
    ],
  },
  {
    key: "bear",
    title: "대지처럼 든든한 신뢰의 인상",
    summary:
      "얼굴의 골격이 단단하고 시선이 무게감 있어 곁에 있으면 자꾸 기대고 싶어지는 인상이에요. 말보다 행동으로 약속을 지키는 사람, 오래 봐도 변하지 않는 신뢰가 당신의 무기입니다.",
    animal: {
      name: "곰상",
      modifier: "걱정없는",
      expression: "느긋하고 편안한 표정이라 곁에 있으면 마음이 놓여요.",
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
    faceInsightLead:
      "관상의 묵직한 토 기운이 '기둥 같은 안정형'으로 풀이됩니다.",
    luckyTip: "오늘은 미뤄둔 정리 하나를 끝내보세요. 내 공간이 정돈되면 운도 함께 정돈됩니다.",
    timeline: [
      {
        keyword: "기초의 달",
        advice: "미뤄둔 정리 하나를 끝내고 매일 같은 시간에 일어나기처럼 작은 루틴을 지키면, 마음과 공간이 단단해집니다.",
      },
      {
        keyword: "뿌리 내리는 석 달",
        advice: "잡아 둔 루틴이 몸에 익으며 기초가 단단해지는 시기예요. 느려 보여도 한 걸음씩 쌓은 것이 오래갑니다.",
      },
      {
        keyword: "뿌리 내리는 시간",
        advice: "뿌리를 다지는 6개월이에요. 지금 하는 일을 멈추지 않고 이어가면 몸과 마음의 체력이 든든히 받쳐줍니다.",
      },
      {
        keyword: "내실의 해",
        advice: "화려함보다 내실이 빛나는 해예요. 실물 자산이나 자격처럼 시간이 지날수록 커지는 것에 에너지를 쏟으면 좋습니다.",
      },
      {
        keyword: "기둥이 되는 3년",
        advice: "맡은 일의 무게와 신뢰가 함께 커지는 시기예요. 조직이나 가족의 기둥 역할이 자연스럽게 따라옵니다.",
      },
      {
        keyword: "단단한 결실",
        advice: "5년 뒤에는 오래 쌓아온 신뢰가 든든한 자산이 되어 있어요. 서두르지 않은 것이 가장 큰 재산이 됩니다.",
      },
    ],
  },
  {
    key: "deer",
    title: "새벽 숲의 사슴 같은 청초한 인상",
    summary:
      "이목구비가 맑고 균형이 좋아 보는 사람마다 시선이 오래 머무는 인상이에요. 섬세한 감수성과 예술적인 소녀 감성이 살아 있어, 평범한 일상에서도 아름다움을 발견하는 재능이 있습니다.",
    animal: {
      name: "사슴상",
      modifier: "슬픈 눈망울의",
      expression: "촉촉한 눈망울에 아련한 표정이 더해져요.",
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
    faceInsightLead:
      "관상의 싱그러운 나무 기운이 '감성 성장형'으로 풀이됩니다.",
    luckyTip: "오늘 좋았던 순간 하나를 사진이나 짧은 글로 남겨보세요. 행운은 기록을 좋아해요.",
    timeline: [
      {
        keyword: "싹트는 달",
        advice: "좋았던 순간을 짧게라도 기록하고, 관심 있는 분야의 작은 결과물 하나를 만들어 보면 한 달의 운이 부드러워져요.",
      },
      {
        keyword: "싹이 자라는 석 달",
        advice: "기록하고 시도한 것들이 조금씩 모습을 드러내는 시기예요. 작은 결과물을 꾸준히 이어가 보세요.",
      },
      {
        keyword: "꽃피는 준비",
        advice: "준비해 온 것들이 모습을 드러내기 시작해요. 감각을 살린 시도가 주변의 좋은 반응으로 이어집니다.",
      },
      {
        keyword: "성장의 해",
        advice: "새로운 사람과 배움에 마음을 열면 예상치 못한 행운이 찾아와요. 작은 결과물을 꾸준히 세상에 내보이세요.",
      },
      {
        keyword: "우아한 도약",
        advice: "감수성이 곧 실력이 되는 분야에서 자리를 잡는 시기예요. 꾸준한 기록과 시도가 가장 큰 무기가 됩니다.",
      },
      {
        keyword: "감성의 결실",
        advice: "5년 뒤에는 자신의 감각으로 빚어낸 결과물이 단단한 결실로 남아 있어요. 맑은 기운이 주변까지 환하게 비춥니다.",
      },
    ],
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
  /** 생년월일을 입력하지 않았으면 null (관상 단독 데모) */
  birthDate: string | null;
  calendarType: "solar" | "lunar";
  birthTimeKnown: boolean;
}

const TIMELINE_HEADLINES: Array<(keyword: string) => string> = [
  (k) => `${k}, 중심을 세우는 한 달`,
  (k) => `${k}, 흐름이 자리 잡는 3개월`,
  (k) => `${k}, 흐름이 보이기 시작하는 6개월`,
  (k) => `${k}, 방향이 열리는 한 해`,
  (k) => `${k}, 인생의 전환점이 보이는 3년`,
  (k) => `${k}, 큰 그림이 완성되는 5년`,
];

const TIMELINE_FLOW_OFFSETS: number[][] = [
  [-5, -1, 2, 4],
  [-4, -1, 1, 4],
  [-3, 0, 2, 5],
  [-2, 1, 4, 6],
  [-1, 2, 5, 8],
  [0, 3, 6, 9],
];

function buildDemoTimelineDetail(
  index: number,
  archetype: Archetype,
  fortunes: AnalysisResult["fortunes"],
  saju: SajuSummary | null,
  focus: FocusId,
): string[] {
  switch (index) {
    case 0:
      return [
        archetype.luckyTip,
        FOCUS_ADVICE_SUFFIX[focus],
        `${archetype.keywords[0]}·${archetype.keywords[1]} 기운을 살려 이번 주에 꼭 해볼 작은 실천 하나를 정해보세요.`,
      ];
    case 1:
      return [
        `${fortunes.career.headline} — ${archetype.keywords[0]} 강점이 자리를 잡아가는 3개월이에요.`,
        "첫 달에 정한 습관이 두 달째에 몸에 익으며 일상의 리듬이 안정됩니다.",
        "한 분기 끝에는 그동안의 변화를 돌아보고 다음 계획을 가다듬어 보세요.",
      ];
    case 2:
      return [
        `${fortunes.career.headline} — ${archetype.keywords[2]} 강점이 서서히 드러나는 6개월이에요.`,
        `${fortunes.wealth.headline}: 작게 시작한 일이 꾸준함을 만나 작은 결실로 이어져요.`,
        "주변과의 신뢰가 가장 큰 자산이 됩니다. 중요한 약속은 메모해 두고 꼭 지켜보세요.",
      ];
    case 3:
      return [
        `${saju ? `${saju.thisYear.label}의 흐름 속에서` : "올해의 흐름 속에서"} ${fortunes.yearly.headline} — 그 기운이 한 해 동안 현실로 다가와요.`,
        `${fortunes.career.headline}: 일과 사업에서 ${archetype.keywords[0]} 강점이 인정받는 해예요.`,
        `${fortunes.love.headline}: 중요한 인연은 하반기로 갈수록 더 깊어질 수 있어요.`,
      ];
    case 4:
      return [
        "3년 안에 한 번은 일과 삶의 방향이 크게 바뀌는 대운 전환점이 찾아와요.",
        `${archetype.keywords[0]}과 ${archetype.keywords[1]}을 무기로 그 전환점을 준비하면 도약의 발판이 됩니다.`,
        `${fortunes.wealth.headline} 기운이 쌓여 중·장기 재물의 그릇이 넓어지는 시기예요.`,
      ];
    default:
      return [
        `5년 뒤 당신은 지금보다 한 단계 넓은 무대에서 ${archetype.energy}이 빚어낸 결실을 누리고 있어요.`,
        "가족·관계·일의 균형이 자리 잡으며 주변에서 신뢰받는 존재가 됩니다.",
        "지금의 선택이 5년 뒤의 삶을 만듭니다. 큰 그림을 천천히 그려보세요.",
      ];
  }
}

function buildDemoTimeline(params: {
  archetype: Archetype;
  saju: SajuSummary | null;
  fortunes: AnalysisResult["fortunes"];
  score: number;
  focus: FocusId;
  rng: () => number;
}): TimelineItem[] {
  const { archetype, saju, fortunes, score, focus, rng } = params;
  const scoreShift = [0, -1, 0, 1, 2, 3];
  const energy = archetype.energy;
  const teasers = [
    `${energy}을 살려 이번 달에 무엇을 해야 하는지 구체적으로 안내해요.`,
    `${energy}이 3개월 동안 어떤 자리로 이어지는지 미리 보여드려요.`,
    `${energy}이 6개월 동안 어떤 계기로 이어지는지 미리 보여드려요.`,
    "1년 뒤 당신의 자리와 관계, 재물의 흐름이 어디로 향하는지 담았어요.",
    "3년 뒤의 대운 전환점과 일·관계의 큰 변화를 짚어드려요.",
    "5년 뒤의 삶의 그릇과 가장 빛나는 자리를 미리 내다봐요.",
  ];

  return TIMELINE_SPEC.map((spec, index) => {
    const flavor = archetype.timeline[index] ?? {
      keyword: spec.fallbackKeyword,
      advice: spec.fallbackAdvice,
    };
    const periodScore = clampScore(
      score + scoreShift[index] + Math.floor((rng() - 0.5) * 8),
      60,
      98,
    );
    const flow = (TIMELINE_FLOW_OFFSETS[index] ?? TIMELINE_FLOW_OFFSETS[0]).map((offset) =>
      clampScore(periodScore + offset + Math.floor((rng() - 0.5) * 4), 55, 98),
    );
    return {
      key: spec.key,
      label: spec.label,
      range: spec.range,
      tier: spec.tier,
      locked: isTimelineLocked(spec),
      preopenFree: Boolean(spec.preopenFree && PREOPEN_FREE_3M),
      score: periodScore,
      keyword: flavor.keyword,
      headline: TIMELINE_HEADLINES[index](flavor.keyword),
      teaser: teasers[index],
      advice: flavor.advice,
      detail: buildDemoTimelineDetail(index, archetype, fortunes, saju, focus),
      flow,
    };
  });
}

export function buildDemoAnalysis(input: DemoBuildInput, saju: SajuSummary | null): AnalysisResult {
  const callName = input.name.endsWith("님") ? input.name : `${input.name}님`;
  const seed = hashString(
    `${input.name}|${input.birthDate ?? ""}|${input.calendarType}|${input.birthTimeKnown}|${input.focus}`,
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

  const yearly = saju
    ? {
        ...fortunes.yearly,
        advice: `올해는 ${saju.thisYear.label}이에요. ${fortunes.yearly.advice}`,
      }
    : fortunes.yearly;

  const elementSentence = saju
    ? saju.lackingElements.length > 0
      ? `일간 ${saju.dayMaster} 기준으로 ${saju.dominantElement} 기운이 가장 강하고, ${saju.lackingElements.join("·")} 기운은 상대적으로 옅은 사주예요. 부족한 기운은 주변 사람과 환경, 습관으로 채워가면 균형이 좋아집니다.`
      : `일간 ${saju.dayMaster} 기준으로 다섯 기운이 고르게 자리한 사주예요. 어느 한쪽으로 치우치지 않는 안정감이 강점입니다.`
    : "";

  const sajuInsight = saju
    ? `${archetype.sajuInsightLead} ${elementSentence} ${callName}의 관상에서 읽히는 인상과 사주의 흐름을 겹쳐보면, 타고난 성향을 살리면서 서두르지 않을 때 운이 가장 자연스럽게 열립니다.`
    : `${archetype.faceInsightLead} ${callName}의 관상에서 읽히는 이목구비와 기운을 겹쳐보면, 타고난 성향을 살리면서 자신만의 리듬을 지킬 때 운이 가장 자연스럽게 열립니다.`;

  const threeZones = {
    upper: clampScore(archetype.threeZones.upper + Math.floor((rng() - 0.5) * 6), 60, 98),
    middle: clampScore(archetype.threeZones.middle + Math.floor((rng() - 0.5) * 6), 60, 98),
    lower: clampScore(archetype.threeZones.lower + Math.floor((rng() - 0.5) * 6), 60, 98),
    comment: archetype.threeZones.comment,
  };

  const timeline = buildDemoTimeline({
    archetype,
    saju,
    fortunes: { ...fortunes, yearly },
    score,
    focus: input.focus,
    rng,
  });

  return {
    title: archetype.title,
    summary: `${callName}, ${archetype.summary}`,
    score,
    animal: {
      name: archetype.animal.name,
      modifier: archetype.animal.modifier,
      displayName: `${archetype.animal.modifier} ${archetype.animal.name}`,
      expression: archetype.animal.expression,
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
    timeline,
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
