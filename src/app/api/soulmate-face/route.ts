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
      ? "a Korean woman in her late 20s"
      : "a Korean man in his late 20s";
  const vibe = [animal && `partner of someone with a ${animal} vibe`, energy, keywords]
    .filter(Boolean)
    .join("; ");

  const prompt = [
    `Candid everyday smartphone photo of ${person}, a completely fictional person who does not resemble any real person or celebrity.`,
    vibe ? `Overall impression should feel warm and compatible: ${vibe}.` : "Warm, approachable impression.",
    "Photorealistic, looks like a real photo of a real person: natural skin texture with visible pores and slight imperfections, subtle facial asymmetry, natural unretouched look.",
    "No beauty filter, no airbrushing, no plastic or waxy skin, no overly perfect symmetry, no glamour makeup, no studio portrait look.",
    "Ordinary daily setting, soft window light in a casual cafe, plain everyday clothes, gentle natural smile, looking at camera, head and shoulders, shallow depth of field like a phone portrait photo.",
  ].join(" ");

  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  // 계정에 따라 gpt-image-1 접근이 없을 수 있어(조직 인증 필요) dall-e-3로 자동 전환한다.
  const models = process.env.OPENAI_IMAGE_MODEL
    ? [process.env.OPENAI_IMAGE_MODEL]
    : ["gpt-image-1", "dall-e-3"];

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 55_000);
    try {
      const payload: Record<string, unknown> = { model, prompt, size: "1024x1024", n: 1 };
      if (model.startsWith("gpt-image")) payload.quality = "medium";
      if (model === "dall-e-3") {
        payload.quality = "standard";
        payload.response_format = "b64_json";
      }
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
      const image = first?.b64_json
        ? `data:image/png;base64,${first.b64_json}`
        : first?.url ?? null;
      if (image) {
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
  return NextResponse.json({ image: null, fallback: true }, { headers: NO_STORE });
}
