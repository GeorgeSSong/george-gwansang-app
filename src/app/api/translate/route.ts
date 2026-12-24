import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/** 결과 텍스트 번역 — 작은 묶음으로 나눠 병렬 호출해 체감 속도를 높인다. */
export async function POST(request: Request) {
  let body: { texts?: unknown; locale?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "bad request" }, { status: 400 }); }
  const locale = ["ko", "en", "ja", "zh"].includes(String(body.locale)) ? String(body.locale) : "ko";
  const texts = Array.isArray(body.texts) ? body.texts.slice(0, 120).map((t) => String(t ?? "").slice(0, 2000)) : [];
  if (!texts.length) return NextResponse.json({ texts: [] });
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return NextResponse.json({ texts });
  const langName = ({ ko: "한국어", en: "English", ja: "日本語", zh: "简体中文" } as Record<string, string>)[locale];
  const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

  // 빈 문자열은 번역에서 제외하고, 나머지를 글자 수 기준 작은 묶음으로 분할
  const jobs: { index: number; text: string }[] = [];
  texts.forEach((text, index) => { if (text.trim()) jobs.push({ index, text }); });
  const chunks: { index: number; text: string }[][] = [];
  let current: { index: number; text: string }[] = [];
  let chars = 0;
  for (const job of jobs) {
    if (current.length && (chars + job.text.length > 900 || current.length >= 10)) {
      chunks.push(current); current = []; chars = 0;
    }
    current.push(job); chars += job.text.length;
  }
  if (current.length) chunks.push(current);

  const system = `Translate each string into ${langName}, naturally and warmly. Keep emojis, numbers, line breaks. Return ONLY JSON {"texts":[...]} same count and order.`;

  async function translateChunk(chunk: { index: number; text: string }[]): Promise<string[]> {
    const fallback = chunk.map((c) => c.text);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        signal: controller.signal,
        body: JSON.stringify({
          model: process.env.OPENAI_TRANSLATE_MODEL || process.env.OPENAI_MODEL || "gpt-4o-mini",
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: JSON.stringify({ texts: chunk.map((c) => c.text) }) },
          ],
        }),
      });
      clearTimeout(timer);
      if (!res.ok) return fallback;
      const data = await res.json();
      const parsed = JSON.parse(data?.choices?.[0]?.message?.content ?? "{}");
      if (!Array.isArray(parsed.texts)) return fallback;
      return chunk.map((c, i) => (typeof parsed.texts[i] === "string" && parsed.texts[i].trim() ? parsed.texts[i] : c.text));
    } catch {
      return fallback;
    }
  }

  const results = await Promise.all(chunks.map(translateChunk));
  const out = [...texts];
  chunks.forEach((chunk, ci) => chunk.forEach((job, i) => { out[job.index] = results[ci][i]; }));
  return NextResponse.json({ texts: out });
}
