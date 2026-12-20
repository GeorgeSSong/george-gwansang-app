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
1. 사진에서 실제로 관찰 가능한 인상 특징(얼굴형, 눈매·눈썹, 코, 입술, 턱선, 삼정 균형, 표정 분위기 등)을 근거로 설명합니다. 사진에 보이지 않는 것(성격 단정, 직업, 질병, 임신, 나이 추정 등)은 단언하지 않습니다.
2. 나이·체중·피부색·외모 평가 등 민감한 추정이나 부정적 단정은 하지 않습니다. 외모를 우열로 평가하지 말고, 모든 인상을 존중하며 긍정적으로 해석합니다.
3. 전통 관상학 용어(삼정(상정·중정·하정), 오악, 이목구비, 인당, 콧방울, 지갑(입꼬리) 등)를 자연스럽게 녹이되 어렵게 쓰지 않아 20~30대가 쉽게 읽을 수 있게 씁니다.
4. 사주 정보(생년월일)가 함께 주어진 경우: 사주(년주·월주·일주·시주, 일간, 오행 분포, 올해 세운)를 관상 해석과 연결해 재물운·연애운·직장·사업운·올해 대운·총운을 풀어냅니다.
   사주 정보가 없는 경우(생년월일 미입력): 사주·오행·간지·띠·나이·세운을 언급하거나 추측하지 말고, 순수 관상철학(삼정·이목구비·동물상·기운·아키타입·앞으로의 운세 타임라인)만으로 깊이 있고 완성도 높게 풀어냅니다.
5. 단정적 예언, 공포 조장, 의학·법률·투자·도박 조언은 금지합니다. 모든 내용은 자기 이해를 위한 참고·오락용임을 전제로 합니다.
6. 반드시 요청한 형식의 순수 JSON 객체 하나만 반환합니다. 코드블록(\`\`\`), 설명 문장, 주석을 붙이지 않습니다.`;

function buildUserPromptText(request: AnalyzeRequest, saju: SajuSummary | null): string {
  const callName = honorificName(request.name);
  const hasSaju = Boolean(saju);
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
첨부된 얼굴 사진을 관상하고, 위 사주 정보와 결합해 아래 키를 가진 JSON 객체 하나만 반환하세요.`;
  } else {
    profileAndSajuBlock = `[신청자 정보]
- 호칭: ${callName}
- 성별: ${genderLabel(request.gender)}
- 관심 분야: ${focusLabel(request.focus)}
- 생년월일: 미입력 (사주 정보 없음 → 순수 관상 풀이)

[요청]
이 신청자는 생년월일을 입력하지 않았습니다. 첨부된 얼굴 사진만으로 관상철학을 깊이 있고 완성도 높게 읽어, 아래 키를 가진 JSON 객체 하나만 반환하세요.
- 사주(년주·월주·일주·시주, 일간, 오행, 띠, 나이, 세운)는 언급하거나 추측하지 말고, 사진에서 관찰 가능한 관상 특징(삼정·이목구비·동물상·기운·아키타입)과 전통 관상학 해석에만 집중하세요.
- fortunes 의 각 조언은 '관상에서 읽은 OO운'으로 풀고, yearly 는 관상으로 읽은 올해의 운세 흐름으로 풀어 주세요.
- sajuInsight 에는 사주 대신 관상의 핵심 인사이트(아키타입·기운·강점과 조언)를 2문장으로 써 주세요.
- '생년월일을 입력하면 사주 결합 풀이가 추가된다'는 안내는 문구에 넣지 마세요. (화면에서 따로 안내합니다)`;
  }

  const timelineFreeRule = PREOPEN_FREE_3M
    ? `- month1(1개월)과 month3(3개월)은 지금 🌟 프리오픈 감사 이벤트로 무료 전체 공개됩니다. 그동안의 ${hasSaju ? "관상·사주" : "관상"} 해석을 바탕으로, month1은 앞으로 한 달의 흐름과 바로 실천할 수 있는 구체적 행동 팁 3개를, month3은 1개월의 흐름이 이어져 자리 잡는 3개월의 변화(점수·키워드·요약·핵심 조언 2문장·구체적 행동 팁 3개·4구간 흐름)를 가장 정성껏 씁니다.
- month6은 '6개월 운세 리포트'(3,900원), year1은 '1년 운세 리포트'(6,900원), year3·year5은 '3·5년 대운 심층 리포트 팩'(9,900원)으로 결제 전 잠금 제공됩니다. teaser는 궁금증을 남기는 한 문장, advice와 detail은 잠금 미리보기에 쓰일 구체적 포인트로 씁니다.`
    : `- month1(1개월)은 무료로 전체 공개됩니다. 그동안의 ${hasSaju ? "관상·사주" : "관상"} 해석을 바탕으로 앞으로 한 달의 흐름과 바로 실천할 수 있는 구체적 행동 팁 3개를 가장 정성껏 씁니다.
- month3은 '3개월 운세 리포트'(990원), month6은 '6개월 운세 리포트'(3,900원), year1은 '1년 운세 리포트'(6,900원), year3·year5은 '3·5년 대운 심층 리포트 팩'(9,900원)으로 결제 전 잠금 제공됩니다. teaser는 궁금증을 남기는 한 문장, advice와 detail은 잠금 미리보기에 쓰일 구체적 포인트로 씁니다.`;

  return `${profileAndSajuBlock}

{
  "title": "한 줄 관상 타이틀 — 12~24자, 따뜻하고 세련된 시적 표현 (예: '고요한 호수처럼 깊은 현명함')",
  "summary": "${callName}을 부르며 시작하는 관상 총평 2~3문장",
  "score": 0~100 사이 정수 (관상 조화·기운 지수. 72~96 사이에서 신중하게),
  "animal": { "name": "동물상 이름 (예: 고양이상, 강아지상, 여우상, 사슴상, 곰상, 토끼상, 호랑이상, 늑대상 중 사진에 맞는 것)", "emoji": "어울리는 이모지 1개", "reason": "그 동물상으로 읽히는 이유 1문장" },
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

[타임라인 작성 지침]
- timeline은 오늘을 기준으로 앞으로의 흐름을 1개월 → 3개월 → 6개월 → 1년 → 3년 → 5년 순으로 점진적으로 확장해 서술하며, 여섯 구간이 서로 모순되지 않게 이어지도록 합니다.
${timelineFreeRule}
- month3(3개월)은 1개월의 흐름이 이어져 자리 잡는 초·중반 3개월의 변화를 다루고, month6·year1·year3·year5로 갈수록 더 큰 시야의 흐름으로 확장합니다.
- flow는 각 구간을 4등분한 운세 지수 4개이며, 현재의 흐름에서 자연스럽게 이어지도록 구성합니다.
[강조]
- 신청자의 관심 분야(${focusLabel(request.focus)})와 관련된 조언은 더 구체적이고 따뜻하게 써 주세요.
${hasSaju ? "" : "- 사주·오행·간지·띠·나이·세운 등 생년월일이 있어야 알 수 있는 내용은 절대 쓰지 마세요.\n"}- 모든 문장은 한국어로 작성하고, JSON 외의 텍스트는 절대 출력하지 마세요.`;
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

  const userText = buildUserPromptText(input.request, input.saju);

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
              { type: "text", text: userText },
              {
                type: "image_url",
                image_url: { url: input.request.image, detail: "low" },
              },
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
    if (error instanceof OpenAiError) throw error;
    // 키나 사진 내용이 로그에 남지 않도록 오류 메시지만 기록
    throw new OpenAiError(
      error instanceof Error ? error.message.slice(0, 200) : "AI 분석 중 오류가 발생했어요.",
    );
  } finally {
    clearTimeout(timeout);
  }
}
