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
  const rate = checkRateLimit(`soulmate-face:${clientIp(request)}`, 5);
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
  const animal = typeof body.animal === "string" ? body.animal.slice(0, 20) : "";
  const energy = typeof body.energy === "string" ? body.energy.slice(0, 30) : "";
  const keywords = Array.isArray(body.keywords)
    ? body.keywords.filter((k) => typeof k === "string").slice(0, 4).join(", ")
    : "";

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ image: null, fallback: true }, { headers: NO_STORE });
  }

  const person =
    partner === "female"
      ? "one mature Korean woman in her mid 30s, clearly an adult grown woman, defined jawline, subtle smile lines, confident mature expression"
      : "one mature Korean man in his mid 30s, clearly an adult grown man, defined jawline, light stubble, confident mature expression";
  const outfit =
    partner === "female"
      ? "Colorful summer halter top with a light cardigan over the shoulders, stylish resort fashion, fully clothed, tasteful adult summer look."
      : "Trendy street fashion outfit: relaxed overshirt over a plain tee, modern Korean street style.";
  const partnerAnimal =
    typeof body.partnerAnimal === "string" ? body.partnerAnimal.slice(0, 20) : "";
  const partnerTraits =
    typeof body.partnerTraits === "string" ? body.partnerTraits.slice(0, 200) : "";
  const vibe = [energy, keywords].filter(Boolean).join("; ");

  const prompt = [
    `Solo portrait photo of exactly one person alone in the frame: ${person}, a completely fictional adult who does not resemble any real person or celebrity. Only one single face, one single body.`,
    partnerAnimal || partnerTraits
      ? `This face must match a specific compatibility profile, not just be pretty: a ${partnerAnimal || "compatible"} type impression with ${partnerTraits || "warm friendly features"}. These facial traits are the most important part of the image.`
      : "Warm, approachable impression.",
    vibe ? `Overall mood: ${vibe}.` : "",
    outfit,
    "Mature adult appearance in the mid 30s, grown-up features, not youthful, not a teenager, not childlike.",
    "Photorealistic, looks like a real photo of a real person: natural skin texture with visible pores and slight imperfections, subtle facial asymmetry, natural unretouched look.",
    "No beauty filter, no airbrushing, no plastic or waxy skin, no anime, no illustration, no overly perfect symmetry, no glamour makeup, no studio portrait look.",
    "No second person, no duplicate person, no twin, no ghost, no reflection, no mirror image, no other people in the background.",
    "Bright summer daylight, resort cafe terrace background, gentle natural smile, looking at camera, upper body portrait, shallow depth of field like a phone portrait photo.",
  ].join(" ");

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  // 계정에 따라 gpt-image-1 접근이 없을 수 있어(조직 인증 필요) dall-e-3로 자동 전환한다.
  const models = process.env.OPENAI_IMAGE_MODEL
    ? [process.env.OPENAI_IMAGE_MODEL]
    : ["gpt-image-1-mini", "gpt-image-1", "dall-e-3"];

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
  // 이 키에는 이미지 모델이 없어(gpt-image-1/dall-e-3 모두 "does not exist" 로그 확인)
  // 공개 이미지 생성 경로로 폴백한다. 간헐적 한도 응답이 있어 몇 번 재시도한다.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const seed = Math.floor(Math.random() * 1_000_000);
      const url =
        `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
        `?width=768&height=960&model=flux&nologo=true&seed=${seed}&referrer=gwansang-lab`;
      const res = await fetch(url, { signal: AbortSignal.timeout(25_000) });
      const type = res.headers.get("content-type") || "";
      if (res.ok && type.startsWith("image/")) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 10_000) {
          console.log(`[api/soulmate-face] 성공: pollinations-flux attempt=${attempt + 1}`);
          return NextResponse.json(
            { image: `data:${type};base64,${buf.toString("base64")}`, fallback: false, model: "pollinations-flux" },
            { headers: NO_STORE },
          );
        }
      }
      console.error(`[api/soulmate-face] pollinations 실패 attempt=${attempt + 1}: ${res.status}`);
    } catch (error) {
      console.error(
        `[api/soulmate-face] pollinations 오류 attempt=${attempt + 1}:`,
        error instanceof Error ? error.message.slice(0, 150) : "unknown",
      );
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, 4000));
  }
  return NextResponse.json({ image: null, fallback: true }, { headers: NO_STORE });
}
