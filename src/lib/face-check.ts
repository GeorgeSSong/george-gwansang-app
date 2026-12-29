/**
 * 클라이언트 1차 사람 얼굴 검사 (사진 선택/촬영 직후).
 *
 * 원칙: "정상 셀카 오탐 방지"가 최우선입니다.
 *  - 브라우저가 FaceDetector(Shape Detection API)를 지원하면 그 결과를 활용하되,
 *    0개로 나왔더라도 피부색 근거가 조금이라도 있으면 통과시켜 서버 AI(2차)에 맡깁니다.
 *  - FaceDetector가 없는 브라우저(iOS Safari 등)에서는 정말 확실한 경우만 거릅니다.
 *      · 빈 사진 · 단색 사진 · 완전히 까맣거나 하얀 사진
 *      · 하늘·풀밭 위주 풍경이면서 피부색 픽셀이 사실상 0인 사진
 *  - 동물·사물·음식·화면 캡처 같은 나머지 반려는 서버 AI Vision 2차 검사가 담당합니다.
 *  - 어떤 오류가 나도 절대 사진을 막지 않습니다(ok: true 로 통과).
 */

export interface ClientFaceCheckResult {
  ok: boolean;
  reason?: "blank" | "no_face" | "landscape" | "multiple_faces";
  detail?: string;
}

const SAMPLE_SIDE = 192;
const DETECTOR_TIMEOUT_MS = 2500;

interface ImageStats {
  meanLuma: number;
  stdLuma: number;
  /** 중앙 가중치를 섞은 부드러운 YCbCr 피부 마스크 평균 (0~1) */
  skinRatio: number;
  /** 고전적 피부 범위를 그대로 만족하는 픽셀 비율 (0~1) */
  strictSkinRatio: number;
  /** 하늘(파랑)·초목(초록) 위주 픽셀 비율 (0~1) */
  natureRatio: number;
  /** 이웃 픽셀 간 평균 밝기 차이 (0~255) */
  detail: number;
}

interface FaceDetectorLike {
  detect(source: CanvasImageSource): Promise<unknown[]>;
}

type FaceDetectorCtor = new (options?: {
  fastMode?: boolean;
  maxDetectedFaces?: number;
}) => FaceDetectorLike;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

async function loadSampleCanvas(
  dataUrl: string,
): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null> {
  if (typeof document === "undefined") return null;
  const img = new Image();
  img.decoding = "async";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("image load failed"));
    img.src = dataUrl;
  });
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) return null;
  const scale = Math.min(1, SAMPLE_SIDE / Math.max(srcW, srcH));
  const w = Math.max(8, Math.round(srcW * scale));
  const h = Math.max(8, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx };
}

function measureStats(ctx: CanvasRenderingContext2D, w: number, h: number): ImageStats {
  const { data } = ctx.getImageData(0, 0, w, h);
  const n = w * h;
  const luma = new Float32Array(n);
  let sumLuma = 0;
  let sumSq = 0;
  let skinSum = 0;
  let strictSkin = 0;
  let nature = 0;

  for (let y = 0; y < h; y += 1) {
    const cy = (y + 0.5) / h - 0.46;
    const cyTerm = (cy * cy) / (2 * 0.4 * 0.4);
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const p = i * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];

      const yy = 0.299 * r + 0.587 * g + 0.114 * b;
      luma[i] = yy;
      sumLuma += yy;
      sumSq += yy * yy;

      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

      // beautify.ts 와 같은 넉넉한 소프트 피부 밴드 + 중앙 가중치
      let m =
        smoothstep(68, 84, cb) *
        (1 - smoothstep(122, 136, cb)) *
        smoothstep(128, 142, cr) *
        (1 - smoothstep(168, 184, cr)) *
        smoothstep(20, 44, yy) *
        (1 - smoothstep(236, 252, yy)) *
        smoothstep(2, 20, cr - cb);
      if (m > 0) {
        const cx = (x + 0.5) / w - 0.5;
        const prior = 0.6 + 0.4 * Math.exp(-((cx * cx) / (2 * 0.36 * 0.36) + cyTerm));
        m *= prior;
      }
      skinSum += m;

      // 고전적인 YCbCr 피부 범위(Cb 77~127, Cr 133~173)를 그대로 만족하는지
      if (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && yy >= 40 && yy <= 240 && cr - cb >= 8) {
        strictSkin += 1;
      }

      // 하늘(파랑) · 초목(초록) 위주인지
      const blueSky = b > r + 15 && b >= g && b > 90;
      const greenLeaf = g > r + 8 && g > b + 8 && g > 50;
      if (blueSky || greenLeaf) nature += 1;
    }
  }

  // 이웃 픽셀 간 평균 밝기 차이 (빈/단색 사진 판별)
  let diffSum = 0;
  let diffCount = 0;
  for (let y = 0; y < h; y += 1) {
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      const i = row + x;
      if (x + 1 < w) {
        diffSum += Math.abs(luma[i] - luma[i + 1]);
        diffCount += 1;
      }
      if (y + 1 < h) {
        diffSum += Math.abs(luma[i] - luma[i + w]);
        diffCount += 1;
      }
    }
  }

  const meanLuma = sumLuma / n;
  const variance = Math.max(0, sumSq / n - meanLuma * meanLuma);

  return {
    meanLuma,
    stdLuma: Math.sqrt(variance),
    skinRatio: skinSum / n,
    strictSkinRatio: strictSkin / n,
    natureRatio: nature / n,
    detail: diffCount > 0 ? diffSum / diffCount : 0,
  };
}

async function runFaceDetector(canvas: HTMLCanvasElement): Promise<{ worked: boolean; faces: number }> {
  if (typeof window === "undefined") return { worked: false, faces: 0 };
  const ctor = (window as unknown as { FaceDetector?: FaceDetectorCtor }).FaceDetector;
  if (typeof ctor !== "function") return { worked: false, faces: 0 };
  try {
    const detector = new ctor({ fastMode: true, maxDetectedFaces: 3 });
    const faces = await Promise.race([
      detector.detect(canvas),
      new Promise<null>((resolve) => {
        window.setTimeout(() => resolve(null), DETECTOR_TIMEOUT_MS);
      }),
    ]);
    if (!Array.isArray(faces)) return { worked: false, faces: 0 };
    return { worked: true, faces: faces.length };
  } catch {
    return { worked: false, faces: 0 };
  }
}

/**
 * 사진(data URL)이 사람 얼굴 후보인지 가볍게 확인합니다.
 * 반려(ok: false)는 "확실히 사람 얼굴이 아닐 때"만 내려줍니다.
 */
export async function checkHumanFaceOnClient(dataUrl: string): Promise<ClientFaceCheckResult> {
  try {
    const sample = await loadSampleCanvas(dataUrl);
    if (!sample) return { ok: true };
    const { canvas, ctx } = sample;
    const stats = measureStats(ctx, canvas.width, canvas.height);

    // 1) 빈 사진 · 단색 사진 · 렌즈 가림/완전 백지
    const nearUniform = stats.stdLuma < 4 && stats.detail < 1.5;
    // 어두운 곳 셀카는 평균 밝기가 낮아도 얼굴 명암(std)이 살아 있습니다.
    // 단색에 가까운 경우만 빈 사진으로 봅니다.
    const pitchBlack = stats.meanLuma < 5 && stats.stdLuma < 6;
    const pureWhite = stats.meanLuma > 250 && stats.stdLuma < 4;
    if (nearUniform || pitchBlack || pureWhite) {
      return {
        ok: false,
        reason: "blank",
        detail: "사진이 비어 있거나 단색으로만 보여요.",
      };
    }

    // 2) FaceDetector 지원 브라우저(주로 Chrome·Android)에서는 감지 결과 활용
    const detector = await runFaceDetector(canvas);
    if (detector.faces >= 2) {
      return {
        ok: false,
        reason: "multiple_faces",
        detail: "여러 사람의 얼굴이 보여요. 한 사람만 찍어 주세요.",
      };
    }
    if (detector.faces > 0) return { ok: true };

    // 3) 풍경(하늘·초목) 위주이면서 피부색 근거가 사실상 없는 사진
    if (stats.natureRatio > 0.35 && stats.strictSkinRatio < 0.002 && stats.skinRatio < 0.012) {
      return {
        ok: false,
        reason: "landscape",
        detail: "풍경 사진처럼 사람 얼굴이 보이지 않아요.",
      };
    }

    // 4) 얼굴 감지기가 작동했는데 얼굴 0개 + 피부색 근거도 거의 없음 → 확실히 비인간 이미지
    if (detector.worked && stats.strictSkinRatio < 0.015 && stats.skinRatio < 0.07) {
      return {
        ok: false,
        reason: "no_face",
        detail: "사람 얼굴을 찾지 못했어요.",
      };
    }

    // 그 밖에는 모두 통과시켜 서버 AI(2차)가 최종 판별합니다.
    return { ok: true };
  } catch {
    // 1차 검사는 어떠한 경우에도 정상 사진을 막지 않습니다.
    return { ok: true };
  }
}
