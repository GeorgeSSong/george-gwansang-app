/**
 * 클라이언트 전용 얼굴 사진 준비 유틸.
 * - 브라우저 canvas에서 최대 변 768px 이하로 리사이즈
 * - JPEG 품질을 조절해 300KB 이하로 압축
 * - canvas 재인코딩 과정에서 EXIF(위치·촬영정보) 메타데이터가 자동 제거됩니다.
 *
 * 촬영 직후 흰 화면 방지 원칙:
 * - 찍은 사진은 호출 측에서 원본 그대로 먼저 보여주고, 이 준비 작업은
 *   화면이 그려진 뒤 백그라운드에서 진행합니다.
 * - 인코딩은 동기 toDataURL 반복 대신 비동기 toBlob 을 사용해
 *   메인 스레드를 오래 막지 않습니다.
 */

export class ImagePrepError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImagePrepError";
  }
}

export interface PreparedImage {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
}

export const MAX_SIDE = 768;
export const MAX_BYTES = 450 * 1024;
const MAX_INPUT_BYTES = 25 * 1024 * 1024;

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

/** 다음 프레임이 그려질 틈을 줍니다 (백그라운드 처리 단계 사이 양보용). */
function yieldToMain(): Promise<void> {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

/**
 * 파일을 디코딩해 곧바로 maxSide 이하의 작은 canvas로 축소합니다.
 *
 * 중요: iOS Safari(WebKit)는 createImageBitmap의 resizeWidth/resizeQuality
 * 옵션을 무시하고 풀해상도(예: 3024×4032) 비트맵을 돌려줍니다. 그 비트맵
 * 크기로 canvas를 만들면 촬영 직후 메모리 압박으로 웹뷰가 죽어 하얀 화면이
 * 됩니다. 그래서 canvas는 처음부터 목표 크기로만 만들고, 풀해상도 디코딩본은
 * 축소 그리기가 끝나자마자 해제합니다.
 */
/**
 * 캔버스가 사실상 빈 화면인지 전체 격자 표본으로 검사합니다.
 * iOS에서 큰 사진 drawImage가 조용히 실패하면 배경색만 남은 단색 캔버스가 됩니다.
 * 이전 검사는 좌상단 32×32에서 "흰색"만 봤기 때문에, 어두운 배경(#07040f)으로
 * 채운 실패 캔버스를 정상으로 통과시켰습니다. 색과 무관하게 단색이면 빈 것으로 봅니다.
 * 실제 셀카는 어두운 곳에서 찍어도 밝기 표준편차가 이보다 훨씬 큽니다.
 */
function isBlankCanvas(canvas: HTMLCanvasElement): boolean {
  try {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return true;
    // getImageData는 GPU→CPU 동기 읽기로 메인 스레드를 막습니다.
    // 타일마다 64번 부르지 않고 한 번만 읽어 stride로 표본을 뽑습니다.
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    let sumSq = 0;
    let opaque = 0;
    let n = 0;
    const step = Math.max(4, Math.floor(data.length / 4096 / 4) * 4);
    for (let i = 0; i < data.length; i += step) {
      if (data[i + 3] > 10) opaque += 1;
      const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
      sum += v;
      sumSq += v * v;
      n += 1;
    }
    if (n === 0 || opaque < n * 0.5) return true;
    const mean = sum / n;
    const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
    return std < 2 || (mean > 248 && std < 3);
  } catch {
    return false;
  }
}

async function decodeDownscaledCanvas(
  file: File,
  maxSide: number,
  displayedImg?: HTMLImageElement | null,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const drawScaled = (
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
    side: number = maxSide,
  ): { canvas: HTMLCanvasElement; width: number; height: number } => {
    const scale = Math.min(1, side / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ImagePrepError("이 브라우저에서는 사진을 처리할 수 없어요.");
    // 흰 배경 금지: 그리기가 실패해도 하얀 화면이 되지 않게 어두운 배경
    ctx.fillStyle = "#07040f";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, width, height);
    if (isBlankCanvas(canvas)) {
      canvas.width = 0;
      canvas.height = 0;
      throw new ImagePrepError("blank-canvas");
    }
    return { canvas, width, height };
  };

  // 화면에 이미 떠 있는 원본 <img>가 있으면 그 디코딩본을 재사용합니다.
  // 같은 사진을 createImageBitmap으로 또 풀해상도 디코딩하면(특히 iOS는
  // resize 옵션을 무시) 표시 중인 원본과 합쳐 메모리 압박이 커져
  // 웹뷰가 죽고 하얀 화면이 될 수 있습니다.
  if (displayedImg && displayedImg.naturalWidth > 0 && displayedImg.naturalHeight > 0) {
    for (const side of [maxSide, 512, 384]) {
      try {
        return drawScaled(displayedImg, displayedImg.naturalWidth, displayedImg.naturalHeight, side);
      } catch {
        // 다음 크기
      }
    }
    // 표시본에서 못 그리면 아래 일반 경로로 폴백
  }

  if (typeof createImageBitmap === "function") {
    // 축소 옵션을 지원하는 브라우저(Chrome 등)는 디코딩 단계에서 줄여줍니다.
    // 무시하는 브라우저(Safari)에서도 아래 drawScaled가 작은 canvas에만 그리므로 안전합니다.
    for (const options of [
      { imageOrientation: "from-image", resizeWidth: maxSide, resizeQuality: "high" },
      { imageOrientation: "from-image" },
      undefined,
    ] as const) {
      try {
        const bitmap = options
          ? await createImageBitmap(file, options as ImageBitmapOptions)
          : await createImageBitmap(file);
        try {
          if (!bitmap.width || !bitmap.height) continue;
          // 빈 캔버스면 더 작은 크기로 재시도 (메모리 압박 완화)
          for (const side of [maxSide, 512, 384]) {
            try {
              return drawScaled(bitmap, bitmap.width, bitmap.height, side);
            } catch {
              // 다음 크기
            }
          }
          continue;
        } finally {
          bitmap.close();
        }
      } catch {
        // 다음 방식으로 재시도
      }
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.decoding = "async";
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new ImagePrepError("이미지를 읽을 수 없어요. 다른 사진으로 다시 시도해 주세요."));
      el.src = url;
    });
    if (!img.naturalWidth || !img.naturalHeight) {
      throw new ImagePrepError("이미지를 읽을 수 없어요. 다른 사진으로 다시 시도해 주세요.");
    }
    for (const side of [maxSide, 512, 384]) {
      try {
        return drawScaled(img, img.naturalWidth, img.naturalHeight, side);
      } catch {
        // 다음 크기
      }
    }
    throw new ImagePrepError("사진을 처리하지 못했어요. 다른 사진으로 다시 시도해 주세요.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadImage(
  file: File,
  displayedImg?: HTMLImageElement | null,
): Promise<LoadedImage> {
  const { canvas, width, height } = await decodeDownscaledCanvas(file, MAX_SIDE, displayedImg);
  return {
    source: canvas,
    width,
    height,
    cleanup: () => {
      // canvas 백킹 스토어를 즉시 반환해 iOS 메모리 압박을 줄입니다.
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}

/** canvas를 비동기로 JPEG 인코딩해 data URL로 돌려줍니다 (동기 toDataURL 반복 회피). */
async function encodeJpegDataUrl(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<{ dataUrl: string; bytes: number }> {
  const blob = await new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality);
    } else {
      resolve(null);
    }
  });
  if (blob) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new ImagePrepError("사진을 처리하지 못했어요. 다른 사진으로 다시 시도해 주세요."));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, bytes: blob.size };
  }
  // toBlob을 쓸 수 없는 환경 폴백 (한 번만 동기 인코딩)
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  const comma = dataUrl.indexOf(",");
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  let padding = 0;
  if (b64.endsWith("==")) padding = 2;
  else if (b64.endsWith("=")) padding = 1;
  return { dataUrl, bytes: Math.floor((b64.length * 3) / 4) - padding };
}

export async function prepareFaceImage(
  file: File,
  displayedImg?: HTMLImageElement | null,
): Promise<PreparedImage> {
  if (!file.type.startsWith("image/")) {
    throw new ImagePrepError("사진 파일(jpg, png, webp 등)만 업로드할 수 있어요.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new ImagePrepError("사진 파일이 너무 커요. 25MB 이하의 사진을 선택해 주세요.");
  }

  // 축소 캔버스 하나로 바로 인코딩합니다. 예전에는 축소 캔버스를 또 다른
  // 캔버스에 다시 그렸는데, 캔버스 한 장이 더 생기는 만큼 메모리 압박과
  // 조용한 그리기 실패 지점이 늘어났습니다.
  const loaded = await loadImage(file, displayedImg);
  try {
    if (!loaded.width || !loaded.height) {
      throw new ImagePrepError("이미지를 읽을 수 없어요. 다른 사진으로 다시 시도해 주세요.");
    }
    const canvas = loaded.source as HTMLCanvasElement;
    let width = loaded.width;
    let height = loaded.height;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await yieldToMain();
      let smallest = "";
      let smallestBytes = Number.POSITIVE_INFINITY;
      for (const quality of [0.8, 0.66]) {
        const { dataUrl, bytes } = await encodeJpegDataUrl(canvas, quality);
        if (bytes < smallestBytes) {
          smallest = dataUrl;
          smallestBytes = bytes;
        }
        if (bytes <= MAX_BYTES) {
          return { dataUrl, width, height, bytes };
        }
        await yieldToMain();
      }
      if (smallestBytes <= MAX_BYTES) {
        return { dataUrl: smallest, width, height, bytes: smallestBytes };
      }
      // 품질을 낮춰도 크면 작은 캔버스로 한 번 더 축소 (원본은 이미 작은 캔버스)
      const nextW = Math.max(1, Math.round(width * 0.82));
      const nextH = Math.max(1, Math.round(height * 0.82));
      const next = document.createElement("canvas");
      next.width = nextW;
      next.height = nextH;
      const ctx = next.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "#07040f";
      ctx.fillRect(0, 0, nextW, nextH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(canvas, 0, 0, nextW, nextH);
      if (isBlankCanvas(next)) {
        next.width = 0;
        next.height = 0;
        break;
      }
      canvas.width = nextW;
      canvas.height = nextH;
      const selfCtx = canvas.getContext("2d");
      if (!selfCtx) break;
      selfCtx.drawImage(next, 0, 0);
      next.width = 0;
      next.height = 0;
      width = nextW;
      height = nextH;
    }

    throw new ImagePrepError(
      "사진을 압축하지 못했어요. 다른 사진을 선택해 주세요.",
    );
  } finally {
    loaded.cleanup();
  }
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

/** 데모 체험 모드에서 사진 대신 보여지는 샘플 이미지 data URL */
export function makeDemoPlaceholderImage(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 200;
  canvas.height = 240;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const grad = ctx.createLinearGradient(0, 0, 200, 240);
  grad.addColorStop(0, "#2a1b56");
  grad.addColorStop(0.55, "#5b3fb0");
  grad.addColorStop(1, "#c79a52");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 200, 240);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "700 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("DEMO", 100, 118);
  ctx.font = "500 13px sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText("sample", 100, 142);
  return canvas.toDataURL("image/jpeg", 0.7);
}

/**
 * 나이 변환 전용 입력본 — 얼굴 중심 정사각 크롭 + 최대 1024px 고품질.
 * 분석용 768px 압축본을 그대로 보내면 얼굴 디테일이 적어 FLUX Edit가
 * 얼굴을 새로 그리는 비중이 커지고 다른 인물이 되기 쉽다(2026-12-29 조사).
 * 촬영 원본 파일에서 따로 만들어 보관한다.
 */
export async function prepareAgeTransformImage(file: File): Promise<PreparedImage | null> {
  try {
    if (!file.type.startsWith("image/") || file.size > MAX_INPUT_BYTES) return null;
    const { canvas, width, height } = await decodeDownscaledCanvas(file, 1024);
    try {
      // 얼굴 중심 추정: FaceDetector가 있으면 bbox 중심, 없으면 셀카 관례(가로 중앙·세로 42%)
      let cx = width / 2;
      let cy = height * 0.42;
      const Ctor = (window as unknown as { FaceDetector?: new (o?: object) => { detect: (s: CanvasImageSource) => Promise<Array<{ boundingBox?: { x: number; y: number; width: number; height: number } }>> } }).FaceDetector;
      if (Ctor) {
        try {
          const faces = await Promise.race([
            new Ctor({ fastMode: true, maxDetectedFaces: 1 }).detect(canvas),
            new Promise<never>((_, rej) => window.setTimeout(() => rej(new Error("timeout")), 2000)),
          ]);
          const box = faces?.[0]?.boundingBox;
          if (box && box.width > 0) {
            cx = box.x + box.width / 2;
            cy = box.y + box.height / 2;
          }
        } catch { /* 휴리스틱 사용 */ }
      }
      const side = Math.min(width, height);
      const sx = Math.max(0, Math.min(width - side, Math.round(cx - side / 2)));
      const sy = Math.max(0, Math.min(height - side, Math.round(cy - side / 2)));
      const out = document.createElement("canvas");
      out.width = side;
      out.height = side;
      const ctx = out.getContext("2d");
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(canvas, sx, sy, side, side, 0, 0, side, side);
      if (isBlankCanvas(out)) { out.width = 0; out.height = 0; return null; }
      for (const quality of [0.9, 0.82, 0.74]) {
        const { dataUrl, bytes } = await encodeJpegDataUrl(out, quality);
        if (bytes <= 900 * 1024 || quality === 0.74) {
          out.width = 0; out.height = 0;
          return { dataUrl, width: side, height: side, bytes };
        }
      }
      return null;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } catch {
    return null;
  }
}
