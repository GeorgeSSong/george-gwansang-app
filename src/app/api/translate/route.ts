import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** 결과 텍스트 일괄 번역 — 언어 전환 시 이미 생성된 AI 결과를 선택 언어로 바꾼다. */
export async function POST(request: Request) {
  let body: { texts?: unknown; locale?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "bad request" }, { status: 400 }); }
  const locale = ["ko", "en", "ja", "zh"].includes(String(body.locale)) ? String(body.locale) : "ko";
  const texts = Array.isArray(body.texts) ? body.texts.slice(0, 120).map((t) => String(t ?? "").slice(0, 2000)) : [];
  if (!texts.length) return NextResponse.json({ texts: [] });
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ texts }); // 키 없으면 원문 유지
  const langName = ({ ko: "한국어", en: "English", ja: "日本語", zh: "简体中文" } as Record<string, string>)[locale];
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `You translate UI/result strings of a Korean face-reading (physiognomy) app into ${langName}. Translate every string naturally and warmly, keeping emojis, numbers, and line breaks. Animal look-alike names like "해맑은 수달상" become natural equivalents (e.g. English "Cheerful Otter look", Japanese "明るいカワウソ顔", Chinese "开朗的水獭相"). Short tags (2-4 chars) become short tags. Return ONLY JSON: {"texts":[...]} with exactly the same number of items in the same order. Empty strings stay empty.` },
          { role: "user", content: JSON.stringify({ texts }) },
        ],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return NextResponse.json({ texts });
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    const parsed = JSON.parse(content);
    const out = Array.isArray(parsed.texts) ? parsed.texts.map((t: unknown, i: number) => (typeof t === "string" && t.trim() ? t : texts[i])) : texts;
    while (out.length < texts.length) out.push(texts[out.length]);
    return NextResponse.json({ texts: out.slice(0, texts.length) });
  } catch {
    return NextResponse.json({ texts });
  }
}
