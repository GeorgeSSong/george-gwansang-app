import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  ageBracketEn,
  sanitizeSelfAgeDecade,
  selfAgeForDecade,
  type SelfAgeDecade,
} from "@/lib/soulmate-age";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };
// 클라이언트가 최대 변 1024px JPEG로 줄여 보낸다. 그보다 큰 입력은 받지 않는다.
const MAX_PHOTO_CHARS = 3_000_000;

function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** 나이대별 외모 지시 — 같은 사람으로 읽히면서 나이만 또렷하게 바뀌게 한다.
 * 2026-12-28 피드백: 흰머리가 늙어 보이는 주범. 40대 결과가 회색머리로
 * 60대처럼, 50대 결과가 70대처럼 그려졌다. 그래서 20~60대는 흰머리·
 * 회색머리·은발을 완전히 금지하고 원본 검은 머리색을 그대로 유지하며,
 * 이후 60대가 50대보다 젊어 보이고 70대가 80대처럼 보인다는 피드백으로
 * 60대 목표를 48→46세, 70대 목표를 55→52→48세로 재조정하고 흰머리는
 * 전 구간 금지한다. 목표 나이는
 * 24/30/35/55/64/63세(selfAgeForDecade). 60대가 50대보다 젊어 보이고 70대가 60대 수준이라는 피드백으로 60대 62→64·70대 60→63세로 조금만 올리고, 생성 후 나이 추정 검사에서 목표 ±8세 범위를 벗어나면 목표를 보정해 최대 2번까지 자동 재생성한다(총 최대 3장, 비용 상한). 주름·검버섯·처짐은 강하게 금지. */
const NO_GRAY_HAIR =
  "hair exactly the same dark color as @image1, absolutely no gray hair, no white hair, no silver strands, no salt-and-pepper, not a single gray strand anywhere";
const IDENTITY_LOCK =
  "IDENTITY LOCK, highest priority: this is a minimal retouch of @image1, not a new portrait and not a lookalike. Keep the exact same person with identical face shape and proportions, forehead, cheekbones, eye spacing, eye size and shape, eyelids, eyebrows, nose bridge, nose width and length, nostrils, lips and mouth shape, chin, jawline, ears, neck, glasses frame shape and position if present, hair parting, hairstyle, hairline and hair volume. Do not slim, widen, lengthen or shorten the face, do not change any facial feature, do not beautify into a different person, do not change skin tone, face width, cheek fullness, mole or freckle placement, or the shape of the eyes nose and mouth in any way; the output must look like the identical photo with only the faintest age cue changed, pixel-level identity preserved. If identity and age change ever conflict, identity wins and the age change must stay subtle";
const MINIMAL_AGING_SKIN =
  "smooth natural healthy firm skin, minimal wrinkles, absolutely no deep wrinkles, no forehead lines, no frown lines, no crow's feet, no deep nasolabial folds, no under-eye bags, no sagging cheeks, no jowls, firm jawline, absolutely no age spots, no liver spots, no dark spots, no mottled skin";
function ageCuesEn(decade: SelfAgeDecade): string {
  switch (decade) {
    case 20:
      return `the same adult person looking about 24 years old, in their mid twenties, ${MINIMAL_AGING_SKIN}, ${NO_GRAY_HAIR}, hair volume and hairstyle kept almost exactly as in @image1, clearly an adult in their mid twenties and not a teenager, not a different younger model, no heavy beauty filter, no exaggerated baby face`;
    case 30:
      return `the same person looking about 30 years old, ${MINIMAL_AGING_SKIN}, ${NO_GRAY_HAIR}, hair volume and hairstyle kept almost exactly as in @image1, mature adult look at age 30, not middle-aged`;
    case 40:
      return `the same person looking about 35 years old, in their mid thirties, ${MINIMAL_AGING_SKIN}, only very faint natural expression lines, ${NO_GRAY_HAIR}, hair volume and hairstyle kept almost exactly as in @image1, clearly a youthful person in their mid thirties, not in their fifties or older, relaxed forehead with no frown lines, no crow's feet`;
    case 50:
      return `the same person looking about 55 years old, in their mid fifties, visibly older than a 35-year-old version but well-kept and youthful for 55, natural healthy skin with faint expression lines and slight nasolabial folds, no deep wrinkles, no sagging, no age spots, ${NO_GRAY_HAIR}, hair volume kept as in @image1, fully dark hair with absolutely no gray hair, unmistakably the same individual as @image1, not in their sixties or seventies, not elderly, relaxed forehead with no frown lines, no thinning hair`;
    case 60:
      return `the same person looking about 64 years old, clearly and visibly older than a 55-year-old version, natural moderate aging for a healthy well-kept modern Korean at 64: faint forehead lines, slight crow's feet, nasolabial folds, slightly reduced cheek fullness, dark hair with natural graying at the temples and some gray mixed in, hair slightly thinner than in @image1 with a little less volume and a slightly higher hairline at the temples, subtle and natural, not bald, not frail, not in their seventies or eighties, no caricature of old age`;
    case 70:
      return `the same person looking about 63 years old, clearly older than a 55-year-old version but youthful for their age, natural aging for a healthy dignified modern Korean at 63: forehead lines, crow's feet, nasolabial folds, reduced cheek fullness, slightly softer jawline, dark hair mixed with some gray, hair noticeably but moderately thinner than in @image1 with reduced volume and a slightly receded hairline at the temples, still a full head of hair overall, not bald, not frail, not in their eighties, no caricature of old age`;
  }
}

/**
 * 내 과거·미래 모습 보기 — 본인 셀카를 선택한 나이대(20~70대)로 변환한다.
 * 유료 결제(또는 1회 무료 재생성) 후에만 클라이언트가 호출하며,
 * fal.ai FLUX.2 Pro Edit(fal-ai/flux-2-pro/edit)로만 생성한다. 무료 모델 폴백 없음.
 * 사진은 변환 요청 시에만 fal.ai로 전송되고, 이 서버에는 저장하지 않는다.
 * 실패하면 image: null 을 반환하고, 클라이언트는 권리를 차감하지 않는다.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(`age-transform-face:${clientIp(request)}`, 10);
  if (!rate.ok) {
    return NextResponse.json(
      { image: null, error: "잠시 뒤 다시 시도해 주세요." },
      { status: 429, headers: NO_STORE },
    );
  }

  const falKey = process.env.FAL_KEY || "";
  if (!falKey) {
    console.error("[api/age-transform-face] FAL_KEY 미설정 — 유료 생성 불가");
    return NextResponse.json(
      { image: null, error: "내 모습 생성이 아직 준비 중이에요." },
      { status: 503, headers: NO_STORE },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    photoDataUrl?: string;
    /** 고른 본인 나이대 (20/30/40/50/60/70) */
    decade?: number | null;
    gender?: string;
  };
  const decade = sanitizeSelfAgeDecade(body.decade);
  const photo = typeof body.photoDataUrl === "string" ? body.photoDataUrl : "";
  if (
    !decade ||
    photo.length > MAX_PHOTO_CHARS ||
    !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo)
  ) {
    return NextResponse.json(
      { image: null, error: "사진을 확인하지 못했어요. 다시 찍어 주세요." },
      { status: 400, headers: NO_STORE },
    );
  }

  const targetAge = selfAgeForDecade(decade);
  console.log(
    `[api/age-transform-face] 나이 변환: 선택 ${decade}대 → 목표 ${targetAge}세`,
  );
  const startedAt = Date.now();

  // 생성 후 나이 추정 검사 → 목표 ±8세 범위 밖이면 목표를 보정해
  // 최대 2번까지 자동 재생성한다(총 최대 3장, 비용 상한).
  // 범위 안이면 즉시 채택하고, 끝까지 범위 밖이면 목표에 가장 가까운 장을 쓴다.
  // 나이 추정이 불가능하면(키 없음·호출 실패) 첫 장을 그대로 채택해 비용을 아낀다.
  let attemptTarget = targetAge;
  let best: Candidate | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidate = await generateOnce({ photo, decade, attemptTarget, falKey });
    if (!candidate) break;
    candidate.estimatedAge = await estimateAge(candidate.image);
    console.log(
      `[api/age-transform-face] 검사 attempt=${attempt + 1} 목표 ${attemptTarget}세 추정 ${candidate.estimatedAge ?? "?"}세`,
    );
    if (
      !best ||
      candidate.estimatedAge === null ||
      best.estimatedAge === null ||
      Math.abs(candidate.estimatedAge - targetAge) < Math.abs(best.estimatedAge - targetAge)
    ) {
      best = candidate;
    }
    if (candidate.estimatedAge === null) break;
    if (Math.abs(candidate.estimatedAge - targetAge) <= 8) break;
    if (attempt === 2) break;
    // 서버 시간 상한(60초) 안에 다음 생성이 끝날 여유가 없으면 중단한다.
    if (Date.now() - startedAt > 35_000) break;
    const error = candidate.estimatedAge - targetAge;
    const step = Math.max(-10, Math.min(10, -error));
    attemptTarget = Math.max(18, Math.min(85, attemptTarget + step));
  }

  if (!best) {
    return NextResponse.json(
      { image: null, error: "내 모습을 그리지 못했어요. 다시 시도해 주세요." },
      { status: 502, headers: NO_STORE },
    );
  }
  return NextResponse.json(
    {
      image: best.image,
      fallback: false,
      model: best.model,
      decade,
      targetAge,
      estimatedAge: best.estimatedAge,
    },
    { headers: NO_STORE },
  );
}

type Candidate = { image: string; model: string; estimatedAge: number | null };

/** 생성 1장 — 전용 age-modify 1순위, 실패하면 FLUX 폴백 1회. */
async function generateOnce(args: {
  photo: string;
  decade: SelfAgeDecade;
  attemptTarget: number;
  falKey: string;
}): Promise<Candidate | null> {
  const { photo, decade, attemptTarget: targetAge, falKey } = args;
  const bracket = ageBracketEn(targetAge);
  const prompt =
    `Edit @image1 into a photorealistic portrait of the exact same person at age ${targetAge}, in their ${bracket}: ${ageCuesEn(decade)}. ${IDENTITY_LOCK}. ` +
    `Preserve the original identity exactly: same face shape, bone structure, eyes, nose, mouth, jawline, eyebrows, ears, glasses if present, and same gender presentation. Keep the hairstyle and hair color from @image1 almost unchanged — do not restyle the hair. ${decade >= 60 ? "Hair volume may reduce slightly and the hairline may recede a little at the temples exactly as described above, subtle and natural, never bald." : "Keep the hair volume and hairline from @image1 almost unchanged."} ` +
    `${decade >= 60 ? "HAIR RULE: allow natural graying and the slight hair thinning described above, but keep the same hairstyle and never bald." : "CRITICAL HAIR RULE: the hair must stay exactly the same dark color as @image1 with absolutely no gray, white or silver hair at all, not even a few strands."} ` +
    `Keep the same pose, framing, clothing style and background as @image1. Keep the exact same facial expression as @image1: do not change the expression at all — no added frown, no scowling, no furrowed brow, no squinting, no added smile, mouth and eyebrows exactly as in @image1, relaxed forehead. ` +
    `Make only a subtle, gradual age change from @image1 toward age ${targetAge}: adjust skin texture and facial fullness only slightly and naturally. Do not make the person look dramatically younger or dramatically older than age ${targetAge}, do not turn them into a youthful model, and do not add exaggerated aging signs such as white or gray hair, deep wrinkles, forehead or frown lines, crow's feet, deep nasolabial folds, under-eye bags, sagging cheeks, jowls, age spots, liver spots, dark spots, mottled skin, drooping eyelids or thinning hair beyond what the description above allows. The result must still be unmistakably the same person as @image1, just at age ${targetAge} — a family member must recognize them instantly. ${IDENTITY_LOCK}. ` +
    `One person only, looking at camera, sharp focus on eyes, realistic real photo with natural skin texture, not a different person, not a cartoon, not a beauty-filter illustration.`;

  // 1순위: 전용 나이 변환 모델 fal-ai/image-apps-v2/age-modify
  // target_age + preserve_identity 옵션이 있어 범용 편집(FLUX.2 Pro Edit,
  // strength/guidance 조절 불가)보다 정체성 유지에 유리하다. 실패하면 아래 FLUX로 폴백.
  try {
    const ageModel = process.env.FAL_AGE_MODIFY_MODEL || "fal-ai/image-apps-v2/age-modify";
    const res = await fetch(`https://fal.run/${ageModel}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${falKey}` },
      body: JSON.stringify({ image_url: photo, target_age: targetAge, preserve_identity: true }),
      signal: AbortSignal.timeout(22_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      images?: Array<{ url?: string }>; image?: { url?: string }; detail?: unknown;
    };
    const url = data.images?.[0]?.url || data.image?.url;
    if (res.ok && url) {
      const imgRes = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      if (imgRes.ok) {
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (buf.length >= 60_000) {
          const type = imgRes.headers.get("content-type") || "image/jpeg";
          console.log(`[api/age-transform-face] 생성: fal ${ageModel} target_age=${targetAge} ${buf.length}B`);
          return { image: `data:${type};base64,${buf.toString("base64")}`, model: `fal:${ageModel}`, estimatedAge: null };
        }
      }
    }
    console.error(`[api/age-transform-face] age-modify 실패 ${res.status}, FLUX 폴백`, JSON.stringify(data.detail ?? "").slice(0, 200));
  } catch (error) {
    console.error("[api/age-transform-face] age-modify 오류, FLUX 폴백", error instanceof Error ? error.message.slice(0, 200) : "unknown");
  }

  const model = process.env.FAL_AGE_EDIT_MODEL || "fal-ai/flux-2-pro/edit";
  try {
    const response = await fetch(`https://fal.run/${model}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${falKey}` },
      body: JSON.stringify({
        prompt,
        image_urls: [photo],
        image_size: "auto",
        num_images: 1,
        output_format: "jpeg",
        safety_tolerance: "5",
        enable_safety_checker: true,
      }),
      signal: AbortSignal.timeout(22_000),
    });
    const data = (await response.json().catch(() => ({}))) as {
      images?: Array<{ url?: string }>;
      has_nsfw_concepts?: boolean[];
      detail?: unknown;
    };
    if (!response.ok || data.has_nsfw_concepts?.[0]) {
      console.error(`[api/age-transform-face] fal ${model} 실패: ${response.status}`, JSON.stringify(data.detail ?? "").slice(0, 200));
      return null;
    }
    const url = data.images?.[0]?.url;
    if (!url) return null;
    const imgRes = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    if (!imgRes.ok) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length < 60_000) return null;
    const type = imgRes.headers.get("content-type") || "image/jpeg";
    console.log(`[api/age-transform-face] 생성: fal ${model} ${buf.length}B`);
    return { image: `data:${type};base64,${buf.toString("base64")}`, model: `fal:${model}`, estimatedAge: null };
  } catch (error) {
    console.error(`[api/age-transform-face] fal ${model} 오류:`, error instanceof Error ? error.message.slice(0, 200) : "unknown");
    return null;
  }
}

/** 생성된 이미지의 대략 나이 추정 — 실패하면 null(검사 생략, 첫 장 채택). */
async function estimateAge(imageDataUrl: string): Promise<number | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 40,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "사진 속 인물의 대략 만 나이를 추정하세요. 피부·주름·머리색과 숱·얼굴 윤곽으로 러프하게 판단합니다. 반드시 JSON 객체 하나만 출력: {\"estimatedAge\": 정수}",
          },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: imageDataUrl, detail: "low" } },
              { type: "text", text: "이 인물의 대략 만 나이를 추정해 JSON으로만 답하세요." },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) return null;
    const parsed = JSON.parse(content) as { estimatedAge?: unknown };
    const age = Number(parsed.estimatedAge);
    return Number.isFinite(age) && age >= 10 && age <= 100 ? Math.round(age) : null;
  } catch {
    return null;
  }
}
