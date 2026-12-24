import qrcode from "qrcode-generator";
import { SITE_CONFIG, honorificName } from "@/config/site";
import {
  beautyChipLabel,
  drawBeautifiedPortrait,
  loadPhotoForCanvas,
  type BeautyMode,
} from "./beautify";
import type { AnalysisResult } from "./types";

/**
 * 결과 공유 카드 이미지(1080 × 1350, 인스타그램 세로 비율)를 브라우저 canvas로 직접 그립니다.
 * - 외부 라이브러리 없이 그려서 의존성·비용 없이 바로 저장/공유할 수 있습니다.
 * - 사진(dataUrl)이 있으면 카드 상단에 선택한 뷰티 프리셋(화사/선명/내추럴/원본)으로
 *   보정된 인물 사진을 함께 그립니다.
 */

const W = 1080;
const H = 1350;

const SANS =
  '"NanumSquareNeoVariable", "NanumSquareNeo", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const SERIF = '"NanumMyeongjo", "NanumMyeongjoBold", "Apple SD Gothic Neo", serif';

const GOLD = "#f2c66d";
const GOLD_SOFT = "#ffe3a8";
const LILAC = "#c4b5fd";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const words = text.split(/\s+/).filter(Boolean);
  for (const word of words) {
    tokens.push(word);
  }
  return tokens;
}

/**
 * 카드 하단에 그릴 QR코드 — 순수 JS(qrcode-generator)로 모듈을 직접 그립니다.
 * 흰색 둥근 배경(콰이어트 존 역할) 위에 다크 모듈을 그려 다크 카드·카톡 압축 이미지에서도
 * 아이폰 카메라/카톡 "꾹 눌러 링크 열기"가 잘 인식하도록 합니다.
 */
function drawQrCode(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
): void {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();

  roundRect(ctx, x, y, size, size, 18);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // 흰 여백(최소 2모듈 이상)을 남기고 모듈을 정수 픽셀 크기로 선명하게 그림
  const inner = size - 12;
  const cell = Math.max(1, Math.floor(inner / count));
  const qrSize = cell * count;
  const offsetX = Math.round(x + (size - qrSize) / 2);
  const offsetY = Math.round(y + (size - qrSize) / 2);
  ctx.fillStyle = "#0b0618";
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) {
        ctx.fillRect(offsetX + col * cell, offsetY + row * cell, cell, cell);
      }
    }
  }
}

/** 한글·영문 혼용 텍스트를 maxWidth에 맞춰 줄바꿈 (단어 우선, 너무 길면 글자 단위) */
function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  const words = tokenize(text);
  let current = "";

  const pushCurrent = () => {
    if (current.trim()) lines.push(current.trim());
    current = "";
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    pushCurrent();
    if (ctx.measureText(word).width <= maxWidth) {
      current = word;
      continue;
    }
    // 단어 하나가 한 줄을 넘는 경우 글자 단위로 자름
    let chunk = "";
    for (const ch of Array.from(word)) {
      if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    current = chunk;
  }
  pushCurrent();
  return lines;
}

function drawWrapped(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  options?: { align?: CanvasTextAlign },
): number {
  const lines = wrapLines(ctx, text, maxWidth);
  const shown = lines.slice(0, maxLines);
  if (lines.length > maxLines && shown.length > 0) {
    let last = shown[shown.length - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 1) {
      last = last.slice(0, -1);
    }
    shown[shown.length - 1] = `${last}…`;
  }
  ctx.textAlign = options?.align ?? "left";
  shown.forEach((line, i) => {
    ctx.fillText(line, x, y + i * lineHeight);
  });
  ctx.textAlign = "left";
  return y + shown.length * lineHeight;
}

function drawChip(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  h: number,
): number {
  ctx.font = `600 26px ${SANS}`;
  const textWidth = ctx.measureText(label).width;
  const w = textWidth + 44;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = "rgba(139, 92, 246, 0.20)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(196, 181, 253, 0.45)";
  ctx.stroke();
  ctx.fillStyle = "#ece4ff";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + 22, y + h / 2 + 1);
  ctx.textBaseline = "alphabetic";
  return x + w;
}

export function buildShareCardCanvas(
  result: AnalysisResult,
  photoImg: HTMLImageElement | null = null,
  beautyMode: BeautyMode = "radiant",
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas ctx unavailable");

  // 1) 배경 그라데이션
  const bg = ctx.createLinearGradient(0, 0, W * 0.35, H);
  bg.addColorStop(0, "#07040f");
  bg.addColorStop(0.52, "#150d2c");
  bg.addColorStop(1, "#0b0618");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 2) 보랏빛·금빛 글로우
  const glow1 = ctx.createRadialGradient(90, 60, 10, 90, 60, 760);
  glow1.addColorStop(0, "rgba(139, 92, 246, 0.42)");
  glow1.addColorStop(0.5, "rgba(139, 92, 246, 0.12)");
  glow1.addColorStop(1, "rgba(139, 92, 246, 0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(1020, 1250, 20, 1020, 1250, 680);
  glow2.addColorStop(0, "rgba(242, 198, 109, 0.22)");
  glow2.addColorStop(0.55, "rgba(242, 198, 109, 0.06)");
  glow2.addColorStop(1, "rgba(242, 198, 109, 0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // 3) 별가루
  const rnd = mulberry32(20261220);
  for (let i = 0; i < 120; i += 1) {
    const sx = rnd() * W;
    const sy = rnd() * H;
    const sr = 0.8 + rnd() * 2.2;
    const alpha = 0.15 + rnd() * 0.55;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.fill();
  }

  const PAD = 76;

  // 4) 상단 브랜드 줄
  // 브랜드 마크 (원형 + 相)
  roundRect(ctx, PAD, 82, 62, 62, 20);
  const markBg = ctx.createLinearGradient(PAD, 82, PAD + 62, 144);
  markBg.addColorStop(0, "rgba(139, 92, 246, 0.95)");
  markBg.addColorStop(1, "rgba(242, 198, 109, 0.95)");
  ctx.fillStyle = markBg;
  ctx.fill();
  ctx.fillStyle = "#120a24";
  ctx.font = `800 36px ${SERIF}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(SITE_CONFIG.brand.mark, PAD + 31, 116);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.font = `800 36px ${SANS}`;
  ctx.fillText(SITE_CONFIG.brand.name, PAD + 82, 127);

  ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
  ctx.font = `600 25px ${SANS}`;
  ctx.textAlign = "right";
  ctx.fillText("AI 관상 · 사주 리포트", W - PAD, 122);
  ctx.textAlign = "left";

  // 구분선
  ctx.fillStyle = "rgba(255, 255, 255, 0.10)";
  ctx.fillRect(PAD, 172, W - PAD * 2, 2);

  // 5) 이름 줄
  ctx.fillStyle = GOLD_SOFT;
  ctx.font = `700 31px ${SANS}`;
  ctx.fillText(`${honorificName(result.profile.name)}의 관상 리포트`, PAD, 236);

  // 5-1) 뷰티 보정 인물 사진 (있을 때만) — 상단 오른쪽에 배치하고 글자 폭을 줄임
  const photoSize = 224;
  const photoX = W - PAD - photoSize;
  const photoY = 196;
  const textWidth = W - PAD * 2 - (photoImg ? photoSize + 28 : 0);
  if (photoImg) {
    drawBeautifiedPortrait(ctx, photoImg, photoX, photoY, photoSize, photoSize, 44, beautyMode);

    // 사진 하단에 작은 프리셋 배지 (✨ 화사 / 💎 선명 / 🌟 내추럴 / 원본)
    const badgeLabel = beautyChipLabel(beautyMode);
    ctx.font = `700 21px ${SANS}`;
    const badgeW = Math.max(104, Math.round(ctx.measureText(badgeLabel).width) + 44);
    const badgeH = 40;
    const badgeX = photoX + (photoSize - badgeW) / 2;
    const badgeY = photoY + photoSize - badgeH / 2;
    roundRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
    ctx.fillStyle = "rgba(10, 6, 22, 0.78)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(242, 198, 109, 0.7)";
    ctx.stroke();
    ctx.fillStyle = GOLD_SOFT;
    ctx.font = `700 21px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeLabel, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  // 6) 타이틀 (명조체)
  ctx.fillStyle = "#ffffff";
  ctx.font = photoImg ? `800 60px ${SERIF}` : `800 70px ${SERIF}`;
  ctx.textBaseline = "top";
  let cursorY = drawWrapped(
    ctx,
    result.title,
    PAD,
    268,
    textWidth,
    photoImg ? 78 : 88,
    photoImg ? 3 : 2,
  );

  // 7) 요약
  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.font = `600 ${photoImg ? 27 : 29}px ${SANS}`;
  cursorY = drawWrapped(
    ctx,
    result.summary,
    PAD,
    cursorY + (photoImg ? 16 : 20),
    textWidth,
    photoImg ? 43 : 45,
    photoImg ? 4 : 3,
  );
  ctx.textBaseline = "alphabetic";

  // 8) 점수 카드
  const cardTop = Math.max(cursorY + 26, 560);
  const cardH = 208;
  roundRect(ctx, PAD, cardTop, W - PAD * 2, cardH, 40);
  ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.13)";
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
  ctx.font = `600 26px ${SANS}`;
  ctx.fillText("관상 조화 지수", PAD + 40, cardTop + 56);

  ctx.fillStyle = GOLD;
  ctx.font = `800 104px ${SANS}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(String(result.score), PAD + 36, cardTop + 168);
  const scoreWidth = ctx.measureText(String(result.score)).width;
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.font = `600 32px ${SANS}`;
  ctx.fillText("/ 100", PAD + 44 + scoreWidth, cardTop + 166);

  // 카드 오른쪽: 동물상 · 기운
  const rightX = PAD + 470;
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.font = `600 23px ${SANS}`;
  ctx.fillText("동물상", rightX, cardTop + 56);
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 34px ${SANS}`;
  ctx.fillText(result.animal.displayName ?? result.animal.name, rightX, cardTop + 100);

  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.font = `600 23px ${SANS}`;
  ctx.fillText("기운", rightX, cardTop + 142);
  ctx.fillStyle = LILAC;
  ctx.font = `700 32px ${SANS}`;
  ctx.fillText(result.energy, rightX, cardTop + 182);

  // 9) 키워드 칩
  let chipX = PAD;
  const chipY = cardTop + cardH + 24;
  const chipH = 50;
  for (const keyword of result.keywords.slice(0, 4)) {
    ctx.font = `600 25px ${SANS}`;
    const w = ctx.measureText(keyword).width + 44;
    if (chipX + w > W - PAD) break;
    chipX = drawChip(ctx, keyword, chipX, chipY, chipH) + 14;
  }

  // 10) 하단 운세 3종 박스
  const boxTop = 1022;
  const boxH = 116;
  const gap = 20;
  const boxW = (W - PAD * 2 - gap * 2) / 3;
  const boxes: Array<{ label: string; score: number }> = [
    { label: "재물운", score: result.fortunes.wealth.score },
    { label: "연애운", score: result.fortunes.love.score },
    { label: "올해 대운", score: result.fortunes.yearly.score },
  ];
  boxes.forEach((box, i) => {
    const bx = PAD + i * (boxW + gap);
    roundRect(ctx, bx, boxTop, boxW, boxH, 30);
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.10)";
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.font = `600 24px ${SANS}`;
    ctx.textAlign = "center";
    ctx.fillText(box.label, bx + boxW / 2, boxTop + 42);

    ctx.fillStyle = "#ffffff";
    ctx.font = `800 50px ${SANS}`;
    const scoreText = String(box.score);
    const sw = ctx.measureText(scoreText).width;
    ctx.fillText(scoreText, bx + boxW / 2, boxTop + 94);
    ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
    ctx.font = `600 21px ${SANS}`;
    ctx.fillText("/100", bx + boxW / 2 + sw / 2 + 25, boxTop + 92);
    ctx.textAlign = "left";
  });

  // 11) 푸터 — 사이트 QR코드 + 주소 강조 (아이폰 카톡에서 이미지를 꾹 누르면 QR 링크 인식)
  const urlHost = SITE_CONFIG.url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const footerTop = 1150;
  const footerH = 188;
  roundRect(ctx, PAD, footerTop, W - PAD * 2, footerH, 36);
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(242, 198, 109, 0.38)";
  ctx.stroke();

  const qrBoxSize = 176;
  const qrX = W - PAD - 16 - qrBoxSize;
  const qrY = footerTop + (footerH - qrBoxSize) / 2;
  drawQrCode(ctx, SITE_CONFIG.url, qrX, qrY, qrBoxSize);

  const footerTextX = PAD + 30;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = GOLD_SOFT;
  ctx.font = `800 31px ${SANS}`;
  ctx.fillText(
    SITE_CONFIG.preopen.free3m ? "나도 3개월 무료 관상 보러 가기" : "나도 무료 관상 보러 가기",
    footerTextX,
    footerTop + 56,
  );

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 32px ${SANS}`;
  ctx.fillText(urlHost, footerTextX, footerTop + 100);

  ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
  ctx.font = `600 20px ${SANS}`;
  ctx.fillText(
    `${SITE_CONFIG.brand.name} · 셀카 한 장으로 무료 관상·사주`,
    footerTextX,
    footerTop + 136,
  );

  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.font = `500 17px ${SANS}`;
  ctx.fillText(
    "얼굴 사진은 분석 직후 즉시 폐기 · 재미와 참고용 콘텐츠",
    footerTextX,
    footerTop + 166,
  );

  return canvas;
}

export async function buildShareCardBlob(
  result: AnalysisResult,
  photoDataUrl?: string | null,
  beautyMode: BeautyMode = "radiant",
): Promise<Blob | null> {
  try {
    if (typeof document !== "undefined" && "fonts" in document) {
      await document.fonts.ready;
    }
  } catch {
    // 폰트 로드 대기 실패해도 기본 폰트로 계속
  }
  let photoImg: HTMLImageElement | null = null;
  if (photoDataUrl) {
    try {
      photoImg = await loadPhotoForCanvas(photoDataUrl);
    } catch {
      photoImg = null;
    }
  }
  const canvas = buildShareCardCanvas(result, photoImg, beautyMode);
  return await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.92);
  });
}

export type SaveOrShareOutcome = "shared" | "downloaded" | "cancelled" | "failed";

export async function saveOrShareCard(
  result: AnalysisResult,
  photoDataUrl?: string | null,
  beautyMode: BeautyMode = "radiant",
): Promise<SaveOrShareOutcome> {
  const blob = await buildShareCardBlob(result, photoDataUrl, beautyMode);
  if (!blob) return "failed";

  const safeName = result.profile.name.replace(/[^\p{L}\p{N}_-]/gu, "").slice(0, 12) || "gwansang";
  const filename = `gwansang-card-${safeName}.jpg`;

  const file =
    typeof File !== "undefined"
      ? new File([blob], filename, { type: "image/jpeg" })
      : null;

  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  if (file && nav && typeof nav.share === "function" && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: `${honorificName(result.profile.name)}의 관상 리포트`,
        text: `${result.title} — ${SITE_CONFIG.brand.name}`,
      });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
      // 공유 시트 실패 시 다운로드로 폴백
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "downloaded";
  } catch {
    return "failed";
  }
}
