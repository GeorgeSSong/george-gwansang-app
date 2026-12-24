/**
 * 이미지를 폰에 저장합니다.
 * iOS Safari는 a[download]가 사진 앱 저장을 보장하지 않으므로,
 * Web Share(파일 공유) 시트를 먼저 열어 "이미지 저장"을 고를 수 있게 하고,
 * 지원하지 않는 브라우저에서는 다운로드 링크로 폴백합니다.
 */
/** 여러 장의 이미지를 한 번에 저장/공유합니다 (iOS 공유 시트 우선). */
export async function saveImageBlobsToPhone(blobs: Blob[], filename: string): Promise<void> {
  const files = blobs.map(
    (blob, i) =>
      new File([blob], `${filename}${blobs.length > 1 ? `-${i + 1}` : ""}.png`, { type: "image/png" }),
  );
  const nav = navigator as Navigator & {
    canShare?: (data: { files: File[] }) => boolean;
  };
  if (nav.canShare?.({ files }) && nav.share) {
    try {
      await nav.share({ files });
      return;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
  }
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

export async function saveImageToPhone(src: string, filename: string): Promise<void> {
  const res = await fetch(src);
  const blob = await res.blob();
  const type = blob.type.startsWith("image/") ? blob.type : "image/jpeg";
  const ext = type === "image/png" ? "png" : "jpg";
  const file = new File([blob], `${filename}.${ext}`, { type });

  const nav = navigator as Navigator & {
    canShare?: (data: { files: File[] }) => boolean;
  };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try {
      await nav.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      // 공유 실패 시 아래 다운로드로 폴백
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
