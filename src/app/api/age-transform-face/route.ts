import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  sanitizeAge,
  sanitizeSelfAgeDecade,
  selfAgeForDecade,
} from "@/lib/soulmate-age";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_PHOTO_CHARS = 3_000_000;

function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * 내 과거·미래 모습 보기 — 단일 패스(single-pass) 나이 변환.
 *
 * 2026-12-29 재설계: 이전 방식은 얼굴을 픽셀 단위로 얼려놓고 머리만
 * 2차 패스(kontext)나 로컬 픽셀 색칠로 따로 바꿔서, 흰머리가 되면
 * 얼굴·쌍꺼풀이 바뀌거나 가발/색칠처럼 보였다. 얼굴과 헤어는 원래
 * 충돌하지 않는다 — 알고리즘이 분리돼 있던 게 문제였다.
 *
 * 단일 패스 = 한 번의 이미지 편집 호출 안에서 정체성·원래 눈매
 * (쌍꺼풀 유무 포함)를 유지하면서 주름, 눈꺼풀 처짐, 얼굴살
 * 감소/처짐, 머리숱, 흰머리를 목표 나이대에 맞게 전부 함께
 * 단계적으로 바꾼다. 2차 패스·얼굴 합성·로컬 색칠은 없다.
 *
 * 모델: fal-ai/nano-banana-pro/edit (Google 이미지 편집 모델).
 * 지시를 이해하고 안 건드린 부분(얼굴 구조·안경·옷·배경)을 유지하는
 * 편집 모델이라, strength로 픽셀을 섞는 dev image-to-image(흰머리가
 * 안 먹음)나 전체를 새로 그리는 flux-2-pro/edit(다른 인물화)보다
 * 이 작업에 맞는다.
 *
 * 단계 규칙 (사용자 확정):
 * - 본인 얼굴 유지가 최우선, 나이 순서 역전 금지
 * - 40대는 30대보다 아주 조금만, 50대는 40대보다 조금만 나이 들어 보이게
 * - 50대까지 흰머리 없음
 * - 60대: 검은 머리에 흰 가닥 듬성듬성(salt-and-pepper), 숱 조금 감소
 * - 70대: 대부분 자연스러운 흰회색, 숱 더 감소, 가발처럼 보이지 않게
 * - 현재 나이대는 UI에서 필터 셀카를 무료로 보여주고 생성하지 않는다
 *
 * 유료 결제(또는 1회 무료 재생성) 후에만 클라이언트가 호출한다.
 * 사진은 변환 요청 시에만 fal.ai로 전송되고, 이 서버에는 저장하지 않는다.
 * 실패하면 image: null 을 반환하고, 클라이언트는 권리를 차감하지 않는다.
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
  if (buf.length < 30_000) return null;
  const type = imgRes.headers.get("content-type") || "image/jpeg";
  return `data:${type};base64,${buf.toString("base64")}`;
}

/** 나이대별 단일 패스 편집 지시 — 얼굴·피부·머리를 한 번에 함께 바꾼다. */
function ageEditPrompt(decade: number, currentAge: number, targetAge: number): string {
  const identity =
    "Edit this exact photo of the same person. Keep the identical identity and face structure: same face shape, same eyes with the exact same eyelid shape as the original (if there is no double eyelid crease, do NOT create one; keep the original single-eyelid look), same nose, mouth, eyebrows, ears, glasses, expression, pose, clothes, lighting and background. It must be unmistakably the same person, never a different or average-looking face.";
  const perDecade: Record<number, string> = {
    20: "Make him look like himself at about age 25: smooth firm skin with no wrinkles, fuller cheeks and jawline, bright clear eyes with no under-eye bags, full thick dark hair with full volume and no gray at all. A healthy young adult in his mid-twenties, not a teenager.",
    30: "Make him look like himself at about age 35: firm smooth skin, only the faintest expression lines, slightly fuller face than now, clear eyes, full dark hair with no gray at all. Clearly a bit younger than his forties, but still a mature adult.",
    40: "Make him look like himself at about age 45, only very slightly older than in his thirties: skin still firm and healthy, faint natural smile lines only, full dark hair with no gray at all. Well-kept and fresh, not middle-aged-looking beyond that.",
    50: "Make him look like himself at about age 55, a little older than in his forties: gentle natural forehead and smile lines, slight crow's feet, skin a little less firm, cheeks and jawline very slightly softer, eyelids very slightly heavier. Hair still fully dark with no gray or white hair at all, volume almost unchanged. Healthy and well-kept, never elderly.",
    60: "Make him look like himself in his sixties, about age 65, clearly older than in his fifties: natural forehead lines, smile lines and crow's feet, slightly drooping eyelids, mild under-eye bags, cheeks a little less full and jawline a little softer, skin thinner with a few faint age spots. Hair: mostly dark with natural white and gray strands sparsely mixed in (salt-and-pepper, roughly one third gray), grayer at the temples, hair volume slightly reduced and hairline very slightly higher, same hairstyle. The gray must look like real individual hair strands growing naturally, never painted on and never like a wig. Healthy, dignified, not frail, not in his seventies or eighties.",
    70: "Make him look like himself in his seventies, about age 75, clearly older than in his sixties: deeper natural forehead lines, smile lines and crow's feet, drooping eyelids, under-eye bags, cheeks less full, jawline softer with slight sagging, thinner skin with faint age spots. Hair: mostly natural white-gray over the whole head (roughly 80 percent white-gray strands with some darker strands remaining), same hairstyle, hair volume noticeably reduced and finer, hairline a little higher. The white hair must have real strand texture, natural shine and shadows, growing from the scalp like real hair, never painted on, never a solid white cap and never like a wig. No white beard. Healthy and dignified, not frail, never looking eighty or older.",
  };
  const change = perDecade[decade] ?? perDecade[40];
  return `${identity} ${change} Photorealistic, same camera angle and framing as the original photo. (Current age in photo about ${currentAge}, target about ${targetAge}.)`;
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
    decade?: number | null;
    gender?: string;
    resultKey?: string;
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
  const targetAge = selfAgeForDecade(decade, currentAge);
  const seed = seedForResult(
    typeof body.resultKey === "string" ? body.resultKey.slice(0, 200) : "",
    photo,
  );
  const prompt = ageEditPrompt(decade, currentAge, targetAge);
  const model = "fal-ai/nano-banana-pro/edit";
  console.log(
    `[api/age-transform-face] 단일패스 현재 ${currentAge}세 → ${decade}대 목표 ${targetAge}세 model=${model} seed=${seed}`,
  );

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
          num_images: 1,
          output_format: "jpeg",
          seed,
        }),
        signal: AbortSignal.timeout(55_000),
      });
      const data = (await response.json().catch(() => ({}))) as {
        images?: Array<{ url?: string }>;
        detail?: unknown;
      };
      if (!response.ok || !data.images?.[0]?.url) {
        console.error(
          `[api/age-transform-face] fal ${model} 실패 attempt=${attempt + 1}: ${response.status}`,
          JSON.stringify(data.detail ?? "").slice(0, 300),
        );
        continue;
      }
      const image = await fetchImageDataUrl(data.images[0].url);
      if (!image) continue;
      return NextResponse.json(
        { image, fallback: false, model: `fal:${model}`, decade, targetAge, currentAge },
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
