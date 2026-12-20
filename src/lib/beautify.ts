/**
 * 클라이언트 전용 "뽀샤시" 화사 보정 유틸.
 * - AI 분석 요청에는 보정하지 않은 원본(압축본)을 그대로 보냅니다.
 * - 화면 미리보기·결과 페이지에는 CSS(.beauty-photo + .beauty-frame)로,
 * - 결과 공유 카드(canvas)에는 이 파일의 drawBeautifiedPortrait 로
 *   은은한 소프트 글로우 + 화사한 밝기 + 피부 톤 업을 입힙니다.
 */

export function loadPhotoForCanvas(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("photo load failed"));
    img.src = dataUrl;
  });
}

function roundedRectPath(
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

/** 뽀샤시 보정을 입힌 사진을 만들어 둔 캔버스 (cover 크롭 + 톤 보정 + 소프트 글로우) */
function buildBeautifiedPhotoCanvas(
  img: HTMLImageElement,
  w: number,
  h: number,
): HTMLCanvasElement | null {
  const sourceW = img.naturalWidth || img.width;
  const sourceH = img.naturalHeight || img.height;
  if (!sourceW || !sourceH) return null;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // cover 크롭 (얼굴이 위쪽에 오는 셀카가 많아 세로는 살짝 위로 치우침)
  const scale = Math.max(w / sourceW, h / sourceH);
  const cropW = w / scale;
  const cropH = h / scale;
  const sx = (sourceW - cropW) / 2;
  const sy = Math.max(0, (sourceH - cropH) * 0.28);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, w, h);

  // 톤 보정: 중간톤 밝기 업 + 약한 콘트라스트 완화 + 피부 톤(따뜻한 핑크) 리프트
  try {
    const imageData = ctx.getImageData(0, 0, w, h);
    const d = imageData.data;
    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i += 1) {
      const v = i / 255;
      const lifted = Math.pow(v, 0.88); // 중간톤 화사하게
      const softened = 0.5 + (lifted - 0.5) * 0.95; // 과하지 않게 콘트라스트 완화
      lut[i] = Math.round(Math.max(0, Math.min(1, softened * 0.985 + 0.015)) * 255);
    }
    for (let i = 0; i < d.length; i += 4) {
      let r = lut[d[i]];
      let g = lut[d[i + 1]];
      let b = lut[d[i + 2]];

      // 밝은 영역(피부)일수록 워밍/핑크 톤을 부드럽게 더함
      const lum = (r + g + b) / 3 / 255;
      const skinBias = Math.max(0, Math.min(1, (lum - 0.22) / 0.5));
      r += 7 * skinBias + 2;
      g += 2.5 * skinBias + 1;
      b += 5 * skinBias + 2;

      // 채도 아주 살짝 업
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      r = l + (r - l) * 1.05;
      g = l + (g - l) * 1.05;
      b = l + (b - l) * 1.05;

      d[i] = Math.max(0, Math.min(255, r));
      d[i + 1] = Math.max(0, Math.min(255, g));
      d[i + 2] = Math.max(0, Math.min(255, b));
    }
    ctx.putImageData(imageData, 0, 0);
  } catch {
    // 픽셀 접근이 막혀도(테인트 캔버스 등) 아래 글로우 효과만 적용
  }

  // 소프트 글로우(블룸): 작게 줄였다가 부드럽게 다시 키운 이미지를 screen 합성
  const bloom = document.createElement("canvas");
  bloom.width = Math.max(1, Math.round(w / 9));
  bloom.height = Math.max(1, Math.round(h / 9));
  const bctx = bloom.getContext("2d");
  if (bctx) {
    bctx.imageSmoothingEnabled = true;
    bctx.imageSmoothingQuality = "high";
    bctx.drawImage(canvas, 0, 0, bloom.width, bloom.height);
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.3;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bloom, 0, 0, w, h);
    ctx.restore();
  }

  // 은은한 웜 하이라이트
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const highlight = ctx.createRadialGradient(
    w * 0.5,
    h * 0.33,
    w * 0.04,
    w * 0.5,
    h * 0.42,
    w * 0.78,
  );
  highlight.addColorStop(0, "rgba(255, 245, 235, 0.2)");
  highlight.addColorStop(0.55, "rgba(255, 228, 238, 0.08)");
  highlight.addColorStop(1, "rgba(255, 228, 238, 0)");
  ctx.fillStyle = highlight;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  return canvas;
}

/**
 * 뽀샤시 보정된 인물 사진을 둥근 사각형(radius) 프레임으로 그립니다.
 * 뒤에 은은한 글로우와 골드 테두리가 함께 그려집니다.
 */
export function drawBeautifiedPortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const cx = x + w / 2;
  const cy = y + h / 2;

  // 1) 뒤 은은한 글로우
  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy, w * 0.22, cx, cy, w * 0.92);
  halo.addColorStop(0, "rgba(255, 224, 196, 0.38)");
  halo.addColorStop(0.55, "rgba(196, 181, 253, 0.2)");
  halo.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(x - w * 0.6, y - h * 0.6, w * 2.2, h * 2.2);
  ctx.restore();

  // 2) 뽀샤시 보정 사진 (둥근 클립)
  const photo = buildBeautifiedPhotoCanvas(img, w, h);
  if (photo) {
    ctx.save();
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.drawImage(photo, x, y);
    ctx.restore();
  }

  // 3) 골드 테두리
  ctx.save();
  roundedRectPath(ctx, x, y, w, h, radius);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(242, 198, 109, 0.9)";
  ctx.shadowColor = "rgba(242, 198, 109, 0.55)";
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.restore();
}
