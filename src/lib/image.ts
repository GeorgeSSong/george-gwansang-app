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
export const MAX_BYTES = 300 * 1024;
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
async function decodeDownscaledCanvas(
  file: File,
  maxSide: number,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const drawScaled = (
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
  ): { canvas: HTMLCanvasElement; width: number; height: number } => {
    const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ImagePrepError("이 브라우저에서는 사진을 처리할 수 없어요.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, width, height);
    return { canvas, width, height };
  };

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
          return drawScaled(bitmap, bitmap.width, bitmap.height);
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
    return drawScaled(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadImage(file: File): Promise<LoadedImage> {
  const { canvas, width, height } = await decodeDownscaledCanvas(file, MAX_SIDE);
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

/**
 * 촬영 직후 즉시 보여줄 축소 미리보기 object URL.
 * 원본 풀해상도(수천만 픽셀)를 <img>에 그대로 올리면 iOS 웹뷰가
 * 디코딩 메모리 부담으로 흰 화면/리로드되는 경우가 있어, 브라우저
 * 비동기 디코더로 720px까지 줄인 사본만 화면에 올립니다.
 * 실패하면 원본 object URL로 폴백합니다. 반환 URL은 호출 측이 revoke 합니다.
 */
export async function makeInstantPreviewUrl(file: File): Promise<string> {
  try {
    // canvas는 처음부터 640px 이하로만 만듭니다. Safari가 createImageBitmap
    // 축소 옵션을 무시해도 풀해상도 canvas가 생기지 않아 하얀 화면을 막습니다.
    const { canvas } = await decodeDownscaledCanvas(file, 640);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.82),
      );
      if (blob) return URL.createObjectURL(blob);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } catch {
    // 아래 원본 폴백 (디코딩 자체가 실패한 경우에만)
  }
  return URL.createObjectURL(file);
}

export async function prepareFaceImage(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith("image/")) {
    throw new ImagePrepError("사진 파일(jpg, png, webp 등)만 업로드할 수 있어요.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new ImagePrepError("사진 파일이 너무 커요. 25MB 이하의 사진을 선택해 주세요.");
  }

  const loaded = await loadImage(file);
  try {
    if (!loaded.width || !loaded.height) {
      throw new ImagePrepError("이미지를 읽을 수 없어요. 다른 사진으로 다시 시도해 주세요.");
    }

    let scale = Math.min(1, MAX_SIDE / Math.max(loaded.width, loaded.height));

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const width = Math.max(1, Math.round(loaded.width * scale));
      const height = Math.max(1, Math.round(loaded.height * scale));

      // 그리기 전에 한 번 양보해 화면(원본 미리보기)이 먼저 그려지게 합니다.
      await yieldToMain();

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new ImagePrepError("이 브라우저에서는 사진을 처리할 수 없어요.");

      // 투명 PNG도 JPEG로 변환 시 배경이 검게 변하지 않도록 흰색 배경
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(loaded.source, 0, 0, width, height);

      let smallest = "";
      let smallestBytes = Number.POSITIVE_INFINITY;

      // 768px JPEG는 보통 첫 품질에서 300KB 이하라 인코딩은 대개 1회로 끝납니다.
      for (const quality of [0.86, 0.8, 0.74, 0.68, 0.6]) {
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

      // 품질을 최소까지 낮춰도 300KB를 넘으면 한 단계 더 축소
      if (smallestBytes <= MAX_BYTES) {
        return { dataUrl: smallest, width, height, bytes: smallestBytes };
      }
      scale *= 0.82;
    }

    throw new ImagePrepError(
      "사진을 300KB 이하로 압축하지 못했어요. 다른 사진을 선택해 주세요.",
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
