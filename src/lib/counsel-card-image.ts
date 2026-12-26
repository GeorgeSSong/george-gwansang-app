import type { CounselReply } from "./counsel";

/**
 * 상담 채팅 내용을 카드 이미지(PNG)로 그립니다.
 * 긴 대화도 잘리지 않게 높이를 내용만큼 늘리고,
 * iOS 캔버스 한계를 넘으면 메시지 경계에서 여러 장으로 나눕니다.
 */

export interface CounselCardMsg {
  role: "user" | "assistant";
  text: string;
  reply?: CounselReply;
}

const W = 1080;
const PAD = 64;
const MAX_PAGE_H = 6000;
const SANS =
  '"NanumSquareNeoVariable", "NanumSquareNeo", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const GOLD = "#f2c66d";
const GOLD_SOFT = "#ffe3a8";
const MINT = "#7ee8c7";

interface Line {
  text: string;
  font: string;
  color: string;
  lineH: number;
  gapBefore: number;
}
interface Block {
  role: "user" | "assistant";
  lines: Line[];
  height: number;
  width: number;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, font: string, maxW: number): string[] {
  ctx.font = font;
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const ch of para) {
      if (line && ctx.measureText(line + ch).width > maxW) {
        // 가능하면 마지막 공백에서 끊는다
        const sp = line.lastIndexOf(" ");
        if (sp > line.length * 0.5) {
          out.push(line.slice(0, sp));
          line = line.slice(sp + 1) + ch;
        } else {
          out.push(line);
          line = ch;
        }
      } else line += ch;
    }
    out.push(line);
  }
  return out;
}

function buildBlocks(ctx: CanvasRenderingContext2D, messages: CounselCardMsg[]): Block[] {
  const bubbleMaxW = W - PAD * 2 - 90;
  const textMaxW = bubbleMaxW - 64;
  return messages.map((m) => {
    const lines: Line[] = [];
    const push = (text: string, font: string, color: string, lineH: number, gap = 0) => {
      wrap(ctx, text, font, textMaxW).forEach((t, i) =>
        lines.push({ text: t, font, color, lineH, gapBefore: i === 0 ? gap : 0 }),
      );
    };
    if (m.role === "user") {
      push(m.text, `700 35px ${SANS}`, "#1a1025", 50);
    } else if (m.reply) {
      push(m.reply.empathy, `700 35px ${SANS}`, "rgba(255,255,255,0.95)", 50);
      push(m.reply.basis, `400 33px ${SANS}`, "rgba(255,255,255,0.78)", 48, 18);
      push(`⚠️ ${m.reply.caution}`, `400 33px ${SANS}`, GOLD_SOFT, 48, 18);
      push(m.reply.hope, `700 33px ${SANS}`, MINT, 48, 18);
    } else {
      push(m.text, `400 34px ${SANS}`, "rgba(255,255,255,0.9)", 50);
    }
    const height = lines.reduce((s, l) => s + l.lineH + l.gapBefore, 0) + 56;
    ctx.font = `700 35px ${SANS}`;
    const widest = Math.max(...lines.map((l) => { ctx.font = l.font; return ctx.measureText(l.text).width; }), 0);
    return { role: m.role, lines, height, width: Math.min(bubbleMaxW, widest + 64) };
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

const HEADER_H = 210;
const FOOTER_H = 120;
const GAP = 28;

export async function renderCounselCardImages(messages: CounselCardMsg[]): Promise<Blob[]> {
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("canvas unsupported");
  const blocks = buildBlocks(measure, messages);

  // 메시지 경계에서 페이지 분할 (한 메시지가 페이지보다 길면 그 페이지만 늘어난다)
  const pages: Block[][] = [];
  let page: Block[] = [];
  let pageH = HEADER_H + FOOTER_H;
  for (const b of blocks) {
    if (page.length && pageH + b.height + GAP > MAX_PAGE_H) {
      pages.push(page);
      page = [];
      pageH = HEADER_H + FOOTER_H;
    }
    page.push(b);
    pageH += b.height + GAP;
  }
  if (page.length) pages.push(page);

  const dateLabel = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
  const blobs: Blob[] = [];
  for (let p = 0; p < pages.length; p += 1) {
    const pageBlocks = pages[p];
    const height = HEADER_H + FOOTER_H + pageBlocks.reduce((s, b) => s + b.height + GAP, 0);
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unsupported");

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, "#241640");
    grad.addColorStop(1, "#0d0a1a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, height);

    ctx.textBaseline = "top";
    ctx.fillStyle = GOLD;
    ctx.font = `800 30px ${SANS}`;
    ctx.fillText("관상랩 · COUNSEL", PAD, 56);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 52px ${SANS}`;
    ctx.fillText("고민 상담 기록", PAD, 100);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `400 28px ${SANS}`;
    const pageLabel = pages.length > 1 ? ` · ${p + 1}/${pages.length}` : "";
    ctx.fillText(`${dateLabel}${pageLabel}`, PAD, 162);

    let y = HEADER_H;
    for (const b of pageBlocks) {
      const x = b.role === "user" ? W - PAD - b.width : PAD;
      roundRect(ctx, x, y, b.width, b.height, 36);
      ctx.fillStyle = b.role === "user" ? "rgba(242,198,109,0.92)" : "rgba(255,255,255,0.07)";
      ctx.fill();
      if (b.role === "assistant") {
        ctx.strokeStyle = "rgba(255,255,255,0.14)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      let ty = y + 28;
      for (const l of b.lines) {
        ty += l.gapBefore;
        ctx.font = l.font;
        ctx.fillStyle = l.color;
        ctx.fillText(l.text, x + 32, ty);
        ty += l.lineH;
      }
      y += b.height + GAP;
    }

    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = `400 27px ${SANS}`;
    ctx.fillText("gwansang-lab-kr.vercel.app", PAD, height - 72);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("image render failed");
    blobs.push(blob);
  }
  return blobs;
}
