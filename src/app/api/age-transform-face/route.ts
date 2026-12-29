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
  const abs = Math.abs(delta);
  // 2026-12-29 단계감 수정: kontext는 guidance를 1.2까지 낮춰도 노화가 과해
  // 60대가 70대, 70대가 80대처럼 됐다. 전 방향 dev image-to-image로 통일하고
  // (strength로 원본 픽셀 유지 강도 조절 = 정체성 보장), 늙는 방향은 strength를
  // 차이만큼 단계적으로 올리며 노화 단서를 구체적으로 지시한다. dev는 노화
  // 표현이 약하므로 프롬프트의 겉보기 나이 차이는 실제 차이의 60%로 축소해
  // 단계감(50대 조금, 60대 그보다 조금 더, 70대 그보다 조금 더)을 만든다.
  const aging = delta > 2;
  const strength = aging
    ? delta <= 6 ? 0.45 : delta <= 12 ? 0.55 : delta <= 20 ? 0.58 : 0.65
    : abs <= 3 ? 0.2 : abs <= 8 ? 0.28 : abs <= 14 ? 0.32 : 0.35;
  // 가까운 미래(50대 등)는 축소를 덜 해야 단계감이 보인다: +9년이면 +7년으로 지시
  const visualDelta = aging ? Math.max(3, Math.round(delta * (delta <= 12 ? 0.75 : 0.6))) : delta;
  const visualAge = currentAge + visualDelta;
  const hair = decade <= 50
    ? "hair still fully dark, no gray hair at all"
    : decade === 60
      ? "the hair on his head is patchily white, white patches scattered through the dark hair on top of his head and temples. Clean-shaven face, smooth jaw and chin with no facial hair at all. Clothes unchanged"
      : "the hair on his head is completely white, every strand of hair on top of his head and temples is white. Clean-shaven face, smooth jaw and chin with no facial hair at all. Clothes unchanged";
  const agingCues = delta <= 6
    ? "slightly deeper smile lines, faint forehead lines, skin a little less firm"
    : delta <= 12
      ? "clearly deeper smile lines and forehead lines, gentle crow's feet, slightly softer jawline, less firm skin"
      : "deeper forehead lines, smile lines and crow's feet, softer jawline and cheeks, thinner less elastic skin, a few age spots";
  const prompt = aging
    ? `${decade >= 60 ? `White hair on his head: ${hair}. ` : ""}Same person, same photo, looking about ${visualDelta} years older (around age ${visualAge}). Keep the identical face shape, eyes, nose, mouth, glasses, hairstyle, expression, clothes and background. Age only through: ${hair}; ${agingCues}. Natural healthy aging, still clearly the same person, not frail, not elderly-looking beyond that age.`
    : delta < 0
      ? `Same person, same photo, ${abs} years younger (age ${targetAge}). Keep identical face, glasses, hairstyle, expression, clothes and background. Only smoother firmer skin, shallower lines, ${hair}.`
      : `Same person, same photo, almost unchanged at age ${targetAge}. Keep identical face, glasses, hairstyle, expression, clothes and background, ${hair}.`;
  const model = "fal-ai/flux/dev/image-to-image";
  console.log(`[api/age-transform-face] 현재 ${currentAge}세 → ${decade}대 목표 ${targetAge}세 delta=${delta} visual=${visualDelta} model=${model} strength=${strength} seed=${seed}`);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const payload: Record<string, unknown> = { prompt, image_url: photo, strength, guidance_scale: decade >= 60 ? 7 : aging ? 4.5 : 3.5, seed, num_images: 1, output_format: "jpeg", enable_safety_checker: true };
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
      // 60·70대 흰머리 2차 패스: 1차 strength(0.55~0.58)는 얼굴 유지용이라
      // 검은 두피 머리를 흰색으로 뒤집기엔 약하고, 시각 나이 축소(57/63세로
      // 지시)와 흰머리 지시가 충돌해 모델이 머리색을 무시했다. 그래서 노화
      // 결과 위에 머리색만 바꾸는 짧은 프롬프트로 한 번 더 돌린다.
      if (decade >= 60) {
        const hairPrompt = decade === 60
          ? "Recolor only the existing scalp hair strands to salt-and-pepper, half black and half white mixed naturally. Do not redraw the person. The face must stay pixel-identical: same face shape, skin, wrinkles, eyes, nose, mouth, glasses and expression. Keep the exact same hair volume, silhouette, length, parting, density and hairline; do not add volume or change the hairstyle. Same clothes and background, clean-shaven smooth jaw."
          : "Recolor only the existing scalp hair strands to natural white, strand by strand, keeping natural texture and shadows so it does not look like a wig. Do not redraw the person. The face must stay pixel-identical: same face shape, skin, wrinkles, eyes, nose, mouth, glasses and expression. Keep the exact same hair volume, silhouette, length, parting, density and hairline; do not add volume or change the hairstyle. Same clothes and background, clean-shaven smooth jaw.";
        for (let hairAttempt = 0; hairAttempt < 2; hairAttempt += 1) {
          try {
            const hairRes = await fetch("https://fal.run/fal-ai/flux-pro/kontext", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Key ${falKey}` },
              body: JSON.stringify({ prompt: hairPrompt, image_url: image, guidance_scale: decade === 60 ? 1.8 : 2.5, seed: seed + 1, num_images: 1, output_format: "jpeg", safety_tolerance: "5" }),
              signal: AbortSignal.timeout(45_000),
            });
            const hairData = (await hairRes.json().catch(() => ({}))) as { images?: Array<{ url?: string }>; has_nsfw_concepts?: boolean[] };
            if (!hairRes.ok || hairData.has_nsfw_concepts?.[0] || !hairData.images?.[0]?.url) continue;
            const hairImage = await fetchImageDataUrl(hairData.images[0].url);
            if (hairImage) {
              return NextResponse.json({ image: hairImage, fallback: false, model: `fal:${model}+hair`, decade, targetAge, currentAge }, { headers: NO_STORE });
            }
          } catch (error) {
            console.error(`[api/age-transform-face] 흰머리 2차 패스 오류 attempt=${hairAttempt + 1}:`, error instanceof Error ? error.message.slice(0, 200) : "unknown");
          }
        }
        console.error("[api/age-transform-face] 흰머리 2차 패스 실패 — 1차 결과 반환");
      }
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
