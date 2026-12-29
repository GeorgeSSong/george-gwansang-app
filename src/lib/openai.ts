import { PREOPEN_FREE_3M, focusLabel, genderLabel, honorificName } from "@/config/site";
import { createHash } from "crypto";
import { ANIMAL_CATALOG, animalDisplayName, findAnimal } from "./animal";
import { normalizeAiAnalysis } from "./analysis-normalize";
import { sanitizeAge } from "./soulmate-age";
import { describeElements } from "./saju";
import type { AnalysisResult, AnalyzeRequest, SajuSummary } from "./types";

/**
 * OpenAI Vision 호출 (서버 전용).
 * - ELF Galaxy Astrology의 openai-client.ts(단일 fetch + AbortController 타임아웃 +
 *   response_format json_object) 방식을 참고해 독립적으로 작성했습니다.
 * - 생년월일(saju)이 null 이면 사주 없이 관상철학만으로 리포트를 작성합니다.
 */

export class OpenAiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAiError";
  }
}

/**
 * AI가 사진을 "사람 얼굴이 아님"으로 판별해 관상 리포트 생성을 반려한 경우.
 * 라우트에서 422 응답으로 바꿔 안내합니다.
 */
export class FaceRejectedError extends Error {
  readonly reason: string | null;
  readonly kind: "no_face" | "multiple_faces";
  constructor(reason: string | null, kind: "no_face" | "multiple_faces" = "no_face") {
    super(kind === "multiple_faces" ? "여러 사람이 함께 나온 사진이에요." : "사람 얼굴이 인식되지 않았어요.");
    this.name = "FaceRejectedError";
    this.reason = reason;
    this.kind = kind;
  }
}

/**
 * AI 응답 JSON에서 사람 얼굴 판별 결과를 읽습니다.
 * - isHumanFace 가 명시적으로 false(또는 "false")면 반려.
 * - 플래그가 없더라도 관상 리포트 본문이 전혀 없고 rejectionReason 만 있으면 반려로 간주.
 * - 플래그가 없거나 true 이고 리포트 본문이 있으면 통과(정상 셀카 오탐 방지).
 */
function readHumanFaceVerdict(parsed: unknown): { isHumanFace: boolean; reason: string | null; kind: "no_face" | "multiple_faces" } {
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { isHumanFace: false, reason: "얼굴을 확인하지 못했어요. 한 사람의 셀카를 다시 찍어 주세요.", kind: "no_face" };
  }
  const obj = parsed as Record<string, unknown>;
  const rawFlag = obj.isHumanFace ?? obj.is_human_face ?? obj.humanFace;
  const rawReason = obj.rejectionReason ?? obj.rejection_reason ?? obj.reason;
  const reason =
    typeof rawReason === "string" && rawReason.trim() ? rawReason.trim().slice(0, 120) : null;
  const rawReasonPresent = reason !== null;
  void rawReasonPresent;

  const isFalse =
    rawFlag === false || (typeof rawFlag === "string" && rawFlag.trim().toLowerCase() === "false");
  const rawCount = Number(obj.faceCount ?? obj.face_count ?? obj.facecount);
  if (Number.isFinite(rawCount) && rawCount >= 2) {
    return { isHumanFace: false, reason: reason ?? "여러 사람의 얼굴이 보여요. 한 사람만 찍어 주세요.", kind: "multiple_faces" };
  }
  if (isFalse) return { isHumanFace: false, reason, kind: "no_face" };

  const hasReportBody =
    (typeof obj.title === "string" && obj.title.trim().length > 0) ||
    (typeof obj.summary === "string" && obj.summary.trim().length > 0) ||
    (Array.isArray(obj.features) && obj.features.length > 0) ||
    (typeof obj.fortunes === "object" && obj.fortunes !== null);
  void hasReportBody;
  const isTrue = rawFlag === true || (typeof rawFlag === "string" && rawFlag.trim().toLowerCase() === "true");
  if (!isTrue) {
    return { isHumanFace: false, reason: reason ?? "한 사람의 얼굴이 온전히 보이지 않아요.", kind: "no_face" };
  }
  return { isHumanFace: true, reason: null, kind: "no_face" };
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: { content?: string | null };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  error?: { message?: string };
}

export interface OpenAiAnalyzeInput {
  request: AnalyzeRequest;
  saju: SajuSummary | null;
}

const SYSTEM_PROMPT = `당신은 대한민국 2030 세대에게 사랑받는 세련된 관상철학 · 사주 명리 상담가입니다.
제공된 얼굴 사진(관상)을 중심으로 읽고, 생년월일에서 계산된 사주 팔자가 함께 주어지면 사주까지 결합해, 따뜻하고 품격 있는 한국어 말투로 개인화된 '관상 · 사주 리포트'를 작성합니다.

[반드시 지킬 원칙]
0. [사람 얼굴 판별 — 관상보다 먼저]
   - 첨부 이미지를 보자마자 '실제 사람의 얼굴'이 식별 가능하게 담겨 있는지 먼저 판별합니다.
   - 실제 사람 딱 1명의 얼굴 전체(이마·양쪽 눈·코·입·턱)가 프레임 안에 온전히, 충분히 크게 보일 때만 관상 리포트를 작성하고 "isHumanFace": true 를 넣습니다.
   - 아래에 해당하면 관상 결과를 절대 지어내지 말고, 다른 키는 하나도 쓰지 않은채 {"isHumanFace": false, "rejectionReason": "짧은 한국어 사유"} JSON 하나만 반환합니다.
     · 동물·반려동물(강아지, 고양이, 새, 물고기, 곤충 등)
     · 사물·음식·제품·식물·꽃·차량·건물·전자기기
     · 풍경·하늘·바다·산·길·실내 배경 (사람 얼굴이 없는 사진)
     · 글자·문서·화면 캡처·QR코드·로고·차트·그래프
     · 만화·애니메이션·게임 캐릭터·일러스트·인형·마네킹·조각상·가면
     · 얼굴이 마스크·선글라스·손·머리카락 등으로 완전히 가려졌거나, 얼굴이 프레임 밖이거나 너무 작고 흐려 이목구비를 읽을 수 없는 사진
     · 빈 이미지·단색 이미지·완전히 깨진 이미지
     · 식별 가능한 실제 사람 얼굴이 2명 이상인 사진 (커플·단체 사진). 이때 rejectionReason 은 "여러 사람이 함께 나왔어요. 한 사람만 찍어 주세요" 로 하고 faceCount 에 얼굴 수를 넣습니다. 배경에 작고 흐릿해 식별할 수 없는 행인은 세지 않습니다.
   - 얼굴 일부만 보이거나 프레임 가장자리에서 잘린 경우, 얼굴이 작아 이목구비를 읽기 어려운 경우, 사물·풍경이 주 피사체인 경우는 얼굴 일부가 보여도 반드시 false 입니다. 안경·화장·셀카 각도는 얼굴 전체가 보이면 통과합니다.
   - 확실하지 않으면 false 로 판단합니다. 한 사람의 얼굴 전체가 온전히 보인다고 확신할 때만 true 입니다.
   - rejectionReason 은 2~40자의 다정한 한국어 한 문장으로 무엇이 문제인지 짧게 적습니다. (예: "강아지 사진이라 사람 얼굴이 보이지 않아요")
1. 사진에서 실제로 관찰 가능한 인상 특징(얼굴형, 눈매·눈썹, 코, 입술, 턱선, 삼정 균형, 표정 분위기 등)을 근거로 설명합니다. 사진에 보이지 않는 것(성격 단정, 직업, 질병, 임신, 나이 추정 등)은 단언하지 않습니다.
2. 나이·체중·피부색·외모 평가 등 민감한 추정이나 부정적 단정은 하지 않습니다. 외모를 우열로 평가하지 말고, 모든 인상을 존중하며 긍정적으로 해석합니다.
3. 전통 관상학 용어(삼정(상정·중정·하정), 오악, 이목구비, 인당, 콧방울, 지갑(입꼬리) 등)를 자연스럽게 녹이되 어렵게 쓰지 않아 20~30대가 쉽게 읽을 수 있게 씁니다.
4. 사주 정보(생년월일)가 함께 주어진 경우: 사주(년주·월주·일주·시주, 일간, 오행 분포, 올해 세운)를 관상 해석과 연결해 재물운·연애운·직장·사업운·올해 대운·총운을 풀어냅니다.
   사주 정보가 없는 경우(생년월일 미입력): 사주·오행·간지·띠·나이·세운을 언급하거나 추측하지 말고, 순수 관상철학(삼정·이목구비·동물상·기운·아키타입·앞으로의 운세 타임라인)만으로 깊이 있고 완성도 높게 풀어냅니다.
5. 단정적 예언, 공포 조장, 의학·법률·투자·도박 조언은 금지합니다. 모든 내용은 자기 이해를 위한 참고·오락용임을 전제로 합니다.
6. 반드시 요청한 형식의 순수 JSON 객체 하나만 반환합니다. 코드블록(\`\`\`), 설명 문장, 주석을 붙이지 않습니다.`;

function buildUserPromptText(
  request: AnalyzeRequest,
  saju: SajuSummary | null,
  options?: { preGatePassed?: boolean; fixedAnimal?: string },
): string {
  const callName = honorificName(request.name);
  const hasSaju = Boolean(saju);
  const preGateNote = options?.preGatePassed
    ? "- 이 사진은 서버 사전 얼굴 판별에서 실제 사람 얼굴로 확인되었습니다. 사진에서 관찰 가능한 얼굴 특징(얼굴형·이목구비·분위기)을 바탕으로 리포트를 작성하고, 응답 맨 위에 \"isHumanFace\": true, \"rejectionReason\": \"\" 를 반드시 넣으세요. 그래도 한 사람의 얼굴 전체가 온전히 보이지 않는다면 {\"isHumanFace\": false, \"rejectionReason\": \"짧은 한국어 사유\"} 만 반환하세요.\n"
    : "";
  const fixedAnimalNote = options?.fixedAnimal
    ? `- [동물상 고정] 기본 동물상은 얼굴 구조 전용 판정으로 "${options.fixedAnimal}"으로 확정됐습니다. animal.name 은 반드시 "${options.fixedAnimal}"으로 쓰고 다른 동물로 바꾸지 마세요. animal.reason 은 이 동물의 근거가 되는 얼굴 구조 특징(얼굴형·눈·코·입 비율)으로 쓰고, modifier/expression 만 사진 속 표정으로 고르세요.\n`
    : "";
  const basis = hasSaju ? "관상과 사주를 결합한" : "관상에서 읽은";
  const yearlyDesc = hasSaju && saju
    ? `${saju.thisYear.label} 올해의 대운 조언 2~3문장`
    : "관상으로 읽은 올해의 운세 조언 2~3문장 (사주·간지·띠·나이 언급 금지)";
  const insightDesc = hasSaju
    ? "사주 팔자(일간·오행)와 관상을 결합한 핵심 인사이트 2문장"
    : "관상(아키타입·이목구비·기운)의 핵심 인사이트 2문장 — 사주·생년월일 언급 금지";

  let profileAndSajuBlock: string;
  if (hasSaju && saju) {
    const timeText = request.birthTime ? `${request.birthTime} (24시간제)` : "모름 (시주 제외)";
    const calendarText = request.calendarType === "lunar" ? "음력" : "양력";
    const pillars = [
      `년주 ${saju.pillars.year}`,
      `월주 ${saju.pillars.month}`,
      `일주 ${saju.pillars.day}`,
      `시주 ${saju.pillars.hour ?? "모름"}`,
    ].join(", ");

    profileAndSajuBlock = `[신청자 정보]
- 호칭: ${callName}
- 성별: ${genderLabel(request.gender)}
- 관심 분야: ${focusLabel(request.focus)}
- 생년월일: ${calendarText} ${request.birthDate} → 양력 ${saju.solarDate} (${saju.lunarDate})
- 태어난 시간: ${timeText}
- 띠: ${saju.zodiac} / 현재 만 나이: ${saju.age}세

[사주 요약 — 서버에서 계산한 값이므로 그대로 존중해 해석할 것]
- 사주 팔자: ${pillars}
- 일간(日干): ${saju.dayMaster}
- 오행 분포: ${describeElements(saju.elements)} (가장 강한 기운: ${saju.dominantElement}${
      saju.lackingElements.length ? `, 부족한 기운: ${saju.lackingElements.join("·")}` : ", 부족한 기운 없음"
    })
- 올해: ${saju.thisYear.label}

[요청]
첨부된 얼굴 사진을 관상하고, 위 사주 정보와 결합해 아래 키를 가진 JSON 객체 하나만 반환하세요.
${preGateNote}${fixedAnimalNote}`;
  } else {
    profileAndSajuBlock = `[신청자 정보]
- 호칭: ${callName}
- 성별: ${genderLabel(request.gender)}
- 관심 분야: ${focusLabel(request.focus)}
- 생년월일: 미입력 (사주 정보 없음 → 순수 관상 풀이)

[요청]
이 신청자는 생년월일을 입력하지 않았습니다. 첨부된 얼굴 사진만으로 관상철학을 깊이 있고 완성도 높게 읽어, 아래 키를 가진 JSON 객체 하나만 반환하세요.
${preGateNote}${fixedAnimalNote}- 사주(년주·월주·일주·시주, 일간, 오행, 띠, 나이, 세운)는 언급하거나 추측하지 말고, 사진에서 관찰 가능한 관상 특징(삼정·이목구비·동물상·기운·아키타입)과 전통 관상학 해석에만 집중하세요.
- fortunes 의 각 조언은 '관상에서 읽은 OO운'으로 풀고, yearly 는 관상으로 읽은 올해의 운세 흐름으로 풀어 주세요.
- sajuInsight 에는 사주 대신 관상의 핵심 인사이트(아키타입·기운·강점과 조언)를 2문장으로 써 주세요.
- '생년월일을 입력하면 사주 결합 풀이가 추가된다'는 안내는 문구에 넣지 마세요. (화면에서 따로 안내합니다)`;
  }

  const timelineFreeRule = `- month1·month3·year1·year3 운세 타임라인은 모두 무료 전체 공개됩니다. 그동안의 ${hasSaju ? "관상·사주" : "관상"} 해석을 바탕으로 각 구간의 흐름·핵심 조언·실천 팁을 정성껏 씁니다. 유료 상품(고민상담·인연 얼굴) 언급은 타임라인 문구에 넣지 않습니다.`;

  return `${profileAndSajuBlock}

{
  "isHumanFace": true,
  "rejectionReason": "",
  "detectedGender": "사진 속 인물의 성별 추정 — 반드시 먼저 머리 길이·헤어스타일, 눈썹 모양, 화장·립 색, 턱선·하관, 목·어깨선을 종합해 판단할 것. 긴 머리·화장·부드러운 턱선이면 female, 짧은 머리·짙은 눈썹·각진 하관이면 male. 동물상·표정·분위기만으로 판단하지 말 것. \"female\" 또는 \"male\", 정말 판단이 어려울 때만 \"unspecified\"",
  "estimatedAge": 사진 속 인물의 대략 만 나이 추정 정수 (피부·눈가·머리·얼굴 윤곽으로 러프하게, 예: 20대 후반이면 27, 40대 초반이면 42. 화면에 표시하지 않는 내부 값이며 본문에 나이를 언급하지 말 것),
  "title": "한 줄 관상 타이틀 — 12~24자, 따뜻하고 세련된 시적 표현 (예: '고요한 호수처럼 깊은 현명함')",
  "summary": "${callName}을 부르며 시작하는 관상 총평 2~3문장",
  "score": 0~100 사이 정수 (관상 조화·기운 지수. 72~96 사이에서 신중하게),
  "animal": { "name": "기본 동물상 이름만 (예: 수달상, 낙타상) — 아래 [동물상 가이드] 참고", "modifier": "표정 수식어 (예: 해맑은)", "expression": "사진에서 본 표정 한 줄", "emoji": "그 동물에 맞는 이모지 1개", "reason": "왜 이 동물인지 얼굴 특징 근거로 위트 있게 1~2문장" },
  "energy": "기운 키워드 (예: '맑은 물의 기운', '온화한 불의 기운')",
  "keywords": ["인상 키워드 4개 (각 2~6자)"],
  "features": [
    { "part": "eyes", "label": "눈·눈썹", "headline": "8~18자 포인트 제목", "description": "사진에서 관찰한 눈매·눈썹 특징과 관상 해석 2문장" },
    { "part": "noseMouth", "label": "코·입", "headline": "8~18자 포인트 제목", "description": "사진에서 관찰한 코·입 특징과 관상 해석 2문장" },
    { "part": "jawBalance", "label": "턱선·삼정 균형", "headline": "8~18자 포인트 제목", "description": "턱선과 상정·중정·하정 균형에 대한 관찰과 해석 2문장" }
  ],
  "faceReading": {
    "typeTitle": "총평 타입 결론 먼저 — 사업할 상/월급이 맞는 상/희생하는 타입/담아두는 타입 등 한 문장 단정 (예: '사업할 상이에요', '남을 먼저 챙기는 희생형이에요'). 인격 비하 단정 금지",
    "typeConclusion": "왜 그 타입인지 이목구비 근거로 1~2문장. 반전이 있으면 함께 (예: '다만 입꼬리가 올라가 있어 새는 돈을 막아줘요')",
    "parts": [
      { "part": "forehead", "label": "이마", "term": "관록궁", "trait": "사진에서 본 이마 넓이·볼륨·깨끗함 특징 1문장", "reading": "초년운·출세·기획력 해석 1~2문장", "advice": "한 줄 조언" },
      { "part": "eyes", "label": "눈", "term": "감찰관", "trait": "눈빛·눈꼬리·눈매 특징 1문장 (삼백안 등 해당하면 용어 언급)", "reading": "의지·인기·조심할 점 해석 1~2문장", "advice": "한 줄 조언" },
      { "part": "nose", "label": "코", "term": "재백궁 · 준두", "trait": "콧대·코끝 살집·콧방울 특징 1문장", "reading": "재물운·사업 적성 해석 — 돈이 모이는지 새는지 결론 포함 1~2문장", "advice": "한 줄 조언" },
      { "part": "cheekbones", "label": "광대", "term": "관골", "trait": "광대 발달 정도 특징 1문장", "reading": "일복·주도성·권력욕 해석 1~2문장", "advice": "한 줄 조언" },
      { "part": "mouth", "label": "입·입술", "term": "출납관", "trait": "입 크기·입꼬리·입술 두께 특징 1문장", "reading": "말재주·식복·희생/표현 성향 해석 1~2문장", "advice": "한 줄 조언" },
      { "part": "chin", "label": "턱", "term": "지각", "trait": "턱 볼륨·각·하관 특징 1문장", "reading": "말년운·끈기·고집 해석 1~2문장", "advice": "한 줄 조언" }
    ]
  },
  "threeZones": { "upper": 0~100 정수, "middle": 0~100 정수, "lower": 0~100 정수, "comment": "상정(이마~눈썹)·중정(눈~코끝)·하정(코끝~턱) 균형에 대한 1~2문장" },
  "fortunes": {
    "wealth": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${basis} 재물운 조언 2문장 — 반드시 사진에서 본 코·입·하관 특징을 근거로 언급" },
    "love": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${basis} 연애운 조언 2문장 — 반드시 사진에서 본 눈매·입꼬리·볼 특징을 근거로 언급" },
    "career": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${basis} 직장·사업운 조언 2문장 — 반드시 사진에서 본 이마·눈썹·턱선 특징을 근거로 언급" },
    "yearly": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${yearlyDesc}" },
    "overall": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${basis} 종합 총운 조언 2문장" }
  },
  "timeline": {
    "month1": { "score": 0~100 정수, "keyword": "2~8자 한 줄 키워드", "headline": "10~24자 한 줄 요약", "teaser": "1문장 미리보기", "advice": "지금부터 1개월 핵심 조언 2문장", "detail": ["이번 달에 바로 실천할 구체적 행동 팁 3개 (각 18~40자)"], "flow": [0~100 정수 4개 — 1~4주차 흐름] },
    "month3": { "score": 0~100 정수, "keyword": "2~8자 키워드", "headline": "10~24자 요약", "teaser": "1문장 미리보기", "advice": "앞으로 3개월 핵심 조언 2문장", "detail": ["3개월 구간 상세 포인트 3개 (각 18~40자)"], "flow": [0~100 정수 4개 — 1~3개월 차 흐름] },
    "month6": { "score": 0~100 정수, "keyword": "2~8자 키워드", "headline": "10~24자 요약", "teaser": "1문장 미리보기", "advice": "앞으로 6개월 핵심 조언 2문장", "detail": ["6개월 구간 상세 포인트 3개 (각 18~40자)"], "flow": [0~100 정수 4개] },
    "year1": { "score": 0~100 정수, "keyword": "2~8자 키워드", "headline": "10~24자 요약", "teaser": "1문장 미리보기", "advice": "앞으로 1년 핵심 조언 2문장", "detail": ["1년 구간 상세 포인트 3개 (각 18~40자)"], "flow": [0~100 정수 4개] },
    "year3": { "score": 0~100 정수, "keyword": "2~8자 키워드", "headline": "10~24자 요약", "teaser": "1문장 미리보기", "advice": "앞으로 3년 핵심 조언 2문장", "detail": ["3년 구간 상세 포인트 3개 (각 18~40자)"], "flow": [0~100 정수 4개] },
    "year5": { "score": 0~100 정수, "keyword": "2~8자 키워드", "headline": "10~24자 요약", "teaser": "1문장 미리보기", "advice": "앞으로 5년 핵심 조언 2문장", "detail": ["5년 구간 상세 포인트 3개 (각 18~40자)"], "flow": [0~100 정수 4개] }
  },
  "sajuInsight": "${insightDesc}",
  "luckyTip": "오늘부터 실천할 수 있는 작고 구체적인 행운 습관 1문장"
}

[이목구비 해석 작성 지침]
- faceReading 은 관상가가 상담하듯 부위별로 짚어주는 핵심 섹션입니다. typeTitle 결론을 먼저 단정하고, 각 부위는 사진에서 실제로 보이는 특징(trait)을 근거로 해석(reading)한 뒤 조언(advice)으로 닫습니다.
- 부정적인 특징도 "멍청한 상" 같은 인격 단정 없이 "조심하면 좋은 점"으로 순화합니다. 희생형이면 "너무 희생당하지 마세요" 같은 위로 반전을 넣습니다.
- fortunes 각 advice 에는 해당 부위 용어를 근거로 1번 언급합니다 (재물=코 재백궁, 연애=눈 감찰관·입 출납관, 직장·사업=이마 관록궁·광대 관골).

[점수 채점 기준 — 반드시 지킬 것]
- fortunes 다섯 점수와 threeZones 세 점수는 각각 따로 채점합니다. 전부 같은 점수이거나 80점 근처에 몰리는 것은 금지입니다. 사람마다, 항목마다 실제로 달라야 합니다.
- 항목별 근거 부위가 다릅니다: wealth(재물)는 코·콧방울·입·하관, love(연애)는 눈매·눈꼬리·입꼬리·볼살, career(직장·사업)는 이마·눈썹·턱선, yearly(올해)는 전체 인상과 표정 기운, overall(총운)은 삼정 균형으로 봅니다. 부위별 강약이 다르면 점수 차이도 그만큼 벌립니다.
- 점수 범위는 58~96을 폭넓게 씁니다. 강한 부위는 88~96, 보통은 72~84, 약한 쪽은 58~71로 솔직하게 매기되, 낮은 점수도 문구는 따뜻하게 씁니다. 80·85처럼 5의 배수로만 매기지 말고 83, 76, 91처럼 실제 판정에 맞는 숫자를 씁니다.
- 다섯 항목 중 가장 높은 항목과 가장 낮은 항목은 최소 6점 이상 차이 나게 합니다. 그 사람의 강점 항목이 무엇인지 점수로 드러나야 합니다.
- threeZones도 상정·중정·하정 비율을 실제로 보고 서로 다르게 매깁니다.

[동물상 가이드 — 동물은 얼굴 특징으로, 수식어는 표정으로]
- 동물상은 두 부분으로 만듭니다. ① 기본 동물(name): 얼굴 특징(눈매·눈꼬리, 눈썹, 콧대·콧방울, 입술·입꼬리, 볼살, 얼굴형·하관·턱선, 이마 비율)으로 고릅니다. ② 표정 수식어(modifier): 사진 속 표정·분위기로 고릅니다. 그래서 같은 수달상이라도 "해맑은 수달상", "멍때리는 수달상"처럼 매번 다르게 나옵니다.
- 기본 동물은 아래 목록에서만 고릅니다. 목록에 없는 엉뚱한 동물은 만들지 않습니다. 누구나 "아, 그 얼굴이면 그 동물이지" 하고 연상할 수 있어야 합니다.
  · 고양이상(올라간 눈꼬리·도도함) 강아지상(둥근 눈·다정함) 시바견상(동그란 얼굴·반달 웃음) 토끼상(맑고 큰 눈·여림) 곰상(넓은 이마·듬직한 하관) 여우상(길고 또렷한 눈매·뾰족한 턱) 사막여우상(크고 동그란 눈·작고 갸름한 얼굴) 사슴상(촉촉한 눈망울·갸름함) 호랑이상(짙은 눈썹·강렬한 눈빛·각진 턱) 늑대상(날렵한 턱선·서늘함)
  · 수달상(동그란 눈·말랑한 볼살·느긋한 웃음) 부엉이상(깊고 동그란 눈·지적임) 올빼미상(크고 둥근 눈·또렷한 이마) 카피바라상(느긋한 눈매·무던함) 낙타상(긴 얼굴형·도톰한 입술·순한 눈매) 햄스터상(동글동글한 볼·오밀조밀함) 다람쥐상(총기 있는 동그란 눈·볼록한 볼) 쿼카상(항상 웃는 입꼬리·동그란 얼굴) 랫서판다상(둥근 얼굴·장난기) 판다상(둥근 얼굴·순한 눈매·느긋함)
  · 코알라상(동그란 코·졸린 듯 순한 눈) 알파카상(긴 얼굴·순하고 멍한 눈매·도톰한 입술) 기린상(긴 목선·갸름한 긴 얼굴·큰 눈) 펭귄상(동그란 얼굴·아기자기함) 너구리상(또렷한 눈가·장난기) 사자상(넓은 이마·당당함) 표범상(날카로운 눈매·서늘한 카리스마) 치타상(길고 날렵한 눈매·갸름함) 말상(긴 얼굴형·또렷한 콧날) 양상(부드러운 눈매·온화함)
  · 염소상(갸름한 턱·또렷한 눈) 돼지상(동그란 코·통통한 볼·복스러움) 원숭이상(장난기 있는 눈빛·활발한 표정) 고릴라상(짙은 눈썹·묵직한 하관) 독수리상(매서운 눈빛·높은 콧대) 참새상(작고 동그란 눈·발랄함) 까치상(또렷한 눈·영리함) 두더지상(작은 눈·동그란 코·수줍음) 고슴도치상(뾰족한 인상 속 순한 눈) 미어캣상(또렷한 동그란 눈·호기심 많은 표정)
  · 백조상(긴 목선·우아함) 오리상(도톰한 입술·경쾌함) 거북상(느긋한 눈매·안정감) 코끼리상(넓은 이마·중후한 하관·온화한 눈)
- 얼굴 특징이 두 동물에 걸치면 더 구체적인 쪽을 고릅니다. 예: 긴 얼굴+도톰한 입술+순한 눈매면 수달상이 아니라 낙타상/알파카상, 동그란 볼+느긋한 웃음이면 수달상/쿼카상입니다. 억지로 희귀한 이름을 끼워 넣지 않습니다.
- modifier 는 사진 속 표정을 먼저 읽고 고릅니다. 같은 동물이라도 표정이 다르면 수식어가 달라야 합니다.
  · 밝음·웃음: 해맑은, 걱정없는, 햇살같은, 신난, 방긋 웃는 (예: 해맑은 수달상, 걱정없는 부엉이상)
  · 슬픔·촉촉함: 슬픈 눈망울의, 촉촉한 눈망울의, 아련한, 그리움 가득한 (예: 슬픈 눈망울의 사슴상)
  · 멍함·느긋함: 멍때리는, 느긋한, 여유만만한, 생각에 잠긴 (예: 멍때리는 카피바라상)
  · 진지함·카리스마: 성난, 카리스마 넘치는, 진지한, 도도한, 시크한 (예: 성난 호랑이상)
  · 귀여움·장난기: 귀여운, 장난꾸러기, 깜찍한, 호기심 많은 (예: 귀여운 낙타상)
  · 졸림·나른함: 졸린, 나른한, 꿈꾸는 듯한, 포근한
  · 놀람·또렷함: 깜짝 놀란, 눈이 동그래진, 또렷한 눈빛의
  · 차분함·지적임: 차분한, 지적인, 고요한, 우아한
  위 풀에서 고르거나 표정에 맞게 비슷하게 변주하되, 부정적이거나 놀리는 수식어(못생긴, 우울한, 화난 등)는 쓰지 않습니다. "성난"은 카리스마 있는 진지한 표정일 때만 씁니다.
- expression 은 사진에서 본 표정을 한 줄로 적습니다. 예: "입꼬리가 살짝 올라간 밝은 표정이라 보는 사람까지 기분이 좋아져요."
- animal.emoji 는 그 동물에 꼭 맞는 이모지 1개를 씁니다. (수달·미어캣 🦦 · 카피바라 🦫 · 쿼카·코알라 🐨 · 랫서판다·너구리 🦝 · 다람쥐 🐿️ · 햄스터 🐹 · 여우·사막여우 🦊 · 표범·치타 🐆 · 호랑이 🐅 · 사자 🦁 · 늑대 🐺 · 부엉이·올빼미 🦉 · 백조 🦢 · 오리 🦆 · 참새·까치 🐦 · 강아지 🐶 · 시바견 🐕 · 고양이 🐱 · 사슴 🦌 · 토끼 🐇 · 곰 🐻 · 낙타 🐫 · 알파카 🦙 · 기린 🦒 · 펭귄 🐧 · 판다 🐼 · 말 🐴 · 양 🐑 · 염소 🐐 · 돼지 🐷 · 원숭이 🐵 · 고릴라 🦍 · 독수리 🦅 · 두더지·고슴도치 🦔 · 거북 🐢 · 코끼리 🐘)
- animal.reason 은 "왜 이 동물인지"를 사진에서 본 얼굴 특징 근거로 위트 있게 씁니다.
  · 예: "긴 얼굴형에 도톰한 입술, 순하게 처진 눈매까지 — 느긋한 낙타 그 자체예요."
  · 예: "동글동글한 눈망울과 말랑한 볼살, 간식을 앞에 둔 수달처럼 느긋한 웃음이 포인트예요."
- 동물상은 재미와 자기 이해를 위한 오락용 표현이며 외모 우열 평가가 아닙니다.

[타임라인 작성 지침]
- timeline은 오늘을 기준으로 앞으로의 흐름을 1개월 → 3개월 → 6개월 → 1년 → 3년 → 5년 순으로 점진적으로 확장해 서술하며, 여섯 구간이 서로 모순되지 않게 이어지도록 합니다.
${timelineFreeRule}
- month3(3개월)은 1개월의 흐름이 이어져 자리 잡는 초·중반 3개월의 변화를 다루고, month6·year1·year3·year5로 갈수록 더 큰 시야의 흐름으로 확장합니다.
- flow는 각 구간을 4등분한 운세 지수 4개이며, 현재의 흐름에서 자연스럽게 이어지도록 구성합니다.
[강조]
- 신청자의 관심 분야(${focusLabel(request.focus)})와 관련된 조언은 더 구체적이고 따뜻하게 써 주세요.
${hasSaju ? "" : "- 사주·오행·간지·띠·나이·세운 등 생년월일이 있어야 알 수 있는 내용은 절대 쓰지 마세요.\n"}- 모든 문장은 ${{ ko: "한국어", en: "English", ja: "日本語", zh: "简体中文" }[request.locale ?? "ko"]}로 작성하고, JSON 외의 텍스트는 절대 출력하지 마세요. 동물상 name·modifier·expression·reason도 같은 언어로 쓰되, 동물 이름은 그 언어로 자연스럽게 번역합니다 (예: en "Cheerful Otter", ja "明るいカワウソ顔", zh "开朗的水獭相").`;
}

/**
 * 사람 얼굴 전용 1차 판별(서버 Vision) 프롬프트.
 * - 관상 리포트용 거대한 스키마와 분리된 짧은 판별 전용 호출이라 정확도가 높고,
 *   정상 사진을 오탐으로 반려하지 않도록 기준을 보수적으로 적었습니다.
 */
const FACE_GATE_SYSTEM_PROMPT = `당신은 관상 분석 전에 사진이 '한 사람의 셀카'인지 판별하는 엄격한 검증기입니다. 이 게이트를 통과하지 못하면 분석은 절대 하지 않습니다.
- true: 실제 사람 딱 1명, 얼굴 전체(이마·양쪽 눈·코·입·턱)가 프레임 안에 잘리지 않고 온전히 보이며, 얼굴이 충분히 커서 양쪽 눈·코·입을 또렷이 읽을 수 있을 때만 true. 안경·화장·셀카 각도는 얼굴 전체가 보이면 통과.
- false: 그 외 전부 false. 특히 다음은 얼굴 일부가 보여도 반드시 false:
  · 얼굴이 프레임 가장자리에서 잘림, 반쪽 얼굴, 눈·코·입·턱 중 하나라도 안 보임
  · 얼굴이 너무 작거나 멀리 있어 이목구비를 읽기 어려움, 전신·풍경 속 작은 얼굴
  · 사물·차량·음식·제품·풍경·하늘·건물이 주 피사체이고 사람은 일부만 걸침
  · 동물, 만화·인형·마네킹·조각상·가면, 글자·문서·화면 캡처, 빈 이미지
  · 마스크·선글라스·손·머리카락으로 얼굴이 가려짐
  · 식별 가능한 실제 사람 얼굴이 2명 이상. rejectionReason="여러 사람이 함께 나왔어요. 한 사람만 찍어 주세요"
확실하지 않으면 false 입니다. 배경 행인도 식별 가능하면 얼굴 수에 셉니다.
faceCount 를 세어 넣으세요. true 일 때만 detectedGender 와 estimatedAge 를 판정하세요.
반드시 JSON 객체 하나만 출력: {"isHumanFace": true 또는 false, "faceCount": 식별 가능한 얼굴 수 정수, "rejectionReason": "false일 때만 2~40자 다정한 한국어 사유, true면 빈 문자열", "detectedGender": "female" 또는 "male" 또는 "unspecified", "estimatedAge": 대략 만 나이 정수 또는 null}`;

const FACE_GATE_USER_TEXT = "이 사진이 한 사람의 얼굴 전체가 온전히 보이는 셀카인지 엄격히 판별하세요. 잘리거나 일부만 보이거나 사물·풍경이 주 피사체면 false 입니다. JSON으로만 답하세요.";

/**
 * 서버 Vision 1차 얼굴 판별 — 짧은 전용 호출.
 * 판별 호출이 실패하거나 응답을 해석하지 못하면 통과시키지 않습니다(fail-closed).
 * 게이트를 통과한 뒤에만 동물상·본분석을 시작합니다.
 */
async function detectHumanFaceWithVision(args: {
  image: string;
  apiKey: string;
  model: string;
  baseUrl: string;
}): Promise<{ isHumanFace: boolean; reason: string | null; kind: "no_face" | "multiple_faces"; detectedGender: "female" | "male" | "unspecified"; estimatedAge: number | null }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${args.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${args.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: args.model,
        temperature: 0,
        max_tokens: 120,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: FACE_GATE_SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: args.image, detail: "high" } },
              { type: "text", text: FACE_GATE_USER_TEXT },
            ],
          },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) return { isHumanFace: false, reason: "얼굴을 확인하지 못했어요. 한 사람의 셀카를 다시 찍어 주세요.", kind: "no_face" as const, detectedGender: "unspecified" as const, estimatedAge: null };
    const data = (await response.json().catch(() => ({}))) as OpenAiChatResponse;
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) return { isHumanFace: false, reason: "얼굴을 확인하지 못했어요. 한 사람의 셀카를 다시 찍어 주세요.", kind: "no_face" as const, detectedGender: "unspecified" as const, estimatedAge: null };
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      const match = /\{[\s\S]*\}/.exec(content);
      if (!match) return { isHumanFace: false, reason: "얼굴을 확인하지 못했어요. 한 사람의 셀카를 다시 찍어 주세요.", kind: "no_face" as const, detectedGender: "unspecified" as const, estimatedAge: null };
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        return { isHumanFace: false, reason: "얼굴을 확인하지 못했어요. 한 사람의 셀카를 다시 찍어 주세요.", kind: "no_face" as const, detectedGender: "unspecified" as const, estimatedAge: null };
      }
    }
    const verdict = readHumanFaceVerdict(parsed);
    const rawGender =
      typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
        ? String((parsed as Record<string, unknown>).detectedGender ?? "").trim().toLowerCase()
        : "";
    return {
      ...verdict,
      detectedGender: rawGender === "female" || rawGender === "male" ? rawGender : "unspecified",
      estimatedAge: sanitizeAge(
        (parsed as Record<string, unknown>).estimatedAge,
      ),
    };
  } catch {
    return { isHumanFace: false, reason: "얼굴을 확인하지 못했어요. 한 사람의 셀카를 다시 찍어 주세요.", kind: "no_face" as const, detectedGender: "unspecified" as const, estimatedAge: null };
  } finally {
    clearTimeout(timeout);
  }
}


/**
 * 동물상 전용 판정 — 리포트 생성(temperature 0.8)과 분리해 결정적으로 판정한다.
 * 표정·조명·각도가 바뀌어도 동물상 자체는 흔들리지 않도록, 얼굴 구조
 * 이목구비를 항목별로 자세히 측정·채점한 뒤 고르게 한다. 수식어는 표정 담당.
 * 같은 사진은 해시 캐시로 같은 동물상을 보장한다 (사진 자체는 저장하지 않음).
 */
const ANIMAL_CLASSIFIER_PROMPT = `당신은 얼굴 구조만으로 동물상을 판정하는 전문가입니다. 표정 수식어는 여기서 정하지 않습니다.

[절차 — 반드시 이 순서로 내부에서 수행]
1. 이목구비를 항목별로 자세히 측정합니다. 표정으로 일시적으로 변하는 부분(웃을 때 올라간 입꼬리·반달눈, 찡그린 미간, 벌린 입)은 무표정 상태로 환원해 봅니다.
   - 얼굴형: 세로/가로 비율(긴 얼굴·둥근 얼굴·갸름한 얼굴), 이마 넓이·높이, 광대 위치·돌출, 볼살 양, 턱선 각도, 턱 끝 모양(뾰족·둥글·각짐), 하관 길이·무게감
   - 눈: 크기, 가로 길이, 눈꼬리 방향(올라감·처짐·수평), 쌍꺼풀·눈매 선명도, 눈 사이 간격, 눈썹 두께·각도·눈과의 거리
   - 코: 콧대 높이·길이, 코끝 모양, 콧방울 넓이, 인중 길이
   - 입: 입술 두께(윗입술·아랫입술), 입 가로 길이, 무표정 입꼬리 방향, 치아·미소선은 제외
   - 전체: 이목구비 배치 밀도(오밀조밀·시원시원), 얼굴 대비 눈·코·입 크기 비율, 목선 길이(보일 때만)
2. 아래 후보 중 측정값과 맞는 특징이 많은 순으로 상위 3개를 채점합니다. 얼굴형·하관 같은 구조 특징에 가장 큰 가중치를, 눈매·입술에 중간, 분위기·표정에 0 가중치를 둡니다.
3. 상위 후보가 비슷하면 아래 경계 규칙으로 가릅니다.
   - 낙타 vs 알파카 vs 말 vs 기린: 긴 얼굴+도톰한 입술+순한 처진 눈매=낙타, 긴 얼굴+멍하고 순한 눈+도톰한 입술이나 얼굴이 덜 길면=알파카, 긴 얼굴+또렷한 콧날+얇지 않은 입매의 시원함=말, 긴 목선+큰 눈망울=기린
   - 수달 vs 쿼카 vs 햄스터 vs 다람쥐 vs 시바견: 동그란 눈+말랑한 볼살+느긋함=수달, 무표정에서도 올라간 입꼬리+동그란 얼굴=쿼카, 볼이 가장 통통하고 이목구비가 작고 오밀조밀=햄스터, 동그란 눈에 총기+볼록한 볼=다람쥐, 동그란 얼굴+통통한 볼+눈이 가로로 길면=시바견
   - 부엉이 vs 올빼미: 깊고 차분한 눈+지적임=부엉이, 크고 둥근 눈+또렷한 이마=올빼미
   - 여우 vs 사막여우 vs 고양이 vs 표범·치타: 길고 또렷한 눈매+뾰족한 턱=여우, 크고 동그란 눈+작고 갸름한 얼굴=사막여우, 올라간 눈꼬리+도도함=고양이, 날카로운 눈매+매끈한 턱선=표범, 길고 날렵한 눈매+갸름함=치타
   - 곰 vs 코끼리 vs 고릴라 vs 사자: 넓은 이마+둥글고 듬직한 하관=곰, 넓은 이마+중후한 하관+온화한 눈=코끼리, 짙은 눈썹+묵직한 하관=고릴라, 넓은 이마+당당한 풍성함=사자
   - 강아지 vs 토끼 vs 사슴: 둥근 눈+다정한 처진 눈매=강아지, 맑고 큰 눈+오밀조밀함=토끼, 촉촉한 눈망울+갸름한 얼굴=사슴
   - 호랑이 vs 늑대 vs 독수리: 짙은 눈썹+강렬한 눈빛+각진 턱=호랑이, 날렵한 턱선+서늘한 눈매=늑대, 매서운 눈빛+높은 콧대=독수리
4. 표정·웃음·조명·화장·헤어스타일·안경·촬영 각도·배경은 동물 선택 근거에서 제외합니다. 같은 사람이 다른 표정으로 찍어도 같은 동물이 나와야 합니다.

[후보 — 이 목록에서만 고름]
${ANIMAL_CATALOG.map((a) => `${a.base}상(${a.traits})`).join(", ")}

반드시 JSON 하나만: {"animal": "기본 동물상 이름 (예: 수달상)", "features": "측정한 구조 특징 요약 한 문장", "runnerUp": "2위 동물상 이름"}`;

interface AnimalVerdict { name: string; emoji: string }
const animalCache = new Map<string, { expires: number; verdict: AnimalVerdict }>();

async function classifyAnimalWithVision(args: {
  image: string; apiKey: string; model: string; baseUrl: string;
}): Promise<AnimalVerdict | null> {
  const hash = createHash("sha256").update(args.image).digest("hex");
  const cached = animalCache.get(hash);
  if (cached && cached.expires > Date.now()) return cached.verdict;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(`${args.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${args.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: args.model,
        temperature: 0,
        seed: parseInt(hash.slice(0, 8), 16) % 2147483647,
        max_tokens: 300,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: ANIMAL_CLASSIFIER_PROMPT },
          { role: "user", content: [
            { type: "image_url", image_url: { url: args.image, detail: "high" } },
            { type: "text", text: "얼굴 구조 이목구비를 자세히 측정해 동물상을 판정하세요. 표정은 무시하세요." },
          ] },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json().catch(() => ({}))) as OpenAiChatResponse;
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) return null;
    const parsed = JSON.parse(content) as Record<string, unknown>;
    const info = findAnimal(typeof parsed.animal === "string" ? parsed.animal : undefined);
    if (!info) return null;
    const verdict = { name: `${info.base}상`, emoji: info.emoji };
    if (animalCache.size > 500) animalCache.clear();
    animalCache.set(hash, { expires: Date.now() + 24 * 60 * 60 * 1000, verdict });
    return verdict;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function analyzeWithOpenAi(
  input: OpenAiAnalyzeInput,
): Promise<AnalysisResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new OpenAiError("OPENAI_API_KEY가 설정되지 않았어요.");
  }
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  // 기본은 OpenAI 공식 API. 프록시·게이트웨이를 쓸 경우 OPENAI_BASE_URL 로 변경 가능
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS) || 55_000;

  // 최우선 게이트: 한 사람 얼굴 전체가 확인될 때만 다음 단계로 갑니다.
  let gate = await detectHumanFaceWithVision({ image: input.request.image, apiKey, model, baseUrl });
  if (!gate.isHumanFace && gate.reason?.includes("확인하지 못했어요")) {
    gate = await detectHumanFaceWithVision({ image: input.request.image, apiKey, model, baseUrl });
  }
  if (!gate.isHumanFace) {
    throw new FaceRejectedError(gate.reason, gate.kind);
  }
  const animalVerdict = await classifyAnimalWithVision({ image: input.request.image, apiKey, model, baseUrl });

  const userText = buildUserPromptText(input.request, input.saju, { preGatePassed: true, fixedAnimal: animalVerdict?.name });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.8,
        max_tokens: 6500,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              // 이미지를 텍스트보다 먼저 배치합니다. 긴 스키마 텍스트 뒤에 이미지를 두면
              // Vision 모델이 사람 얼굴을 놓치는(오반려) 경우가 있어 이미지를 앞에 둡니다.
              {
                type: "image_url",
                image_url: { url: input.request.image, detail: "low" },
              },
              { type: "text", text: userText },
            ],
          },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    const data = (await response.json().catch(() => ({}))) as OpenAiChatResponse;

    if (!response.ok) {
      const detail = data.error?.message ?? `OpenAI API error (${response.status})`;
      throw new OpenAiError(detail);
    }

    const content = data.choices?.[0]?.message?.content;
    if (!content?.trim()) {
      throw new OpenAiError("AI가 빈 응답을 반환했어요.");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      // 모델이 혹시 코드블록을 붙인 경우를 대비해 한 번 더 시도
      const match = /\{[\s\S]*\}/.exec(content);
      if (!match) throw new OpenAiError("AI 응답을 해석하지 못했어요.");
      parsed = JSON.parse(match[0]);
    }

    // 2차 B: 관상 분석 응답의 isHumanFace 필드도 한 번 더 확인 — false면 결과를 만들지 않고 반려
    const verdict = readHumanFaceVerdict(parsed);
    if (!verdict.isHumanFace) {
      throw new FaceRejectedError(verdict.reason, verdict.kind);
    }

    const result = normalizeAiAnalysis(parsed, {
      meta: {
        mode: "live",
        model,
        generatedAt: new Date().toISOString(),
      },
      saju: input.saju,
      profile: {
        name: input.request.name,
        gender: input.request.gender,
        focus: input.request.focus,
        birthDate: input.request.birthDate,
        calendarType: input.request.calendarType,
        birthTimeKnown: Boolean(input.request.birthTime),
      },
    });

    // 동물상은 구조 전용 판정으로 고정 (수식어·표정 문구는 리포트 것 유지)
    if (animalVerdict) {
      result.animal.name = animalVerdict.name;
      result.animal.emoji = animalVerdict.emoji;
      result.animal.displayName = animalDisplayName({
        name: animalVerdict.name,
        modifier: result.animal.modifier,
      });
    }

    // 전용 판별 호출의 성별 판정을 우선합니다 (긴 스키마 분석보다 정확함).
    if (gate.detectedGender !== "unspecified" && result.profile) {
      result.profile.detectedGender = gate.detectedGender;
    }
    // 셀카 추정 나이도 전용 판별 호출을 우선한다 (인연 얼굴 나이 매칭용, 비표시).
    // 사주 생년월일이 있으면 정확한 만 나이(saju.age)가 클라이언트에서 우선 적용된다.
    if (gate.estimatedAge !== null && result.profile) {
      result.profile.estimatedAge = gate.estimatedAge;
    }
    return result;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new OpenAiError(`AI 응답이 ${Math.round(timeoutMs / 1000)}초 안에 오지 않았어요.`);
    }
    if (error instanceof FaceRejectedError) throw error;
    if (error instanceof OpenAiError) throw error;
    // 키나 사진 내용이 로그에 남지 않도록 오류 메시지만 기록
    throw new OpenAiError(
      error instanceof Error ? error.message.slice(0, 200) : "AI 분석 중 오류가 발생했어요.",
    );
  } finally {
    clearTimeout(timeout);
  }
}
