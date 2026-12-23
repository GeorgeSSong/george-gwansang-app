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

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === "function") {
    // 디코딩+축소를 브라우저 파이프라인(비동기)에 맡겨 메인 스레드 부담을 줄입니다.
    // resizeWidth 만 지정하면 비율이 유지됩니다. 세로 사진은 높이가 768을 넘을 수 있어
    // 이후 canvas 단계에서 한 번 더 맞춥니다. 옵션을 모르는 브라우저는 무시하거나
    // 예외를 던지므로, 실패하면 옵션 없이 다시 시도합니다.
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
        resizeWidth: MAX_SIDE,
        resizeQuality: "high",
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // 아래 일반 디코딩으로 재시도
    }
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // 일부 브라우저(구형 Safari 등)는 옵션을 지원하지 않을 수 있어 img 태그로 재시도
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new ImagePrepError("이미지를 읽을 수 없어요. 다른 사진으로 다시 시도해 주세요."));
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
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
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
        resizeWidth: 720,
        resizeQuality: "medium",
      });
      try {
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no 2d context");
        ctx.drawImage(bitmap, 0, 0);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/jpeg", 0.82),
        );
        if (blob) return URL.createObjectURL(blob);
      } finally {
        bitmap.close();
      }
    }
  } catch {
    // 아래 원본 폴백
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
