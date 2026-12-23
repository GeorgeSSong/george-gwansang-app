import { PREOPEN_FREE_3M, focusLabel, genderLabel, honorificName } from "@/config/site";
import { normalizeAiAnalysis } from "./analysis-normalize";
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
  constructor(reason: string | null) {
    super("사람 얼굴이 인식되지 않았어요.");
    this.name = "FaceRejectedError";
    this.reason = reason;
  }
}

/**
 * AI 응답 JSON에서 사람 얼굴 판별 결과를 읽습니다.
 * - isHumanFace 가 명시적으로 false(또는 "false")면 반려.
 * - 플래그가 없더라도 관상 리포트 본문이 전혀 없고 rejectionReason 만 있으면 반려로 간주.
 * - 플래그가 없거나 true 이고 리포트 본문이 있으면 통과(정상 셀카 오탐 방지).
 */
function readHumanFaceVerdict(parsed: unknown): { isHumanFace: boolean; reason: string | null } {
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { isHumanFace: true, reason: null };
  }
  const obj = parsed as Record<string, unknown>;
  const rawFlag = obj.isHumanFace ?? obj.is_human_face ?? obj.humanFace;
  const rawReason = obj.rejectionReason ?? obj.rejection_reason ?? obj.reason;
  const reason =
    typeof rawReason === "string" && rawReason.trim() ? rawReason.trim().slice(0, 120) : null;
  const rawReasonPresent = reason !== null;

  const isFalse =
    rawFlag === false || (typeof rawFlag === "string" && rawFlag.trim().toLowerCase() === "false");
  if (isFalse) return { isHumanFace: false, reason };

  const hasReportBody =
    (typeof obj.title === "string" && obj.title.trim().length > 0) ||
    (typeof obj.summary === "string" && obj.summary.trim().length > 0) ||
    (Array.isArray(obj.features) && obj.features.length > 0) ||
    (typeof obj.fortunes === "object" && obj.fortunes !== null);
  const isTrue = rawFlag === true || (typeof rawFlag === "string" && rawFlag.trim().toLowerCase() === "true");
  if (!isTrue && !hasReportBody && rawReasonPresent) {
    return { isHumanFace: false, reason };
  }
  return { isHumanFace: true, reason: null };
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
   - 눈·코·입이 식별되는 실제 사람의 얼굴이 사진 안에 보이면 관상 리포트를 정상 작성하고, 응답 JSON 맨 위에 "isHumanFace": true, "rejectionReason": "" 를 넣습니다. 전신·상반신 사진이나 얼굴이 화면에서 차지하는 비율이 작은 경우, 여러 명 중 얼굴이 보이는 경우도 모두 true 입니다.
   - 아래에 해당하면 관상 결과를 절대 지어내지 말고, 다른 키는 하나도 쓰지 않은채 {"isHumanFace": false, "rejectionReason": "짧은 한국어 사유"} JSON 하나만 반환합니다.
     · 동물·반려동물(강아지, 고양이, 새, 물고기, 곤충 등)
     · 사물·음식·제품·식물·꽃·차량·건물·전자기기
     · 풍경·하늘·바다·산·길·실내 배경 (사람 얼굴이 없는 사진)
     · 글자·문서·화면 캡처·QR코드·로고·차트·그래프
     · 만화·애니메이션·게임 캐릭터·일러스트·인형·마네킹·조각상·가면
     · 얼굴이 마스크·선글라스·손·머리카락 등으로 완전히 가려졌거나, 얼굴이 프레임 밖이거나 너무 작고 흐려 이목구비를 읽을 수 없는 사진
     · 빈 이미지·단색 이미지·완전히 깨진 이미지
   - 반대로 실제 사람의 얼굴이 조금이라도 분명하게 보이면(반측면, 안경·모자 착용, 화장, 어두운 조명, 약간 흐릿함, 셀카 각도, 전신·상반신 사진, 사진 속에 사람이 여럿인 경우 포함) 반드시 "isHumanFace": true 로 통과시킵니다. 정상적인 사람 사진을 반려하지 마세요.
   - 확실하지 않으면 true 로 판단합니다. 반려는 정말로 사람 얼굴이 전혀 없을 때만 합니다.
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
  options?: { preGatePassed?: boolean },
): string {
  const callName = honorificName(request.name);
  const hasSaju = Boolean(saju);
  const preGateNote = options?.preGatePassed
    ? "- 이 사진은 서버 사전 얼굴 판별에서 실제 사람 얼굴로 확인되었습니다. 사진에서 관찰 가능한 얼굴 특징(얼굴형·이목구비·분위기)을 바탕으로 리포트를 작성하고, 응답 맨 위에 \"isHumanFace\": true, \"rejectionReason\": \"\" 를 반드시 넣으세요. 그래도 사진에 사람 얼굴이 전혀 보이지 않는다면 {\"isHumanFace\": false, \"rejectionReason\": \"짧은 한국어 사유\"} 만 반환하세요.\n"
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
${preGateNote}`;
  } else {
    profileAndSajuBlock = `[신청자 정보]
- 호칭: ${callName}
- 성별: ${genderLabel(request.gender)}
- 관심 분야: ${focusLabel(request.focus)}
- 생년월일: 미입력 (사주 정보 없음 → 순수 관상 풀이)

[요청]
이 신청자는 생년월일을 입력하지 않았습니다. 첨부된 얼굴 사진만으로 관상철학을 깊이 있고 완성도 높게 읽어, 아래 키를 가진 JSON 객체 하나만 반환하세요.
${preGateNote}- 사주(년주·월주·일주·시주, 일간, 오행, 띠, 나이, 세운)는 언급하거나 추측하지 말고, 사진에서 관찰 가능한 관상 특징(삼정·이목구비·동물상·기운·아키타입)과 전통 관상학 해석에만 집중하세요.
- fortunes 의 각 조언은 '관상에서 읽은 OO운'으로 풀고, yearly 는 관상으로 읽은 올해의 운세 흐름으로 풀어 주세요.
- sajuInsight 에는 사주 대신 관상의 핵심 인사이트(아키타입·기운·강점과 조언)를 2문장으로 써 주세요.
- '생년월일을 입력하면 사주 결합 풀이가 추가된다'는 안내는 문구에 넣지 마세요. (화면에서 따로 안내합니다)`;
  }

  const timelineFreeRule = PREOPEN_FREE_3M
    ? `- month1(1개월)과 month3(3개월)은 지금 🌟 프리오픈 감사 이벤트로 무료 전체 공개됩니다. 그동안의 ${hasSaju ? "관상·사주" : "관상"} 해석을 바탕으로, month1은 앞으로 한 달의 흐름과 바로 실천할 수 있는 구체적 행동 팁 3개를, month3은 1개월의 흐름이 이어져 자리 잡는 3개월의 변화(점수·키워드·요약·핵심 조언 2문장·구체적 행동 팁 3개·4구간 흐름)를 가장 정성껏 씁니다.
- year1은 '1년 운세 리포트'(7,900원, 고민 상담 1회 포함), year3은 '3년 운세 리포트'(19,900원, 고민 상담 3회 포함)으로 결제 전 잠금 제공됩니다. teaser는 궁금증을 남기는 한 문장, advice와 detail은 잠금 미리보기에 쓰일 구체적 포인트로 씁니다.`
    : `- month1(1개월)은 무료로 전체 공개됩니다. 그동안의 ${hasSaju ? "관상·사주" : "관상"} 해석을 바탕으로 앞으로 한 달의 흐름과 바로 실천할 수 있는 구체적 행동 팁 3개를 가장 정성껏 씁니다.
- month3은 '3개월 운세 리포트'(1,900원), year1은 '1년 운세 리포트'(7,900원, 고민 상담 1회 포함), year3은 '3년 운세 리포트'(19,900원, 고민 상담 3회 포함)으로 결제 전 잠금 제공됩니다. teaser는 궁금증을 남기는 한 문장, advice와 detail은 잠금 미리보기에 쓰일 구체적 포인트로 씁니다.`;

  return `${profileAndSajuBlock}

{
  "isHumanFace": true,
  "rejectionReason": "",
  "detectedGender": "사진 속 인물의 성별 추정 — \"female\" 또는 \"male\", 판단이 어려우면 \"unspecified\"",
  "title": "한 줄 관상 타이틀 — 12~24자, 따뜻하고 세련된 시적 표현 (예: '고요한 호수처럼 깊은 현명함')",
  "summary": "${callName}을 부르며 시작하는 관상 총평 2~3문장",
  "score": 0~100 사이 정수 (관상 조화·기운 지수. 72~96 사이에서 신중하게),
  "animal": { "name": "동물상 이름 — 기본 8종(고양이·강아지·여우·사슴·곰·토끼·호랑이·늑대)에만 머물지 말고, 아래 [동물상 가이드]에서 사진의 눈매·하관·분위기에 딱 맞는 세부적이고 재치 있는 동물상을 폭넓게 골라 매칭 (예: 아기공룡상, 사막여우상, 티벳여우상, 쿼카상, 카피바라상, 수달상, 치타상, 흑표범상, 다람쥐상, 햄스터상, 오리상, 부엉이상, 백조상, 시바견상, 아기사자상, 랫서판다상 등)", "emoji": "그 동물에 맞는 이모지 1개", "reason": "왜 이 동물상으로 보이는지 — 사진에서 본 눈매·하관·분위기 특징을 엮은 위트 있고 재미있는 한 줄 포인트 (딱딱한 설명 금지, 25~60자)" },
  "energy": "기운 키워드 (예: '맑은 물의 기운', '온화한 불의 기운')",
  "keywords": ["인상 키워드 4개 (각 2~6자)"],
  "features": [
    { "part": "eyes", "label": "눈·눈썹", "headline": "8~18자 포인트 제목", "description": "사진에서 관찰한 눈매·눈썹 특징과 관상 해석 2문장" },
    { "part": "noseMouth", "label": "코·입", "headline": "8~18자 포인트 제목", "description": "사진에서 관찰한 코·입 특징과 관상 해석 2문장" },
    { "part": "jawBalance", "label": "턱선·삼정 균형", "headline": "8~18자 포인트 제목", "description": "턱선과 상정·중정·하정 균형에 대한 관찰과 해석 2문장" }
  ],
  "threeZones": { "upper": 0~100 정수, "middle": 0~100 정수, "lower": 0~100 정수, "comment": "상정(이마~눈썹)·중정(눈~코끝)·하정(코끝~턱) 균형에 대한 1~2문장" },
  "fortunes": {
    "wealth": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${basis} 재물운 조언 2~3문장" },
    "love": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${basis} 연애운 조언 2~3문장" },
    "career": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${basis} 직장·사업운 조언 2~3문장" },
    "yearly": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${yearlyDesc}" },
    "overall": { "score": 0~100 정수, "headline": "8~18자 제목", "advice": "${basis} 종합 총운 조언 2~3문장" }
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

[사람 얼굴 판별 결과 필드]
- "isHumanFace" 는 위 [0. 사람 얼굴 판별] 규칙을 따른 실제 판별 결과(boolean)입니다. 사람 얼굴이면 true 와 "rejectionReason": "" 를 쓰고, 사람 얼굴이 아니면 위 관상 키는 하나도 쓰지 말고 {"isHumanFace": false, "rejectionReason": "짧은 한국어 사유"} 만 반환합니다.

[동물상 가이드 — 매번 새롭고 재미있게]
- animal.name 은 사진의 인상을 결정하는 특징 1~2가지(눈매·눈꼬리, 눈썹, 콧대·콧방울, 입꼬리, 볼살, 하관·턱선, 이마 비율, 전체 분위기)를 먼저 읽은 뒤 가장 잘 어울리는 동물 하나를 고릅니다.
- 기본 8종(고양이상, 강아지상, 여우상, 사슴상, 곰상, 토끼상, 호랑이상, 늑대상)은 정말 알맞을 때만 쓰고, 특징이 더 구체적이면 세부적이고 재치 있는 확장 동물상을 적극적으로 골라 매칭합니다.
  · 동글동글 크게 띄운 눈·발랄한 볼살·장난기: 다람쥐상, 햄스터상, 쿼카상, 수달상
  · 반달처럼 웃는 눈·올라간 입꼬리·느긋한 인상: 수달상, 카피바라상, 랫서판다상, 시바견상
  · 길고 날카로운 눈매·매섭고 서늘한 분위기: 치타상, 흑표범상, 매상, 늑대상
  · 높은 콧대·각진 턱선·도도한 분위기: 사막여우상, 티벳여우상, 백조상, 고양이상
  · 작고 오밀조밀한 얼굴·인형 같은 인상: 아기공룡상, 다람쥐상, 토끼상, 햄스터상
  · 둥근 얼굴·듬직하고 중후한 하관: 곰상, 아기사자상, 코끼리상, 부엉이상
  · 갸름한 얼굴·또렷한 콧날·경쾌한 인상: 오리상, 백조상, 학상, 부엉이상
  · 묵직한 눈썹·느긋하고 온화한 기운: 카피바라상, 거북상, 아기공룡상, 곰상
- 사진마다 가장 잘 어울리는 것을 고르되 억지로 희귀한 이름을 끼워 넣지 않습니다. 이름은 2~6자의 한국어 동물상으로 쓰고, 어미는 알맞게 '~상'으로 맞춥니다.
- animal.emoji 는 그 동물에 꼭 맞는 이모지 1개를 씁니다. (예: 수달상 🦦 · 카피바라상 🦫 · 쿼카상 🐨 · 랫서판다상 🦝 · 다람쥐상 🐿️ · 햄스터상 🐹 · 여우상·사막여우상·티벳여우상 🦊 · 치타상·흑표범상 🐆 · 호랑이상 🐅 · 아기사자상 🦁 · 늑대상 🐺 · 아기공룡상 🦕 · 부엉이상 🦉 · 백조상 🦢 · 오리상 🦆 · 학상 🐦 · 시바견상·강아지상 🐶 · 고양이상 🐱 · 사슴상 🦌 · 토끼상 🐇 · 곰상 🐻 · 코끼리상 🐘 · 거북상 🐢 · 매상 🦅 · 알파카상 🦙)
  이모지는 반드시 동물 종류에 맞춰 고르고, 카피바라상에 🐹처럼 다른 동물의 이모지를 쓰지 않습니다.
- animal.reason 은 딱딱한 설명 대신 '왜 이 동물상으로 보이는지'를 위트 있게 풀어주는 한 줄 포인트로 씁니다. 사진에서 본 특징 하나에 동물의 매력을 빗대어 씁니다.
  · 예: "동글동글한 눈망울과 말랑한 볼살, 간식을 앞에 둔 수달처럼 느긋한 웃음이 포인트예요."
  · 예: "각진 턱선과 무쌍으로 이어지는 서늘한 눈매가 어둠 속 흑표범의 쿨한 카리스마를 닮았어요."
  · 예: "도토리를 찾은 다람쥐처럼 총기 넘치는 눈빛과 동그란 볼이 사랑스러워요."
- 동물상은 재미와 자기 이해를 위한 오락용 표현이며 외모 우열 평가가 아닙니다.

[타임라인 작성 지침]
- timeline은 오늘을 기준으로 앞으로의 흐름을 1개월 → 3개월 → 6개월 → 1년 → 3년 → 5년 순으로 점진적으로 확장해 서술하며, 여섯 구간이 서로 모순되지 않게 이어지도록 합니다.
${timelineFreeRule}
- month3(3개월)은 1개월의 흐름이 이어져 자리 잡는 초·중반 3개월의 변화를 다루고, month6·year1·year3·year5로 갈수록 더 큰 시야의 흐름으로 확장합니다.
- flow는 각 구간을 4등분한 운세 지수 4개이며, 현재의 흐름에서 자연스럽게 이어지도록 구성합니다.
[강조]
- 신청자의 관심 분야(${focusLabel(request.focus)})와 관련된 조언은 더 구체적이고 따뜻하게 써 주세요.
${hasSaju ? "" : "- 사주·오행·간지·띠·나이·세운 등 생년월일이 있어야 알 수 있는 내용은 절대 쓰지 마세요.\n"}- 모든 문장은 한국어로 작성하고, JSON 외의 텍스트는 절대 출력하지 마세요.`;
}

/**
 * 사람 얼굴 전용 1차 판별(서버 Vision) 프롬프트.
 * - 관상 리포트용 거대한 스키마와 분리된 짧은 판별 전용 호출이라 정확도가 높고,
 *   정상 사진을 오탐으로 반려하지 않도록 기준을 보수적으로 적었습니다.
 */
const FACE_GATE_SYSTEM_PROMPT = `당신은 관상 분석 전에 사진에 '실제 사람의 얼굴'이 있는지 판별하는 검증기입니다.
isHumanFace 를 아래 기준으로 판정하세요.
- true: 사진 안에 실제 사람의 얼굴(눈·코·입이 식별 가능)이 보이면 항상 true.
  · 전신·상반신 사진, 셀카 각도, 얼굴이 화면에서 차지하는 비율이 작은 경우, 여러 명 중 일부라도 얼굴이 또렷하면 모두 true.
  · 반측면, 안경·모자 착용, 화장, 어두운 조명, 약간 흐린 사진도 얼굴이 분명하면 true.
- false: 다음에 해당할 때만 false.
  · 동물·반려동물(강아지, 고양이, 새, 물고기, 곤충 등)
  · 사물·음식·제품·식물·꽃·차량·건물·전자기기
  · 풍경·하늘·바다·산·길·실내 배경 (사람 얼굴이 없는 사진)
  · 글자·문서·화면 캡처·QR코드·로고·차트·그래프
  · 만화·애니메이션·게임 캐릭터·일러스트·인형·마네킹·조각상·가면
  · 얼굴이 마스크·선글라스·손·머리카락 등으로 완전히 가려진 사진, 얼굴이 프레임 밖이거나 너무 작고 흐려 이목구비를 전혀 읽을 수 없는 사진
  · 빈 이미지·단색 이미지·깨진 이미지
확실하지 않으면 true 로 판단합니다. 정상 사람 사진을 반려하지 않는 것이 가장 중요합니다.
반드시 JSON 객체 하나만 출력: {"isHumanFace": true 또는 false, "rejectionReason": "false일 때만 2~40자 다정한 한국어 사유, true면 빈 문자열"}`;

const FACE_GATE_USER_TEXT = "이 사진에 실제 사람 얼굴이 있는지 판별해 JSON으로만 답하세요.";

/**
 * 서버 Vision 1차 얼굴 판별 — 짧은 전용 호출.
 * 판별 호출 자체가 실패하면 분석을 막지 않도록 통과(true)로 처리합니다.
 * (이어지는 관상 분석 호출의 isHumanFace 필드가 2차 검증을 겠듭니다.)
 */
async function detectHumanFaceWithVision(args: {
  image: string;
  apiKey: string;
  model: string;
  baseUrl: string;
}): Promise<{ isHumanFace: boolean; reason: string | null }> {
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
              { type: "image_url", image_url: { url: args.image, detail: "low" } },
              { type: "text", text: FACE_GATE_USER_TEXT },
            ],
          },
        ],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) return { isHumanFace: true, reason: null };
    const data = (await response.json().catch(() => ({}))) as OpenAiChatResponse;
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) return { isHumanFace: true, reason: null };
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      const match = /\{[\s\S]*\}/.exec(content);
      if (!match) return { isHumanFace: true, reason: null };
      try {
        parsed = JSON.parse(match[0]);
      } catch {
        return { isHumanFace: true, reason: null };
      }
    }
    return readHumanFaceVerdict(parsed);
  } catch {
    return { isHumanFace: true, reason: null };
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

  // 2차 A: 사람 얼굴 전용 판별 — 사람 얼굴이 아니면 관상 결과를 만들지 않고 즉시 반려
  const gate = await detectHumanFaceWithVision({
    image: input.request.image,
    apiKey,
    model,
    baseUrl,
  });
  if (!gate.isHumanFace) {
    throw new FaceRejectedError(gate.reason);
  }

  const userText = buildUserPromptText(input.request, input.saju, { preGatePassed: true });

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
        max_tokens: 5200,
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
      throw new FaceRejectedError(verdict.reason);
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
