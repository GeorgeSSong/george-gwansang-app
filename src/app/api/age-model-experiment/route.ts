import { NextResponse } from "next/server";

// TEMP experiment route (2026-12-29): compare fal models with identity
// strength control. Remove after experiment. Preview only use.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

const PROMPTS: Record<string, string> = {
  young:
    "The exact same man, same face, same glasses, same hairstyle, same photo, but 19 years younger at age 27. Only smoother firmer skin and no wrinkles change. Everything else identical. Realistic photo.",
  old:
    "The exact same man, same face, same glasses, same hairstyle, same photo, but 17 years older at age 63. Only deeper wrinkles, less firm skin, and gray mixed into dark hair change. Never fully white hair. Everything else identical. Realistic photo.",
};

export async function POST(request: Request) {
  const falKey = process.env.FAL_KEY || "";
  if (!falKey) return NextResponse.json({ image: null, error: "no key" }, { status: 503, headers: NO_STORE });
  const body = (await request.json().catch(() => ({}))) as {
    photoDataUrl?: string;
    model?: string;
    direction?: string;
    strength?: number;
    guidance?: number;
  };
  const photo = typeof body.photoDataUrl === "string" ? body.photoDataUrl : "";
  const prompt = PROMPTS[body.direction === "old" ? "old" : "young"];
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 3_000_000) {
    return NextResponse.json({ image: null, error: "bad photo" }, { status: 400, headers: NO_STORE });
  }
  let model: string;
  let payload: Record<string, unknown>;
  if (body.model === "kontext") {
    model = "fal-ai/flux-pro/kontext";
    payload = {
      prompt,
      image_url: photo,
      guidance_scale: body.guidance ?? 3.5,
      num_images: 1,
      output_format: "jpeg",
      safety_tolerance: "5",
      seed: 12345,
    };
  } else {
    model = "fal-ai/flux/dev/image-to-image";
    payload = {
      prompt,
      image_url: photo,
      strength: body.strength ?? 0.5,
      num_inference_steps: 28,
      guidance_scale: 3.5,
      num_images: 1,
      output_format: "jpeg",
      enable_safety_checker: true,
      seed: 12345,
    };
  }
  try {
    const res = await fetch(`https://fal.run/${model}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${falKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      images?: Array<{ url?: string }>;
      has_nsfw_concepts?: boolean[];
      detail?: unknown;
    };
    const url = data.images?.[0]?.url;
    if (!res.ok || !url || data.has_nsfw_concepts?.[0]) {
      return NextResponse.json(
        { image: null, error: `fal ${res.status}`, detail: JSON.stringify(data.detail ?? "").slice(0, 300) },
        { status: 502, headers: NO_STORE },
      );
    }
    const imgRes = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!imgRes.ok) return NextResponse.json({ image: null, error: "fetch fail" }, { status: 502, headers: NO_STORE });
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const type = imgRes.headers.get("content-type") || "image/jpeg";
    return NextResponse.json(
      { image: `data:${type};base64,${buf.toString("base64")}`, model },
      { headers: NO_STORE },
    );
  } catch (e) {
    return NextResponse.json(
      { image: null, error: e instanceof Error ? e.message.slice(0, 200) : "unknown" },
      { status: 502, headers: NO_STORE },
    );
  }
}
