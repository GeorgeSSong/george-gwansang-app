import { SITE_CONFIG } from "@/config/site";
import type { AnalysisResult, FocusId } from "./types";

/**
 * 공유 링크(?d=...)에 담기는 압축 요약 페이로드.
 * 사진·생년월일·이름 전체 등 민감 정보는 담지 않고, 결과 카드의 요약만 담습니다.
 */
export interface SharePayload {
  v: 1;
  /** 닉네임 */
  n: string;
  /** 한 줄 관상 타이틀 */
  t: string;
  /** 관상 점수 */
  s: number;
  /** 동물상 이름 */
  a: string;
  /** 기운 */
  e: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array | null {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
    const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
    const bin = atob(normalized + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export function encodeSharePayload(result: Pick<AnalysisResult, "title" | "score" | "animal" | "energy" | "profile">): string {
  const payload: SharePayload = {
    v: 1,
    n: result.profile.name.slice(0, 16),
    t: result.title.slice(0, 60),
    s: Math.max(0, Math.min(100, Math.round(result.score))),
    a: (result.animal.displayName ?? result.animal.name).slice(0, 24),
    e: result.energy.slice(0, 30),
  };
  return toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}

export function decodeSharePayload(value: string): SharePayload | null {
  if (!value || value.length > 1200) return null;
  const bytes = fromBase64Url(value);
  if (!bytes) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<SharePayload>;
    if (
      !parsed ||
      parsed.v !== 1 ||
      typeof parsed.n !== "string" ||
      typeof parsed.t !== "string" ||
      typeof parsed.s !== "number" ||
      typeof parsed.a !== "string" ||
      typeof parsed.e !== "string"
    ) {
      return null;
    }
    return {
      v: 1,
      n: parsed.n.slice(0, 16),
      t: parsed.t.slice(0, 60),
      s: Math.max(0, Math.min(100, Math.round(parsed.s))),
      a: parsed.a.slice(0, 24),
      e: parsed.e.slice(0, 30),
    };
  } catch {
    return null;
  }
}

export function buildShareUrl(result: AnalysisResult): string {
  return `${SITE_CONFIG.url}/result?d=${encodeSharePayload(result)}`;
}

/**
 * 카카오톡 등 외부 공유용 사이트 링크.
 * 결과 카드(…?d=)가 아니라 랜딩으로 바로 들어와 유입 추적(utm)이 잡히도록 합니다.
 */
export const SHARE_KAKAO_URL = `${SITE_CONFIG.url}/?utm_source=share&utm_medium=kakao`;

/** 이미지 공유 시 카카오톡이 URL을 버리기에 클립보드에 함께 복사해 두는 추천 멘트 */
export const SHARE_RECOMMEND_TEXT =
  "내 관상 결과 3개월 무료로 봤어요! 너도 셀카 한 장으로 바로 봐봐";

/** 클립보드에 복사할 추천 멘트 + 사이트 링크 */
export const SHARE_KAKAO_CLIPBOARD_TEXT = `${SHARE_RECOMMEND_TEXT}\n${SHARE_KAKAO_URL}`;

export function shareFocusHint(focus: FocusId): string {
  switch (focus) {
    case "wealth":
      return "재물운";
    case "love":
      return "연애운";
    case "career":
      return "직장·사업운";
    default:
      return "총운";
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback 아래에서 처리
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
