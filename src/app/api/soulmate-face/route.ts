import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * 유료 인연 얼굴 — 관상 정밀분석으로 새로 그리는 나만의 인연 얼굴.
 * 무료 샘플(동물상 매칭 이미지)과 달리, 결제 후에만 호출되며
 * fal.ai 유료 모델(FLUX.2 Pro)로만 생성한다. 무료 모델 폴백은 두지 않는다:
 * 유료 결제한 사용자에게 무료 품질이 나가면 안 되기 때문이다.
 * 실패하면 image: null 을 반환하고, 클라이언트는 상담권을 차감하지 않는다.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(`soulmate-face:${clientIp(request)}`, 10);
  if (!rate.ok) {
    return NextResponse.json(
      { image: null, error: "잠시 뒤 다시 시도해 주세요." },
      { status: 429, headers: NO_STORE },
    );
  }

  const falKey = process.env.FAL_KEY || "";
  if (!falKey) {
    console.error("[api/soulmate-face] FAL_KEY 미설정 — 유료 생성 불가");
    return NextResponse.json(
      { image: null, error: "인연 얼굴 생성이 아직 준비 중이에요." },
      { status: 503, headers: NO_STORE },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    partnerGender?: string;
    animal?: string;
    partnerAnimal?: string;
    partnerTraits?: string;
    energy?: string;
    keywords?: string[];
    loveScore?: number;
  };
  const partner = body.partnerGender === "male" ? "male" : "female";

  const partnerAnimal =
    typeof body.partnerAnimal === "string" ? body.partnerAnimal.slice(0, 20) : "";
  const partnerTraits =
    typeof body.partnerTraits === "string" ? body.partnerTraits.slice(0, 120) : "";
  const trait = partnerTraits || partnerAnimal || "warm friendly features";
  // 유료 정밀 생성: 무료 샘플(해변 카페/거리 카페 스냅)과 장면·복장·구도를 다르게 하고
  // 본인 관상 키워드·에너지까지 반영해 샘플과 확실히 다른 한 장을 만든다.
  const personal = [
    typeof body.energy === "string" && body.energy ? `overall aura: ${body.energy.slice(0, 60)}` : "",
    Array.isArray(body.keywords) && body.keywords.length
      ? `matching keywords: ${body.keywords.slice(0, 4).join(", ").slice(0, 80)}`
      : "",
  ].filter(Boolean).join(", ");
  // 연령 고정: 35세·mature·ordinary 표현은 실제보다 늙게 그려져(사용자·와이프 테스트)
  // 20대 후반~30대 초반의 젊고 싱그러운 성인으로 명시하고 노화 단서를 뺀다.
  // 실사감은 과한 모공·주름이 아니라 은은한 피부 질감·잔머리로 유지한다.
  const prompt =
    partner === "female"
      ? `ultra-detailed photorealistic portrait of a youthful Korean woman in her late twenties, age 28, fresh young adult face with ${trait}${personal ? `, ${personal}` : ""}, smooth healthy glowing skin with subtle realistic skin texture, bright clear eyes, soft fresh natural makeup, glossy healthy hair with individual hair strands, youthful and vibrant, close portrait at a resort infinity pool at golden hour, wearing a fresh colorful summer halter sundress with a sheer white cover-up, warm sunset rim light, looking at camera with a bright soft smile, sharp focus on eyes, 85mm lens, shallow depth of field, realistic real photo, one person only, no wrinkles, no sagging skin, not middle-aged, not older-looking`
      : `ultra-detailed photorealistic portrait of a youthful Korean man in his late twenties to early thirties, age 29, fresh young adult face with ${trait}${personal ? `, ${personal}` : ""}, smooth healthy skin with subtle realistic skin texture, bright clear eyes, clean-shaven, neat trendy hairstyle with individual hair strands, youthful and vibrant, close portrait on a Seoul rooftop terrace at dusk with city lights behind, wearing a trendy casual knit overshirt over a white tee, warm evening light, looking at camera with a bright soft smile, sharp focus on eyes, 85mm lens, shallow depth of field, realistic real photo, one person only, no wrinkles, no gray hair, no heavy stubble, not middle-aged, not older-looking`;

  const model = process.env.FAL_IMAGE_MODEL || "fal-ai/flux-2-pro";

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
          // 1024x1280 세로 고해상도. 커스텀 크기를 거부하면 프리셋으로 재시도한다.
          image_size:
            attempt === 0 ? { width: 1024, height: 1280 } : "portrait_4_3",
          num_images: 1,
          output_format: "jpeg",
          // 성인 리조트 복장이 과잉 차단되지 않도록 허용치를 높인다(안전 검사 자체는 유지).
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
          `[api/soulmate-face] fal ${model} 실패 attempt=${attempt + 1}: ${response.status}`,
          JSON.stringify(data.detail ?? "").slice(0, 200),
        );
        continue;
      }
      if (data.has_nsfw_concepts?.[0]) {
        console.error(`[api/soulmate-face] fal 안전 검사 차단 attempt=${attempt + 1}`);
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
        `[api/soulmate-face] 성공: fal ${model} ${data.images?.[0]?.width ?? "?"}x${data.images?.[0]?.height ?? "?"} ${buf.length}B attempt=${attempt + 1}`,
      );
      return NextResponse.json(
        {
          image: `data:${type};base64,${buf.toString("base64")}`,
          fallback: false,
          model: `fal:${model}`,
        },
        { headers: NO_STORE },
      );
    } catch (error) {
      console.error(
        `[api/soulmate-face] fal ${model} 오류 attempt=${attempt + 1}:`,
        error instanceof Error ? error.message.slice(0, 200) : "unknown",
      );
    }
  }

  return NextResponse.json(
    { image: null, error: "인연 얼굴을 그리지 못했어요. 다시 시도해 주세요." },
    { status: 502, headers: NO_STORE },
  );
}
