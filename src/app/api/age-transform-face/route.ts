import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  sanitizeAge,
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
 * 내 미래 모습 보기 — 본인 셀카를 선택한 나이대(20~70대)로 변환한다.
 *
 * 2026-12-29 알고리즘 수정 (인연 얼굴 방식에 맞춤):
 * - 인연 얼굴이 나이대대로 자연스러웠던 이유는 FLUX.2 Pro 텍스트 생성 +
 *   나이대보다 젊게 잡은 고른 간격의 목표(27/32/38/45/54세) + ageLookEn
 *   프롬프트였다. 본인 변환은 전 나이대 동일 모델
 *   fal-ai/nano-banana-pro/edit 단일 패스로 처리한다(젊은 나이대만
 *   다른 모델로 바꾸면 다른 사람이 되는 것이 확인됨).
 * - 같은 사진은 나이대가 달라도 같은 seed를 써서, 나이대 간 비교가
 *   무작위 흔들림이 아니라 나이 지시 차이만으로 이뤄지게 한다.
 * - 정체성 지시는 한 번만, 모순 없이: 얼굴 구조·표정·안경·배경 유지,
 *   나이 단서(피부·표정선·머리색/숱)만 목표 나이에 맞게 단계적으로.
 *   남성은 40대까지 흰머리 금지, 50대는 흰머리 브릿지 조금(40대와 구분),
 *   60대 듬성듬성 회색, 70대 전체 흰회색. 여성은 50대까지 흰머리 금지,
 *   40대까지 30대와 크게 다르지 않게, 50대도 주름을 아주 적게 유지한다.
 *
 * 유료 결제(또는 1회 무료 재생성) 후에만 클라이언트가 호출한다.
 * 사진은 변환 요청 시에만 fal.ai로 전송되고, 이 서버에는 저장하지 않는다.
 * 실패하면 image: null 을 반환하고, 클라이언트는 권리를 차감하지 않는다.
 */

/**
 * seed는 결과 ID 기반 고정 — 재압축·재접속으로 입력 바이트가 달라져도
 * 같은 결과에서는 나이대 간 seed가 같아 순서 흔들림을 줄인다.
 * 결과 ID가 없을 때만 사진 해시로 폴백한다.
 */
function seedForResult(resultKey: string, photo: string): number {
  const basis = resultKey || photo;
  let hash = 2166136261;
  const step = Math.max(1, Math.floor(basis.length / 4096));
  for (let i = 0; i < basis.length; i += step) {
    hash ^= basis.charCodeAt(i);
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
    /** 결과 식별자 — seed 고정용 */
    resultKey?: string;
    /** 현재 나이 (사주 만 나이 우선, 없으면 셀카 추정) — 상대 변화 계산용 */
    currentAge?: number | null;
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

  const currentAge = sanitizeAge(body.currentAge) ?? 35;
  // 과거 나이대는 제거됐다 — 현재 인식 나이대보다 젊은 선택은 받지 않는다.
  // (현재 나이대 자체는 UI에서 필터 셀카 원본을 무료로 보여준다.)
  const currentDecade = Math.floor(currentAge / 10) * 10;
  if (decade < currentDecade) {
    return NextResponse.json(
      { image: null, error: "지금 나이대부터의 미래 모습만 볼 수 있어요." },
      { status: 400, headers: NO_STORE },
    );
  }
  // 목표는 인식 나이 기준 나이대 중간으로 이동 (50대가 현재보다 젊게 지시되는 구조 제거)
  const targetAge = selfAgeForDecade(decade, currentAge);
  const seed = seedForResult(typeof body.resultKey === "string" ? body.resultKey.slice(0, 200) : "", photo);
  const delta = targetAge - currentAge;
  const isFemale = body.gender === "female";
  // 여성은 관리 상태가 좋아 40대까지 30대와 크게 다르지 않고, 50대도
  // 주름이 적다는 피드백(2026-12-29). 선택 나이대 자체는 유지하되
  // 모델에 지시하는 "보이는 나이"만 젊게 잡아, 목표 나이 숫자와
  // "주름 적게" 지시가 서로 충돌하지 않게 한다. 현재 나이보다 젊게
  // 지시해 순서가 뒤집히지는 않게 현재+2세를 하한으로 둔다.
  const promptAge =
    isFemale && decade === 40
      ? Math.min(targetAge, Math.max(38, currentAge + 2))
      : isFemale && decade === 50
        ? Math.min(targetAge, Math.max(46, currentAge + 2))
        : targetAge;
  // 2026-12-29: 과거 나이대는 제거하고 미래만 남긴다. 단일 패스 —
  // 얼굴을 얼리고 머리만 따로 바꾸는 2차 패스/로컬 색칠/얼굴 합성 금지
  // (쌍꺼풀 변형·가발·색칠 번짐의 원인). 한 번의 편집 호출 안에서
  // 정체성을 지키며 주름·눈꺼풀·얼굴살·머리숱·흰머리를 함께 바꾼다.
  // 남성: 40대까지 흰머리 없음. 50대는 40대와 구분되게 흰머리 브릿지만
  // 조금(관자놀이·앞머리 라인 중심의 가는 은회색 가닥, 전체 회색 금지),
  // 60대 듬성듬성 회색, 70대 전체 자연스러운 흰회색.
  // 여성: 50대까지 흰머리·회색 가닥을 전혀 그리지 않는다(너무 늙어 보임).
  const hair =
    isFemale && decade <= 50
      ? "hair color exactly as in the photo with absolutely no gray, silver or white strands anywhere, same hairstyle, part, length and hair volume as the photo, healthy glossy well-kept hair, not a wig"
      : decade < 50
      ? "scalp hair still fully dark with no gray strands, same hairstyle and hair volume as the photo"
      : decade === 50
        ? "same hairstyle, part and hair volume as the photo, hair still mostly dark but clearly distinguishable from the forties by subtle natural silver bridge highlights: a few fine individual gray-white strands concentrated at the temples, sideburns and front hairline, realistic strand texture and shadows, not overall gray, not salt-and-pepper all over, not painted, not a wig, no white beard"
        : decade === 60
        ? "same hairstyle and part, hair slightly thinner with a slightly higher hairline, naturally salt-and-pepper: individual gray and white strands mixed sparsely through still mostly dark hair, more at the temples, realistic strand texture and shadows, not painted, not a wig, no white beard"
        : "same hairstyle and part, hair noticeably thinner with a higher hairline and mostly natural white-gray individual strands with some darker strands remaining, realistic strand texture, slight scalp show-through and shadows, not painted, not a wig, no white beard";
  const ageCues =
    isFemale && decade <= 40
      ? "almost unchanged from her thirties, only the faintest hint of maturity, beautiful and youthful-looking: smooth firm radiant well-kept skin with a healthy glow, virtually no visible wrinkles, no crow's feet, no deep smile lines, no sagging, no age spots, youthful facial fullness and a defined jawline, bright clear eyes with the original eye shape and eyelid type exactly (never add or remove an eyelid crease), refined well-groomed appearance with tasteful natural makeup that enhances her own features"
      : isFemale && decade === 50
        ? "a beautiful, youthful-looking and very well-maintained woman in her fifties with remarkably few wrinkles: smooth firm luminous skin with a healthy radiant glow, only the faintest fine expression lines, no deep forehead lines, no crow's feet, no deep nasolabial folds, no sagging cheeks or jawline, no age spots, soft youthful facial fullness, bright clear eyes with the original eye shape and eyelid type exactly (never add or remove an eyelid crease), refined well-groomed appearance with tasteful natural makeup that enhances her own features"
        : delta <= 6
      ? "slightly deeper forehead and smile lines, faint crow's feet, skin a little less firm, cheeks and jawline very slightly softer"
      : delta <= 12
        ? "clearly deeper forehead lines, crow's feet and nasolabial folds, slight under-eye softness, upper eyelids slightly heavier while keeping the original eye shape and eyelid type exactly (never add or remove an eyelid crease), cheeks and jawline softer with subtle age-related facial fat redistribution, thinner less elastic skin"
        : decade >= 70
          ? "deep forehead lines, crow's feet, nasolabial and marionette lines, under-eye softness, upper eyelids drooping slightly while keeping the original eye shape and eyelid type exactly (never add or remove an eyelid crease), cheeks slightly hollowed and jawline softer from age-related facial fat loss and sagging, thinner less elastic skin with a few faint age spots"
          : "deeper forehead lines, crow's feet and nasolabial folds, under-eye softness, upper eyelids slightly heavier while keeping the original eye shape and eyelid type exactly (never add or remove an eyelid crease), cheeks and jawline softer with subtle age-related facial fat redistribution, thinner less elastic skin, a few faint age spots";
  const prompt =
    `Edit @image1 into a realistic photo of the exact same person at age ${promptAge} (the person in @image1 is ${currentAge}). ` +
    `TOP PRIORITY: never a different person. Keep the identical identity and bone structure, same eyes with the original eyelid type unchanged (never add or remove an eyelid crease), same eyebrows, nose, mouth, ears, glasses, expression, pose, clothes, background, lighting and framing. Not a different person, not a lookalike. ` +
    `Change only what age changes, all together in one coherent pass: ${ageCues}; ${hair}. ` +
    (isFemale
      ? `Make her look beautiful, radiant and youthful for her age, elegantly well-groomed, without changing her identity or making her look like a different or plastic-filtered person. `
      : ``) +
    `Healthy and well-kept for age ${promptAge}, subtle and gradual, never deep carved wrinkles, never frail, not older or younger than ${promptAge}. Photorealistic, natural skin texture, sharp focus on eyes.`;
  // 미래 나이대는 본인 얼굴 유지가 확인된 fal-ai/nano-banana-pro/edit
  // 단일 패스만 쓴다. 로컬 색칠·얼굴 합성·흰머리 2차 패스 재도입 금지.
  const model = process.env.FAL_AGE_EDIT_MODEL || "fal-ai/nano-banana-pro/edit";
  console.log(`[api/age-transform-face] 현재 ${currentAge}세 → ${decade}대 목표 ${targetAge}세 보이는나이 ${promptAge}세 delta=${delta} model=${model} seed=${seed}`);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const payload: Record<string, unknown> = {
        prompt,
        image_urls: [photo],
        seed,
        aspect_ratio: "auto",
        resolution: "1K",
        num_images: 1,
        output_format: "jpeg",
        safety_tolerance: "5",
      };
      const response = await fetch(`https://fal.run/${model}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Key ${falKey}` },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45_000),
      });
      const data = (await response.json().catch(() => ({}))) as { images?: Array<{ url?: string }>; has_nsfw_concepts?: boolean[]; detail?: unknown };
      if (!response.ok || data.has_nsfw_concepts?.[0] || !data.images?.[0]?.url) {
        console.error(`[api/age-transform-face] fal ${model} 실패 attempt=${attempt + 1}: ${response.status}`, JSON.stringify(data.detail ?? "").slice(0, 200));
        continue;
      }
      const image = await fetchImageDataUrl(data.images[0].url);
      if (!image) continue;
      return NextResponse.json({ image, fallback: false, model: `fal:${model}`, decade, targetAge, currentAge }, { headers: NO_STORE });
    } catch (error) {
      console.error(`[api/age-transform-face] fal ${model} 오류 attempt=${attempt + 1}:`, error instanceof Error ? error.message.slice(0, 200) : "unknown");
    }
  }

  return NextResponse.json(
    { image: null, error: "내 모습을 그리지 못했어요. 다시 시도해 주세요." },
    { status: 502, headers: NO_STORE },
  );
}

