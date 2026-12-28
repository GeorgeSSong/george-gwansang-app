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

/** 나이대별 외모 지시 — 같은 사람으로 읽히면서 나이만 또렷하게 바뀌게 한다. */
function ageCuesEn(decade: SelfAgeDecade): string {
  switch (decade) {
    case 20:
      return "fresh youthful adult face in the mid twenties, smooth firm glowing skin, soft youthful facial fullness, rich dark glossy hair, bright clear eyes, no wrinkles, no gray hair, clearly an adult and not a teenager";
    case 30:
      return "youthful mature face in the mid thirties, smooth firm healthy skin with subtle realistic texture, rich dark glossy hair, bright clear eyes, no gray hair, no deep wrinkles";
    case 40:
      return "well-kept attractive face in the mid forties, firm healthy skin with subtle realistic texture and only the faintest expression lines, rich dark glossy hair with no gray, bright clear eyes, vibrant and energetic, not older-looking";
    case 50:
      return "elegant well-kept face in the mid fifties, healthy skin with natural realistic texture and gentle expression lines, hair with a few natural silver strands, bright clear eyes, vibrant upright posture, dignified and energetic, not frail";
    case 60:
      return "healthy vibrant face in the mid sixties, natural wrinkles and expression lines with realistic skin texture, mostly silver-gray hair, bright clear eyes, upright posture, dignified and energetic, clearly in the sixties, not frail, not a caricature of old age";
    case 70:
      return "healthy dignified face in the mid seventies, deeper natural wrinkles and expression lines with realistic skin texture, silver-white hair, kind bright eyes, upright posture, warm and energetic, clearly in the seventies, not frail, not a caricature of old age";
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
  const bracket = ageBracketEn(targetAge);
  const prompt =
    `Edit @image1 into a photorealistic portrait of the exact same person at age ${targetAge}, in their ${bracket}: ${ageCuesEn(decade)}. ` +
    `Keep the same identity and facial structure — same eyes, nose, mouth, jawline and face shape, same gender presentation, a similar hairstyle adjusted naturally for that age. ` +
    `Keep the same pose, framing, clothing style and background as @image1. ` +
    `One person only, looking at camera, sharp focus on eyes, realistic real photo with natural skin texture, not a different person, not a cartoon, not a beauty-filter illustration.`;
  console.log(
    `[api/age-transform-face] 나이 변환: 선택 ${decade}대 → 목표 ${targetAge}세`,
  );
  const model = process.env.FAL_AGE_EDIT_MODEL || "fal-ai/flux-2-pro/edit";

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`https://fal.run/${model}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Key ${falKey}`,
        },
        body: JSON.stringify({
          prompt,
          image_urls: [photo],
          // 1차는 입력 사진 비율 그대로(auto), 거부되면 세로 프리셋으로 재시도한다.
          image_size: attempt === 0 ? "auto" : "portrait_4_3",
          num_images: 1,
          output_format: "jpeg",
          safety_tolerance: "5",
          enable_safety_checker: true,
        }),
        signal: AbortSignal.timeout(28_000),
      });
      const data = (await response.json().catch(() => ({}))) as {
        images?: Array<{ url?: string; width?: number; height?: number }>;
        has_nsfw_concepts?: boolean[];
        detail?: unknown;
      };
      if (!response.ok) {
        console.error(
          `[api/age-transform-face] fal ${model} 실패 attempt=${attempt + 1}: ${response.status}`,
          JSON.stringify(data.detail ?? "").slice(0, 200),
        );
        continue;
      }
      if (data.has_nsfw_concepts?.[0]) {
        console.error(`[api/age-transform-face] fal 안전 검사 차단 attempt=${attempt + 1}`);
        continue;
      }
      const url = data.images?.[0]?.url;
      if (!url) continue;
      // 만료되는 원격 URL 대신 서버에서 받아 data URL로 바꿔 돌려준다.
      const imgRes = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      if (!imgRes.ok) continue;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length < 60_000) continue;
      const type = imgRes.headers.get("content-type") || "image/jpeg";
      console.log(
        `[api/age-transform-face] 성공: fal ${model} ${data.images?.[0]?.width ?? "?"}x${data.images?.[0]?.height ?? "?"} ${buf.length}B attempt=${attempt + 1}`,
      );
      return NextResponse.json(
        {
          image: `data:${type};base64,${buf.toString("base64")}`,
          fallback: false,
          model: `fal:${model}`,
          decade,
          targetAge,
        },
        { headers: NO_STORE },
      );
    } catch (error) {
      console.error(
        `[api/age-transform-face] fal ${model} 오류 attempt=${attempt + 1}:`,
        error instanceof Error ? error.message.slice(0, 200) : "unknown",
      );
    }
  }

  return NextResponse.json(
    { image: null, error: "내 모습을 그리지 못했어요. 다시 시도해 주세요." },
    { status: 502, headers: NO_STORE },
  );
}
