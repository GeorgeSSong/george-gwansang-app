import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  ageLookEn,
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

/**
 * 내 과거·미래 모습 보기 — 본인 셀카를 선택한 나이대(20~70대)로 변환한다.
 *
 * 2026-12-29 알고리즘 수정 (인연 얼굴 방식에 맞춤):
 * - 인연 얼굴이 나이대대로 자연스러웠던 이유는 FLUX.2 Pro 텍스트 생성 +
 *   나이대보다 젊게 잡은 고른 간격의 목표(27/32/38/45/54세) + ageLookEn
 *   프롬프트였다. 본인 변환은 프롬프트를 못 받는 age-modify 전용 모델이
 *   1순위라 머리·주름 규칙이 전부 무시됐고, 목표도 35→57세 점프 뒤
 *   57/60/64세로 몰려 순서가 뒤집혔다.
 * - 그래서 1순위를 인연과 같은 계열인 FLUX.2 Pro Edit로 바꾸고, 목표를
 *   인연과 같은 27/32/38/45/54세 + 70대 63세로, 프롬프트도 ageLookEn을
 *   재사용한다. age-modify는 FLUX 실패 시 폴백으로만 쓴다.
 * - 같은 사진은 나이대가 달라도 같은 seed를 써서, 나이대 간 비교가
 *   무작위 흔들림이 아니라 나이 지시 차이만으로 이뤄지게 한다.
 * - 정체성 지시는 한 번만, 모순 없이: 얼굴 구조·표정·안경·배경 유지,
 *   나이 단서(피부·표정선·머리색/숱)만 목표 나이에 맞게 단계적으로.
 *   50대까지 흰머리 금지, 60대부터 회색 조금 + 숱 조금 감소, 70대는 그보다 조금 더.
 *
 * 유료 결제(또는 1회 무료 재생성) 후에만 클라이언트가 호출한다.
 * 사진은 변환 요청 시에만 fal.ai로 전송되고, 이 서버에는 저장하지 않는다.
 * 실패하면 image: null 을 반환하고, 클라이언트는 권리를 차감하지 않는다.
 */

function hairRuleEn(decade: SelfAgeDecade): string {
  if (decade <= 50) {
    return "keep the same hairstyle, hairline and full hair volume as @image1, hair stays the same dark color as @image1 with absolutely no gray or white hair";
  }
  if (decade === 60) {
    return "keep the same hairstyle as @image1, hair mostly dark with a little natural gray at the temples, hair volume slightly reduced with a slightly higher hairline at the temples, subtle and natural, not bald";
  }
  return "keep the same hairstyle as @image1, hair dark mixed with more natural gray than at 60, hair volume moderately reduced with a slightly receded hairline at the temples, still a full head of hair overall, not bald";
}

/** 같은 사진 → 같은 seed. 나이대만 바꿔 다시 그려도 무작위 흔들림을 줄인다. */
function seedForPhoto(photo: string): number {
  let hash = 2166136261;
  const step = Math.max(1, Math.floor(photo.length / 4096));
  for (let i = 0; i < photo.length; i += step) {
    hash ^= photo.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2147483647;
}

async function fetchImageDataUrl(url: string): Promise<string | null> {
  const imgRes = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!imgRes.ok) return null;
  const buf = Buffer.from(await imgRes.arrayBuffer());
  if (buf.length < 60_000) return null;
  const type = imgRes.headers.get("content-type") || "image/jpeg";
  return `data:${type};base64,${buf.toString("base64")}`;
}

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
  const gender = body.gender === "female" ? "female" : "male";
  const seed = seedForPhoto(photo);
  // 인연 얼굴과 같은 ageLookEn 나이 지시를 본인 얼굴 편집에 얹는다.
  const prompt =
    `Edit @image1 into a photorealistic portrait of the exact same person, now ${ageLookEn(targetAge, gender)}. ` +
    `Keep the same face shape, bone structure, eyes, nose, mouth, jawline, eyebrows, ears, glasses if present, the exact same facial expression, pose, framing, clothing and background as @image1 — a family member must recognize them instantly, not a different person and not a lookalike. ` +
    `Change only the age cues to match age ${targetAge}: skin texture and firmness, natural expression lines and facial fullness appropriate for a well-kept Korean person of ${targetAge}, gradually and naturally, never a caricature of old age and never a youthful model. ` +
    `Hair: ${hairRuleEn(decade)}. ` +
    `One person only, looking at camera, sharp focus on eyes, realistic real photo with natural skin texture, not a cartoon, not a beauty-filter illustration.`;
  console.log(
    `[api/age-transform-face] 나이 변환: 선택 ${decade}대 → 목표 ${targetAge}세 seed=${seed}`,
  );

  // 1순위: FLUX.2 Pro Edit (인연 얼굴 FLUX.2 Pro와 같은 계열, 프롬프트+seed 제어 가능)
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
          seed,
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
      if (!response.ok || data.has_nsfw_concepts?.[0] || !data.images?.[0]?.url) {
        console.error(
          `[api/age-transform-face] fal ${model} 실패 attempt=${attempt + 1}: ${response.status}`,
          JSON.stringify(data.detail ?? "").slice(0, 200),
        );
        continue;
      }
      const image = await fetchImageDataUrl(data.images[0].url);
      if (!image) continue;
      console.log(
        `[api/age-transform-face] 성공: fal ${model} target_age=${targetAge} seed=${seed} attempt=${attempt + 1}`,
      );
      return NextResponse.json(
        { image, fallback: false, model: `fal:${model}`, decade, targetAge },
        { headers: NO_STORE },
      );
    } catch (error) {
      console.error(
        `[api/age-transform-face] fal ${model} 오류 attempt=${attempt + 1}:`,
        error instanceof Error ? error.message.slice(0, 200) : "unknown",
      );
    }
  }

  // 폴백: 전용 나이 변환 모델 (프롬프트 없음 — FLUX가 전부 실패했을 때만)
  try {
    const ageModel = process.env.FAL_AGE_MODIFY_MODEL || "fal-ai/image-apps-v2/age-modify";
    const res = await fetch(`https://fal.run/${ageModel}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${falKey}` },
      body: JSON.stringify({ image_url: photo, target_age: targetAge, preserve_identity: true }),
      signal: AbortSignal.timeout(28_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      images?: Array<{ url?: string }>;
      image?: { url?: string };
      detail?: unknown;
    };
    const url = data.images?.[0]?.url || data.image?.url;
    if (res.ok && url) {
      const image = await fetchImageDataUrl(url);
      if (image) {
        console.log(`[api/age-transform-face] 성공(폴백): fal ${ageModel} target_age=${targetAge}`);
        return NextResponse.json(
          { image, fallback: true, model: `fal:${ageModel}`, decade, targetAge },
          { headers: NO_STORE },
        );
      }
    }
    console.error(
      `[api/age-transform-face] age-modify 폴백 실패 ${res.status}`,
      JSON.stringify(data.detail ?? "").slice(0, 200),
    );
  } catch (error) {
    console.error(
      "[api/age-transform-face] age-modify 폴백 오류",
      error instanceof Error ? error.message.slice(0, 200) : "unknown",
    );
  }

  return NextResponse.json(
    { image: null, error: "내 모습을 그리지 못했어요. 다시 시도해 주세요." },
    { status: 502, headers: NO_STORE },
  );
}
