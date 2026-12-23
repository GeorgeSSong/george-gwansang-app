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
 * 나와 어울리는 인연의 얼굴 — 완전한 가상 인물을 실물 사진처럼 생성한다.
 * 실존 인물 닮은꼴 금지, 과한 보정·AI 느낌 금지. 키 없거나 실패하면
 * image: null 을 반환해 클라이언트가 자리표시자를 보여준다.
 */
export async function POST(request: Request) {
  const rate = checkRateLimit(`soulmate-face:${clientIp(request)}`, 10);
  if (!rate.ok) {
    return NextResponse.json(
      { image: null, error: "잠시 뒤 다시 시도해 주세요." },
      { status: 429, headers: NO_STORE },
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

  const apiKey = process.env.OPENAI_API_KEY || "";

  const partnerAnimal =
    typeof body.partnerAnimal === "string" ? body.partnerAnimal.slice(0, 20) : "";
  const partnerTraits =
    typeof body.partnerTraits === "string" ? body.partnerTraits.slice(0, 120) : "";
  // 긴 프롬프트는 무료 모델이 무시하고 스튜디오 인물사진으로 돌아간다(로컬 생성으로 확인).
  // 장면·복장을 앞에 둔 짧은 스냅 프롬프트가 일상 배경과 복장을 실제로 반영한다.
  const trait = partnerTraits || partnerAnimal || "warm friendly features";
  const prompt =
    partner === "female"
      ? `candid phone snapshot, ordinary-looking Korean woman age 35, not a model, slightly imperfect candid moment, not posing, mature adult face with ${trait}, no makeup, visible pores and smile lines, flyaway hair, at a beach cafe wearing a colorful bikini halter top under an open white beach shirt, waist-up, sea behind her, laughing naturally, harsh daylight, unretouched, one person only, photorealistic`
      : `candid phone snapshot, ordinary-looking Korean man age 35, not a model, slightly imperfect candid moment, not posing, mature adult face with ${trait}, light stubble, visible pores, on a Seoul street cafe terrace wearing trendy overshirt and graphic tee and backwards cap, holding iced coffee, waist-up, laughing naturally, harsh daylight, unretouched, one person only, photorealistic`;

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  // 계정에 따라 gpt-image-1 접근이 없을 수 있어(조직 인증 필요) dall-e-3로 자동 전환한다.
  // 이 키에는 이미지 모델이 없어(런타임 로그로 확인) 기본값으로는 시도하지 않는다.
  // 유료 이미지 API 키로 교체하면 OPENAI_IMAGE_MODEL을 설정해 켠다.
  const models = process.env.OPENAI_IMAGE_MODEL ? [process.env.OPENAI_IMAGE_MODEL] : [];

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 55_000);
    try {
      // 최소 파라미터만 보낸다. 이 계정/게이트웨이는 dall-e-3의
      // response_format을 "Unknown parameter"로 거부했다(런타임 로그 확인).
      const payload: Record<string, unknown> = { model, prompt, size: "1024x1024", n: 1 };
      if (model.startsWith("gpt-image")) payload.quality = "medium";
      const response = await fetch(`${baseUrl}/images/generations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => ({}))) as {
        data?: Array<{ b64_json?: string; url?: string }>;
        error?: { message?: string; code?: string };
      };
      if (!response.ok) {
        console.error(
          `[api/soulmate-face] ${model} 실패:`,
          (data.error?.message ?? response.status).toString().slice(0, 200),
        );
        continue;
      }
      const first = data.data?.[0];
      let image: string | null = first?.b64_json
        ? `data:image/png;base64,${first.b64_json}`
        : null;
      if (!image && first?.url) {
        // 만료되는 원격 URL 대신 서버에서 받아 data URL로 바꿔 돌려준다.
        try {
          const imgRes = await fetch(first.url);
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            const type = imgRes.headers.get("content-type") || "image/png";
            image = `data:${type};base64,${buf.toString("base64")}`;
          }
        } catch {
          image = first.url;
        }
      }
      if (image) {
        console.log(`[api/soulmate-face] 성공: ${model}`);
        return NextResponse.json({ image, fallback: false, model }, { headers: NO_STORE });
      }
    } catch (error) {
      console.error(
        `[api/soulmate-face] ${model} 오류:`,
        error instanceof Error ? error.message.slice(0, 200) : "unknown",
      );
    } finally {
      clearTimeout(timer);
    }
  }
  // 공개 이미지 생성 경로. 익명 한도(402/503)가 잦아 시도당 성공률이 낮지만
  // 실패 응답이 빨라서, 모델을 번갈아 여러 번 재시도하면 대부분 성공한다.
  const deadline = Date.now() + 30_000;
  const pollModels = ["flux", "turbo", "flux", "default", "turbo", "flux"];
  for (let attempt = 0; attempt < 6 && Date.now() < deadline; attempt += 1) {
    const model = pollModels[attempt % pollModels.length];
    try {
      const seed = Math.floor(Math.random() * 10_000_000);
      const modelParam = model === "default" ? "" : `&model=${model}`;
      const url =
        `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
        `?width=768&height=960${modelParam}&nologo=true&private=true&seed=${seed}&referrer=gwansang-lab`;
      const remaining = Math.max(5_000, deadline - Date.now());
      const res = await fetch(url, {
        signal: AbortSignal.timeout(Math.min(25_000, remaining)),
      });
      const type = res.headers.get("content-type") || "";
      if (res.ok && type.startsWith("image/")) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 10_000) {
          console.log(`[api/soulmate-face] 성공: pollinations-${model} attempt=${attempt + 1}`);
          return NextResponse.json(
            {
              image: `data:${type};base64,${buf.toString("base64")}`,
              fallback: false,
              model: `pollinations-${model}`,
            },
            { headers: NO_STORE },
          );
        }
      }
      console.error(
        `[api/soulmate-face] pollinations-${model} 실패 attempt=${attempt + 1}: ${res.status}`,
      );
    } catch (error) {
      console.error(
        `[api/soulmate-face] pollinations-${model} 오류 attempt=${attempt + 1}:`,
        error instanceof Error ? error.message.slice(0, 150) : "unknown",
      );
    }
    if (attempt < 5 && Date.now() < deadline) {
      const backoff = Math.min(800 + attempt * 300, 3_000) + Math.random() * 700;
      await new Promise((r) => setTimeout(r, backoff));
    }
  }
  // 서버 IP 한도가 막히면 사용자 기기에서 직접 생성하도록 프롬프트를 넘긴다.
  // 기기마다 IP가 달라 한도가 분산돼 성공률이 훨씬 높다.
  return NextResponse.json(
    { image: null, fallback: true, clientPrompt: prompt },
    { headers: NO_STORE },
  );
}
