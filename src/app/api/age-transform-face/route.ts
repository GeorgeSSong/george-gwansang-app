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
  // 목표는 인식 나이 기준 나이대 중간으로 이동 (50대가 현재보다 젊게 지시되는 구조 제거)
  const targetAge = selfAgeForDecade(decade, currentAge);
  const seed = seedForResult(typeof body.resultKey === "string" ? body.resultKey.slice(0, 200) : "", photo);
  const delta = targetAge - currentAge;
  // 2026-12-29 단일 패스: 얼굴을 얼리고 머리만 따로 바꾸는 2차 패스/
  // 로컬 색칠/얼굴 합성은 제거했다(쌍꺼풀 변형·가발·색칠 번짐의 원인).
  // 한 번의 편집 호출 안에서 정체성을 지키며 주름·눈꺼풀·얼굴살·
  // 머리숱·흰머리를 나이대에 맞게 함께 바꾼다.
  // 젊은 나이대는 지금과 너무 비슷하다는 피드백으로, 얼굴은 그대로 두고
  // 머리만 단계적으로 바꾼다: 20대 숱이 확연히 많고 트렌디한 스타일,
  // 30대 숱이 조금 많고 단정하게 트렌디한 스타일, 40대부터는 기존 유지.
  // 스타일이 확 틀어지면 다른 사람이 되므로 같은 가르마 방향·길이 범위
  // 안에서 볼륨과 질감만 젊게 바꾼다.
  const visualAge = targetAge;
  const female = body.gender === "female";
  const hair =
    decade === 20
      ? female
        ? "hair much denser and thicker than in the photo with a clearly lower, fuller youthful hairline, no thinning at the temples, healthy shine, restyled into a trendy youthful Korean style: soft layered volume with gentle natural waves and a fresh youthful silhouette, similar length and part direction as the photo, natural dark color, no gray hair, not a wig, not an extreme idol hairstyle. Choose the exact style from current Korean trends matching the hair length visible in the photo (short: C-curl layered bob with see-through bangs; medium: hush cut, C/S-curl layers with curtain bangs; long: long hush/layered cut with face-framing layers and loose waves) without changing the length category. Hair color stays a dark natural base with only a subtle sheen matched to the skin undertone visible in the photo (warm undertone: chocolate/copper-brown sheen; cool undertone: ash/blue-black sheen; neutral/olive: mocha/olive-brown sheen), never bleached or blonde."
        : "hair much denser and thicker than in the photo with a clearly lower, fuller youthful hairline, no thinning at the temples, healthy shine, restyled into a trendy youthful Korean men's comma / soft garma style: high soft textured volume on top sweeping naturally to the side, clean tapered two-block sides, a few natural strands falling at the forehead edge but no straight fringe or bangs covering the forehead, similar part direction and length range as the photo, natural dark color, no gray hair, not a wig, not an extreme idol hairstyle. Choose the exact style from current Korean trends matching the hair length visible in the photo (short: two-block/textured crop; medium: comma hair, garma/curtain parted perm, dandy cut, shadow perm; long: leaf/flow cut, layered curtain) without changing the length category. Hair color stays a dark natural base with only a subtle sheen matched to the skin undertone visible in the photo (warm undertone: chocolate/copper-brown sheen; cool undertone: ash/blue-black sheen; neutral/olive: mocha/olive-brown sheen), never bleached or blonde."
      : decade === 30
        ? female
          ? "hair clearly fuller and thicker than in the photo with a fuller youthful hairline and healthy shine, restyled into a neat trendy Korean style in her early thirties: polished soft layers with lively volume and a fresh silhouette, similar length and part direction as the photo, natural dark color, no gray hair, not a wig. Choose the exact style from current Korean trends matching the hair length visible in the photo (short: C-curl layered bob with see-through bangs; medium: hush cut, C/S-curl layers with curtain bangs; long: long hush/layered cut with face-framing layers and loose waves) without changing the length category. Hair color stays a dark natural base with only a subtle sheen matched to the skin undertone visible in the photo (warm undertone: chocolate/copper-brown sheen; cool undertone: ash/blue-black sheen; neutral/olive: mocha/olive-brown sheen), never bleached or blonde."
          : "hair clearly fuller and thicker than in the photo with a fuller youthful hairline and healthy shine, restyled into a neat trendy Korean men's style in his early thirties: clean two-block soft parted perm with lively natural top volume and tidy tapered sides, similar part direction and length range as the photo, natural dark color, no gray hair, not a wig. Choose the exact style from current Korean trends matching the hair length visible in the photo (short: two-block/textured crop; medium: comma hair, garma/curtain parted perm, dandy cut, shadow perm; long: leaf/flow cut, layered curtain) without changing the length category. Hair color stays a dark natural base with only a subtle sheen matched to the skin undertone visible in the photo (warm undertone: chocolate/copper-brown sheen; cool undertone: ash/blue-black sheen; neutral/olive: mocha/olive-brown sheen), never bleached or blonde."
        : decade <= 50
          ? "scalp hair still fully dark with no gray strands, same hairstyle and hair volume as the photo"
          : decade === 60
            ? "same hairstyle and part, hair slightly thinner with a slightly higher hairline, naturally salt-and-pepper: individual gray and white strands mixed sparsely through still mostly dark hair, more at the temples, realistic strand texture and shadows, not painted, not a wig, no white beard"
            : "same hairstyle and part, hair noticeably thinner with a higher hairline and mostly natural white-gray individual strands with some darker strands remaining, realistic strand texture, slight scalp show-through and shadows, not painted, not a wig, no white beard";
  const ageCues =
    delta < 0
      ? decade === 20
        ? "visibly much younger than the photo, clearly early twenties: completely smooth firm fresh skin with no forehead lines, no crow's feet, no nasolabial folds, no under-eye bags or dark shadows, no age spots, fine pores, bright clear eyes with tight youthful upper eyelids keeping the original eyelid type exactly, cheeks lifted and firm, face visibly slimmer as if leaner in youth: cheeks less puffy, lower face and jawline noticeably tighter and leaner, neck slimmer and firm, narrower lower face and a more defined jawline, still the same recognizable person, completely clean-shaven with no stubble or facial-hair shadow, same bone structure and same adult face, not a teenager and not a young model"
        : "visibly younger than the photo, clearly early thirties and clearly younger than a person in their forties: smooth firm fresh skin, forehead lines and crow's feet almost gone, nasolabial folds very shallow, under-eye area bright and full with no bags, age spots removed, bright clear eyes with firm upper eyelids keeping the original eyelid type exactly, face visibly slimmer as if leaner in youth: cheeks less puffy and lifted, jawline and neck tighter and leaner, narrower lower face and a more defined jawline, still the same recognizable person, completely clean-shaven with no stubble or facial-hair shadow, remaining unmistakably the same adult face"
      : delta <= 6
        ? "slightly deeper forehead and smile lines, faint crow's feet, skin a little less firm, cheeks and jawline very slightly softer"
        : delta <= 12
          ? "clearly deeper forehead lines, crow's feet and nasolabial folds, slight under-eye softness, upper eyelids slightly heavier while keeping the original eye shape and eyelid type exactly (never add or remove an eyelid crease), cheeks and jawline softer with subtle age-related facial fat redistribution, thinner less elastic skin"
          : decade >= 70
            ? "deep forehead lines, crow's feet, nasolabial and marionette lines, under-eye softness, upper eyelids drooping slightly while keeping the original eye shape and eyelid type exactly (never add or remove an eyelid crease), cheeks slightly hollowed and jawline softer from age-related facial fat loss and sagging, thinner less elastic skin with a few faint age spots"
            : "deeper forehead lines, crow's feet and nasolabial folds, under-eye softness, upper eyelids slightly heavier while keeping the original eye shape and eyelid type exactly (never add or remove an eyelid crease), cheeks and jawline softer with subtle age-related facial fat redistribution, thinner less elastic skin, a few faint age spots";
  // 젊은 나이대만 목표를 초반으로 당기고(20대 24세·30대 32세 상한),
  // "subtle" 지시를 빼서 40대와 한눈에 구분되게 한다. 얼굴 정체성은 유지.
  const promptAge = delta < 0 && decade === 20 ? Math.min(targetAge, 24) : delta < 0 && decade === 30 ? Math.min(targetAge, 32) : targetAge;
  const youngBand = delta < 0 && decade <= 30;
  // 현재 나이 기준 젊어지는 단계 수만큼 가중치 단계 적용:
  // 현재 40대면 30대=1단계, 20대=2단계. 단계가 클수록 피부·살 빠짐·
  // 머리숱·트렌디 헤어 변화를 비례해서 강하게, 정체성은 항상 최우선.
  const youngSteps = delta < 0 ? Math.max(1, Math.floor(currentAge / 10) * 10 / 10 - decade / 10) : 0;
  const youngIntensity =
    youngSteps >= 3
      ? `Apply the youth changes at strength level ${youngSteps} of 3 (three or more decades younger than the photo): maximum youthful skin, slimming, hair density and trendy styling within the same identity. `
      : youngSteps === 2
        ? `Apply the youth changes at strength level 2 of 3 (two decades younger than the photo): clearly stronger youthful skin, slimming, hair density and trendy styling than one decade younger, within the same identity. `
        : youngSteps === 1
          ? `Apply the youth changes at strength level 1 of 3 (one decade younger than the photo): clearly visible but gentler youthful skin, slimming, hair density and trendy styling than two decades younger, within the same identity. `
          : "";
  const prompt =
    `Edit @image1 into a realistic photo of the exact same person at age ${promptAge} (the person in @image1 is ${currentAge}). ` +
    (youngBand
      ? `TOP PRIORITY: never a different person — the same recognizable face, same eyes with the original eyelid type unchanged (never add or remove an eyelid crease), same nose and mouth shape, same glasses, expression, pose, clothes, background and framing. Within that identity, do NOT keep the current face shape or skin: make the face itself younger and slimmer. `
      : `TOP PRIORITY: never a different person. Keep the identical identity and bone structure, same eyes with the original eyelid type unchanged (never add or remove an eyelid crease), same eyebrows, nose, mouth, ears, glasses, expression, pose, clothes, background, lighting and framing. Not a different person, not a lookalike. `) +
    `Change only what age changes, all together in one coherent pass: ${youngIntensity}${ageCues}; ${hair}. ` +
    (youngBand
      ? `The age difference from @image1 must be obvious at a glance: this must clearly read as age ${promptAge}, never as a person in their forties and never almost identical to @image1. Healthy and fresh, photorealistic, natural skin texture, sharp focus on eyes.`
      : `Healthy and well-kept for age ${targetAge}, subtle and gradual, never deep carved wrinkles, never frail, not older or younger than ${targetAge}. Photorealistic, natural skin texture, sharp focus on eyes.`);
  // nano-banana-pro는 늙히는 건 강하지만 젊히는 변화가 거의 없어
  // 젊은 나이대만 kontext로 바꾼다(정체성 지시 최우선, guidance는 중간).
  const model = youngBand
    ? process.env.FAL_AGE_YOUNG_MODEL || "fal-ai/flux-pro/kontext"
    : process.env.FAL_AGE_EDIT_MODEL || "fal-ai/nano-banana-pro/edit";
  const modelPrompt = youngBand ? prompt.replaceAll("@image1", "the input photo") : prompt;
  console.log(`[api/age-transform-face] 현재 ${currentAge}세 → ${decade}대 목표 ${targetAge}세 delta=${delta} model=${model} seed=${seed}`);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const payload: Record<string, unknown> = youngBand
        ? {
            prompt: modelPrompt,
            image_url: photo,
            seed,
            guidance_scale: 3,
            num_images: 1,
            output_format: "jpeg",
            safety_tolerance: "5",
          }
        : {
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

  // 폴백: 전용 나이 변환 모델 (프롬프트 없음 — FLUX가 전부 실패했을 때만)
  try {
    const ageModel = process.env.FAL_AGE_MODIFY_MODEL || "fal-ai/image-apps-v2/age-modify";
    const res = await fetch(`https://fal.run/${ageModel}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${falKey}` },
      body: JSON.stringify({ image_url: photo, target_age: visualAge, preserve_identity: true }),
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
          { image, fallback: true, model: `fal:${ageModel}`, decade, targetAge, currentAge },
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

