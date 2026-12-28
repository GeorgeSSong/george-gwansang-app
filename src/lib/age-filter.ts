"use client";

/**
 * 내 과거·미래 모습 — 자체 캔버스 나이 필터 (fal AI 미사용).
 *
 * 배경: fal 나이 변환 모델은 같은 설정에서도 결과가 매번 흔들려
 * 60대가 80대처럼, 70대가 60대처럼 나오는 순서 역전이 반복됐다.
 * 이 필터는 셀카 픽셀 위에 나이대별 고정 강도를 단조 증가로 입히므로
 * 순서가 절대 뒤바뀌지 않고 본인 얼굴이 그대로 유지된다. 비용 0, 즉시 완료.
 *
 * 강도표 (단조 증가 보장):
 *  20대 젊게(피부 밝게·부드럽게) / 30대 원본 그대로 /
 *  40대 살짝 / 50대 40대보다 조금 더(흰머리 금지) /
 *  60대 조금 더 + 머리 회색 살짝 + 숱 느낌 감소 /
 *  70대 60대보다 조금 더 + 회색 더
 */
import type { SelfAgeDecade } from "./soulmate-age";

export interface AgeFilterParams {
  /** 젊게 강도 0~1 (20대만) */
  youth: number;
  /** 노화 강도 0~1 — 나이대 순서대로 단조 증가 */
  age: number;
  /** 머리 회색화 0~1 — 50대까지 0(흰머리 금지), 60대부터 증가 */
  gray: number;
}

export const AGE_FILTER_PARAMS: Record<SelfAgeDecade, AgeFilterParams> = {
  20: { youth: 1, age: 0, gray: 0 },
  30: { youth: 0, age: 0, gray: 0 },
  40: { youth: 0, age: 0.35, gray: 0 },
  50: { youth: 0, age: 0.55, gray: 0 },
  60: { youth: 0, age: 0.8, gray: 0.38 },
  70: { youth: 0, age: 1, gray: 0.62 },
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = dataUrl;
  });
}

/** 분리형 박스 블러 (마스크 부드럽게) */
function boxBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const r = Math.max(1, Math.round(radius));
  for (let y = 0; y < h; y += 1) {
    let sum = 0;
    const row = y * w;
    for (let x = -r; x <= r; x += 1) sum += src[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x += 1) {
      tmp[row + x] = sum / (2 * r + 1);
      const xa = Math.max(0, x - r);
      const xb = Math.min(w - 1, x + r + 1);
      sum += src[row + xb] - src[row + xa];
    }
  }
  for (let x = 0; x < w; x += 1) {
    let sum = 0;
    for (let y = -r; y <= r; y += 1) sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y += 1) {
      out[y * w + x] = sum / (2 * r + 1);
      const ya = Math.max(0, y - r);
      const yb = Math.min(h - 1, y + r + 1);
      sum += tmp[yb * w + x] - tmp[ya * w + x];
    }
  }
  return out;
}

interface FaceBox { x: number; y: number; w: number; h: number }

/** 피부색 마스크에서 얼굴 영역 추정 — 가장 큰 피부 덩어리(얼굴)만 사용해
 *  옷·천장 같은 피부색 배경에 끌려가지 않게 한다. 실패하면 중앙 영역 폴백. */
function estimateFaceBox(skin: Float32Array, w: number, h: number): FaceBox {
  const step = 4;
  const gw = Math.ceil(w / step);
  const gh = Math.ceil(h / step);
  const grid = new Uint8Array(gw * gh);
  for (let gy = 0; gy < gh; gy += 1) {
    for (let gx = 0; gx < gw; gx += 1) {
      if (skin[Math.min(h - 1, gy * step) * w + Math.min(w - 1, gx * step)] > 0.5) {
        grid[gy * gw + gx] = 1;
      }
    }
  }
  const seen = new Uint8Array(gw * gh);
  let best: number[] = [];
  for (let i = 0; i < grid.length; i += 1) {
    if (!grid[i] || seen[i]) continue;
    const comp: number[] = [];
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const cur = stack.pop() as number;
      comp.push(cur);
      const cx = cur % gw;
      const cy = Math.floor(cur / gw);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const ni = ny * gw + nx;
        if (grid[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
    if (comp.length > best.length) best = comp;
  }
  if (best.length < 80) {
    return { x: w * 0.22, y: h * 0.12, w: w * 0.56, h: h * 0.62 };
  }
  const xs = best.map((i) => (i % gw) * step).sort((a, b) => a - b);
  const ys = best.map((i) => Math.floor(i / gw) * step).sort((a, b) => a - b);
  const pct = (arr: number[], p: number) => arr[Math.min(arr.length - 1, Math.floor(arr.length * p))];
  const x0 = pct(xs, 0.02);
  const x1 = pct(xs, 0.98);
  const y0 = pct(ys, 0.02);
  const fw = Math.max(40, x1 - x0);
  // 목까지 이어진 덩어리이므로 세로는 얼굴 비율(가로×1.28)로 제한
  const fh = Math.min(h - y0, fw * 1.28);
  return { x: x0, y: y0, w: fw, h: fh };
}

/** 고정 시드 난수 — 검버섯 위치가 나이대마다 같아야 강도만 단조 증가한다 */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawWrinkles(
  ctx: CanvasRenderingContext2D,
  face: FaceBox,
  age: number,
) {
  if (age <= 0) return;
  const { x, y, w: fw, h: fh } = face;
  const cx = x + fw / 2;
  const alpha = 0.04 + 0.15 * age;
  ctx.save();
  ctx.strokeStyle = `rgba(70,42,28,${alpha.toFixed(3)})`;
  ctx.lineCap = "round";
  ctx.shadowColor = `rgba(70,42,28,${(alpha * 0.8).toFixed(3)})`;
  ctx.shadowBlur = Math.max(2, fw * 0.008);
  const line = (pts: Array<[number, number]>, widthScale = 1) => {
    ctx.lineWidth = Math.max(1, fw * 0.007 * widthScale);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i += 1) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.stroke();
  };
  // 이마 가로 주름 3줄 (강할수록 또렷)
  for (let i = 0; i < 3; i += 1) {
    const yy = y + fh * (0.1 + i * 0.07);
    const half = fw * (0.3 - i * 0.03);
    line([[cx - half, yy + fh * 0.012], [cx, yy - fh * 0.008], [cx + half, yy + fh * 0.012]], 0.9);
  }
  // 미간 세로 주름
  for (const s of [-1, 1]) {
    line([
      [cx + s * fw * 0.045, y + fh * 0.3],
      [cx + s * fw * 0.04, y + fh * 0.38],
    ], 0.8);
  }
  const eyeY = y + fh * 0.42;
  for (const s of [-1, 1]) {
    const eyeCx = cx + s * fw * 0.21;
    // 눈가 까마귀발
    for (let i = -1; i <= 1; i += 1) {
      line([
        [eyeCx + s * fw * 0.13, eyeY + i * fh * 0.012],
        [eyeCx + s * fw * 0.21, eyeY + i * fh * 0.035],
      ], 0.7);
    }
    // 눈 밑 처짐선
    line([
      [eyeCx - fw * 0.11, eyeY + fh * 0.07],
      [eyeCx, eyeY + fh * 0.095],
      [eyeCx + fw * 0.11, eyeY + fh * 0.07],
    ], 0.8);
    // 팔자 주름
    line([
      [cx + s * fw * 0.13, y + fh * 0.66],
      [cx + s * fw * 0.19, y + fh * 0.76],
      [cx + s * fw * 0.17, y + fh * 0.85],
    ], 1.1);
    // 입가 마리오네트
    line([
      [cx + s * fw * 0.16, y + fh * 0.86],
      [cx + s * fw * 0.18, y + fh * 0.94],
    ], 0.8);
  }
  // 볼 처짐 음영 (양쪽 아래 볼)
  for (const s of [-1, 1]) {
    const gx = cx + s * fw * 0.34;
    const gy = y + fh * 0.78;
    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, fw * 0.22);
    grad.addColorStop(0, `rgba(80,50,35,${(0.1 * age).toFixed(3)})`);
    grad.addColorStop(1, "rgba(80,50,35,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(gx - fw * 0.22, gy - fw * 0.22, fw * 0.44, fw * 0.44);
  }
  // 검버섯 — 50대부터, 같은 위치에 진하기만 증가
  if (age >= 0.5) {
    const rnd = seeded(20261229);
    ctx.shadowBlur = 0;
    for (let i = 0; i < 26; i += 1) {
      const side = rnd() < 0.5 ? -1 : 1;
      const px = cx + side * fw * (0.12 + rnd() * 0.3);
      const py = y + fh * (0.15 + rnd() * 0.55);
      const pr = fw * (0.004 + rnd() * 0.008);
      ctx.fillStyle = `rgba(105,70,45,${(0.16 * (age - 0.4)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * 셀카(data URL)에 나이대 필터를 입혀 JPEG data URL로 돌려준다.
 * 30대는 원본 그대로(리사이즈만). 실패하면 throw — 호출 쪽에서 차감하지 않는다.
 */
export async function applyAgeFilter(
  photoDataUrl: string,
  decade: SelfAgeDecade,
): Promise<string> {
  const params = AGE_FILTER_PARAMS[decade];
  const img = await loadImage(photoDataUrl);
  const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(img, 0, 0, w, h);
  if (params.age === 0 && params.youth === 0) {
    return canvas.toDataURL("image/jpeg", 0.9);
  }

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const n = w * h;

  // 블러본 (디테일 강조/젊게 부드럽게용) — 축소 후 확대
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(w / 10));
  small.height = Math.max(1, Math.round(h / 10));
  const sctx = small.getContext("2d", { willReadFrequently: true });
  if (!sctx) throw new Error("canvas unavailable");
  sctx.drawImage(canvas, 0, 0, small.width, small.height);
  const blurCanvas = document.createElement("canvas");
  blurCanvas.width = w;
  blurCanvas.height = h;
  const bctx = blurCanvas.getContext("2d", { willReadFrequently: true });
  if (!bctx) throw new Error("canvas unavailable");
  bctx.imageSmoothingEnabled = true;
  bctx.drawImage(small, 0, 0, w, h);
  const blur = bctx.getImageData(0, 0, w, h).data;

  // 피부 마스크 (YCbCr 피부 범위)
  const skinRaw = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const inSkin = cb >= 77 && cb <= 118 && cr >= 145 && cr <= 173 && r > g && g >= b;
    skinRaw[i] = inSkin ? 1 : 0;
  }
  const face = estimateFaceBox(skinRaw, w, h);
  const skin = boxBlur(skinRaw, w, h, Math.max(2, w * 0.006));

  // 머리 마스크: 얼굴 위·양옆의 어두운 비피부 영역
  const hairRaw = new Float32Array(n);
  if (params.gray > 0) {
    const hx0 = face.x - face.w * 0.28;
    const hx1 = face.x + face.w * 1.28;
    const hy1 = face.y + face.h * 0.3;
    for (let yy = 0; yy < h; yy += 1) {
      for (let xx = 0; xx < w; xx += 1) {
        if (xx < hx0 || xx > hx1 || yy > hy1) continue;
        const i = yy * w + xx;
        const r = data[i * 4];
        const g = data[i * 4 + 1];
        const b = data[i * 4 + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum < 110 && sat < 70 && skinRaw[i] === 0) {
          // 아래쪽 경계는 서서히 옅어지게 해 회색 띠가 끊겨 보이지 않게 한다
          hairRaw[i] = clamp01((hy1 - yy) / (face.h * 0.14));
        }
      }
    }
  }
  const hair = params.gray > 0 ? boxBlur(hairRaw, w, h, Math.max(2, w * 0.004)) : hairRaw;

  const { age, youth, gray } = params;
  for (let i = 0; i < n; i += 1) {
    const o = i * 4;
    let r = data[o];
    let g = data[o + 1];
    let b = data[o + 2];
    const sw = skin[i];

    if (sw > 0.02 && age > 0) {
      // 기존 주름·결 디테일 강조 (원본-블러 차이 증폭)
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const blurLum = 0.299 * blur[o] + 0.587 * blur[o + 1] + 0.114 * blur[o + 2];
      const detail = (lum - blurLum) * 0.9 * age * sw;
      const ratio = lum > 1 ? (lum + detail) / lum : 1;
      r *= ratio; g *= ratio; b *= ratio;
      // 채도 감소 + 살짝 어둡고 누렇게
      const grayV = 0.299 * r + 0.587 * g + 0.114 * b;
      const desat = 0.2 * age * sw;
      r += (grayV - r) * desat;
      g += (grayV - g) * desat;
      b += (grayV - b) * desat;
      const darken = 1 - 0.045 * age * sw;
      r *= darken;
      g *= darken * (1 - 0.012 * age * sw);
      b *= darken * (1 - 0.07 * age * sw);
    }

    if (sw > 0.02 && youth > 0) {
      // 젊게: 블러본과 섞어 부드럽게 + 밝게 + 혈색
      const mix = 0.55 * youth * sw;
      r += (blur[o] - r) * mix;
      g += (blur[o + 1] - g) * mix;
      b += (blur[o + 2] - b) * mix;
      const bright = 1 + 0.07 * youth * sw;
      r *= bright;
      g *= bright;
      b *= bright * (1 - 0.02 * youth * sw);
    }

    if (gray > 0 && hair[i] > 0.02) {
      // 머리 회색화 + 숱 느낌 감소(대비 완화·밝게)
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const target = Math.min(205, 95 + lum * 0.85);
      const mix = clamp01(gray * hair[i]);
      r += (target - r) * mix;
      g += (target - g) * mix;
      b += (target * 1.02 - b) * mix;
    }

    data[o] = clamp255(r);
    data[o + 1] = clamp255(g);
    data[o + 2] = clamp255(b);
  }
  ctx.putImageData(imageData, 0, 0);

  // 얼굴 위치 기반 주름 음영 (강도 단조 증가)
  drawWrinkles(ctx, face, age);

  return canvas.toDataURL("image/jpeg", 0.9);
}
