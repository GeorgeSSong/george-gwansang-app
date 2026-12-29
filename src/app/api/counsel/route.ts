import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(status: number, message: string, headers?: Record<string, string>) {
  return NextResponse.json({ error: message }, { status, headers: { ...NO_STORE, ...headers } });
}

function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

interface CounselContext {
  name?: string;
  animal?: string;
  energy?: string;
  keywords?: string[];
  fortunes?: Record<string, { score?: number; headline?: string }>;
  sajuInsight?: string;
  luckyTip?: string;
  faceReading?: {
    typeTitle?: string;
    typeConclusion?: string;
    parts?: Array<{ label?: string; term?: string; trait?: string; reading?: string; advice?: string }>;
  } | null;
  features?: Array<{ label?: string; headline?: string; description?: string }>;
  threeZones?: { upper?: number; middle?: number; lower?: number; comment?: string } | null;
  saju?: {
    zodiac?: string;
    dayMaster?: string;
    dominantElement?: string;
    lackingElements?: string[];
    thisYearLabel?: string;
  } | null;
  demo?: boolean;
}

interface CounselReply {
  empathy: string;
  basis: string;
  caution: string;
  hope: string;
}

const SYSTEM_PROMPT = `당신은 관상학에 정통한 대한민국 최고의 관상·사주 상담가입니다. 얼굴 이목구비를 꼼꼼히 짚어 전문용어로 근거를 대고, 명쾌하게 결론부터 답합니다.

[반드시 지킬 원칙]
1. 결론 먼저: empathy 첫 문장은 고민에 대한 명쾌한 결론(된다/아직 아니다/이쪽이 맞다)을 직접 답하고, 이어서 짧은 공감 한 줄을 붙입니다. 두리뭉실하게 끝내지 않습니다.
2. basis는 이목구비 근거 중심: 함께 주어진 이목구비별 분석(faceReading parts, features, 삼정)에서 고민과 관련된 부위 2~3개를 골라, 사진에서 보이는 특징 → 관상 전문용어(관록궁·재백궁·준두·감찰관·출납관·관골·지각·보수관·명궁·하관 등) → 해석 순서로 꼼꼼히 설명합니다. 용어만 던지지 말고 쉬운 풀이를 한 마디 붙입니다. 주어진 분석에 없는 특징을 지어내지 않습니다.
3. 사주 정보가 있으면 관상 근거 뒤에 사주 흐름(일간·오행·올해 흐름)을 한 줄로 연결합니다. 금전 고민이면 코 재백궁·입 출납관과 금전운·직장/사업운을, 인연 고민이면 눈 감찰관·입매를, 진로 고민이면 이마 관록궁·광대 관골을 우선 근거로 씁니다.
4. caution은 조심할 점 한 줄, hope는 바꿀 수 있는 태도·습관 한 가지와 희망 메시지 한 줄로 닫습니다.
5. 단정적 예언, 공포·불안 조장 금지. 결론은 명쾌하게 하되 "반드시", "틀림없이" 같은 절대 예언 표현과 근거 없는 구체적 시기 단정("4주 안에")은 쓰지 않습니다.
6. 로또·도박 당첨 보장, 투자·의료·법률 전문 판단은 하지 않습니다. 빚·금전 고민이면 안심을 주되 구체적인 금융 상품·투자 조언은 하지 않습니다.
7. 자해·극단적 선택 암시가 있으면 운세 풀이를 멈추고, 혼자 견디지 말고 가까운 사람이나 자살예방 상담전화 109에 도움을 청하라고 다정하게 안내합니다.
8. 반드시 순수 JSON 객체 하나만 반환합니다. 코드블록·설명 문장을 붙이지 않습니다.`;

function fallbackReply(worry: string, ctx: CounselContext): CounselReply {
  const wealth = ctx.fortunes?.wealth?.score;
  const career = ctx.fortunes?.career?.score;
  const money = /빚|돈|금전|대출|월급|수입|사업|장사|로또|행운/.test(worry);
  const basisParts: string[] = [];
  if (ctx.saju?.dayMaster) {
    basisParts.push(
      `일간 ${ctx.saju.dayMaster}의 기운${ctx.saju.dominantElement ? `과 ${ctx.saju.dominantElement}의 흐름` : ""}을 보면, 지금은 버티는 힘이 쌓이는 시기예요.`,
    );
  } else if (ctx.energy) {
    basisParts.push(`${ctx.energy}을 타고난 얼굴이라, 흔들려도 중심을 되찾는 힘이 있어요.`);
  }
  if (money && typeof wealth === "number") {
    basisParts.push(`재물운 지수 ${wealth}점${typeof career === "number" ? `, 직장·사업운 ${career}점` : ""}으로, 돈의 흐름이 한 번에 풀리기보다 조금씩 정리되는 쪽에 가까워요.`);
  }
  if (basisParts.length === 0) basisParts.push("지금의 흐름은 멈춘 게 아니라, 다음 걸음을 준비하는 구간에 가까워요.");
  return {
    empathy: "그 고민, 혼자 안고 있으면 더 무겁게 느껴지죠. 털어놓아 주셔서 고마워요.",
    basis: basisParts.join(" "),
    caution: money
      ? "조급한 마음에 큰돈을 한 번에 움직이는 결정은 잠시 미루는 게 좋아요."
      : "지친 날에는 중요한 결정을 하루만 미뤄 보세요.",
    hope: "흐름은 조금씩 당신 편으로 기울고 있어요. 오늘 할 수 있는 가장 작은 한 가지만 해보세요. 🍀",
  };
}

function asReply(parsed: unknown): CounselReply | null {
  if (typeof parsed !== "object" || parsed === null) return null;
  const o = parsed as Record<string, unknown>;
  const pick = (k: string) =>
    typeof o[k] === "string" && (o[k] as string).trim()
      ? (o[k] as string).trim().slice(0, 700)
      : null;
  const empathy = pick("empathy");
  const basis = pick("basis");
  const caution = pick("caution");
  const hope = pick("hope");
  if (!empathy || !basis || !caution || !hope) return null;
  return { empathy, basis, caution, hope };
}

/**
 * POST /api/counsel — 고민 털어놓기 상담 1회.
 * 상담권 차감은 클라이언트(localStorage)에서 성공 응답 후 처리합니다.
 * (심사 전 테스트 단계 — 실결제 오픈 시 서버 결제 검증이 필요합니다.)
 */
export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, "요청 형식을 읽지 못했어요.");
    }
    const record = (body ?? {}) as Record<string, unknown>;
    const worry = typeof record.worry === "string" ? record.worry.trim() : "";
    if (worry.length < 2) return errorResponse(400, "고민을 한 줄만 적어 주세요.");
    if (worry.length > 500) return errorResponse(400, "고민은 500자 이내로 적어 주세요.");
    const ctx = (record.context ?? {}) as CounselContext;
    const history = (Array.isArray(record.history) ? record.history : [])
      .filter((m:any)=>m&&(m.role==="user"||m.role==="assistant")&&typeof m.content==="string")
      .slice(-20).map((m:any)=>({role:m.role as string, content:String(m.content).slice(0,800)}));
    const isFollowUp = history.filter((m:any)=>m.role==="assistant").length > 0;
    const locale = ["ko","en","ja","zh"].includes(String(record.locale)) ? String(record.locale) : "ko";
    const langName = ({ko:"한국어",en:"English",ja:"日本語",zh:"简体中文"} as Record<string,string>)[locale];

    const rate = checkRateLimit(`counsel:${clientIp(request)}`, 30);
    if (!rate.ok) {
      return errorResponse(429, "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.", {
        "Retry-After": String(rate.retryAfterSec),
      });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey || ctx.demo) {
      return NextResponse.json({ reply: fallbackReply(worry, ctx) }, { headers: NO_STORE });
    }

    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
    const fortuneText = ctx.fortunes
      ? Object.entries(ctx.fortunes)
          .map(([k, v]) => `${k} ${v?.score ?? "-"}점 ${v?.headline ?? ""}`)
          .join(" / ")
      : "없음";
    const faceText = ctx.faceReading?.parts?.length
      ? `총평 ${ctx.faceReading.typeTitle ?? "-"}: ${ctx.faceReading.typeConclusion ?? "-"} | ` +
        ctx.faceReading.parts.map((p) => `${p.label ?? ""}(${p.term ?? ""}) 특징: ${p.trait ?? "-"} / 해석: ${p.reading ?? "-"}`).join(" | ")
      : (ctx.features?.length
          ? ctx.features.map((f) => `${f.label ?? ""} ${f.headline ?? ""}: ${f.description ?? "-"}`).join(" | ")
          : "이목구비 분석 없음");
    const zonesText = ctx.threeZones
      ? `삼정 상정 ${ctx.threeZones.upper ?? "-"} 중정 ${ctx.threeZones.middle ?? "-"} 하정 ${ctx.threeZones.lower ?? "-"}: ${ctx.threeZones.comment ?? "-"}`
      : "삼정 정보 없음";
    const sajuText = ctx.saju
      ? `띠 ${ctx.saju.zodiac ?? "-"}, 일간 ${ctx.saju.dayMaster ?? "-"}, 강한 기운 ${ctx.saju.dominantElement ?? "-"}, 부족한 기운 ${(ctx.saju.lackingElements ?? []).join("·") || "없음"}, 올해 ${ctx.saju.thisYearLabel ?? "-"}`
      : "사주 정보 없음 (관상 결과만으로 답할 것)";

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 40_000);
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          temperature: 0.8,
          max_tokens: 1000,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            ...history.slice(0,-1).map((m:any)=>({role:m.role, content:m.content})),
            {
              role: "user",
              content: `[고민]
${worry}

[관상·사주 결과 요약]
- 호칭: ${ctx.name ?? "회원님"} / 동물상: ${ctx.animal ?? "-"} / 기운: ${ctx.energy ?? "-"}
- 키워드: ${(ctx.keywords ?? []).join(", ") || "-"}
- 운세: ${fortuneText}
- 사주: ${sajuText}
- 인사이트: ${ctx.sajuInsight ?? "-"}
- 이목구비 분석: ${faceText}
- ${zonesText}

${isFollowUp ? "이것은 같은 주제의 후속 대화입니다. 앞 대화를 이어받아, 이미 한 공감·근거를 반복하지 말고 질문에 직접 답하세요." : ""}
모든 답변은 ${langName}로 작성하세요. 아래 JSON 하나로만 답하세요.
{ "empathy": "결론 먼저 한 문장 + 공감 한 줄", "basis": "이목구비 2~3개 특징→전문용어→해석 꼼꼼히, 사주 흐름 한 줄 연결", "caution": "조심할 점 한 줄", "hope": "바꿀 습관 한 가지 + 희망 메시지 한 줄" }`,
            },
          ],
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!response.ok || !content) {
        return NextResponse.json({ reply: fallbackReply(worry, ctx) }, { headers: NO_STORE });
      }
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(content);
      } catch {
        const match = /\{[\s\S]*\}/.exec(content);
        if (match) {
          try { parsed = JSON.parse(match[0]); } catch { parsed = null; }
        }
      }
      const reply = asReply(parsed) ?? fallbackReply(worry, ctx);
      return NextResponse.json({ reply }, { headers: NO_STORE });
    } catch {
      return NextResponse.json({ reply: fallbackReply(worry, ctx) }, { headers: NO_STORE });
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    console.error("[api/counsel] 처리 중 오류:", error instanceof Error ? error.message.slice(0, 200) : "unknown");
    return errorResponse(500, "상담 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
  }
}

export async function GET() {
  return errorResponse(405, "POST 요청만 지원합니다.");
}
