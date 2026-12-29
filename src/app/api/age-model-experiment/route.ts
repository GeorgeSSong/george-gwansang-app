import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
// TEMP experiment route - remove after use (2026-12-29)
const TOKEN = "exp-20261229-30-50-60";
export async function POST(request: Request) {
  if (request.headers.get("x-exp-token") !== TOKEN) {
    return NextResponse.json({ image: null, error: "forbidden" }, { status: 403 });
  }
  const falKey = process.env.FAL_KEY || "";
  if (!falKey) return NextResponse.json({ image: null, error: "no key" }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as {
    photo?: string; model?: string; prompt?: string;
    strength?: number; guidance?: number; seed?: number;
  };
  const model = body.model || "";
  if (!["fal-ai/flux/dev/image-to-image", "fal-ai/flux-pro/kontext"].includes(model) || !body.photo || !body.prompt) {
    return NextResponse.json({ image: null, error: "bad request" }, { status: 400 });
  }
  const payload: Record<string, unknown> = {
    prompt: body.prompt,
    image_url: body.photo,
    num_images: 1,
    seed: body.seed ?? 12345,
    output_format: "jpeg",
    enable_safety_checker: true,
  };
  if (model.includes("image-to-image")) {
    payload.strength = body.strength ?? 0.35;
    payload.guidance_scale = body.guidance ?? 3.5;
  } else {
    payload.guidance_scale = body.guidance ?? 3.5;
    payload.safety_tolerance = "5";
  }
  try {
    const res = await fetch(`https://fal.run/${model}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Key ${falKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(50_000),
    });
    const data = (await res.json().catch(() => ({}))) as {
      images?: Array<{ url?: string }>; detail?: unknown;
    };
    if (!res.ok || !data.images?.[0]?.url) {
      return NextResponse.json({ image: null, error: `fal ${res.status}`, detail: JSON.stringify(data.detail ?? "").slice(0, 300) }, { status: 502 });
    }
    const imgRes = await fetch(data.images[0].url, { signal: AbortSignal.timeout(20_000) });
    const buf = Buffer.from(await imgRes.arrayBuffer());
    return NextResponse.json({ image: `data:image/jpeg;base64,${buf.toString("base64")}`, model });
  } catch (e) {
    return NextResponse.json({ image: null, error: e instanceof Error ? e.message.slice(0, 200) : "err" }, { status: 502 });
  }
}
