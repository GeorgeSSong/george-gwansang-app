declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * GA4 이벤트 전송 헬퍼.
 * - NEXT_PUBLIC_GA_ID 가 없으면 gtag() 가 정의되지 않으므로 아무 일도 하지 않습니다.
 * - gtag.js 로드 전에 호출돼도 dataLayer 에 쌓아 두면 도착 후 함께 전송됩니다.
 */
export function gaEvent(name: string, params?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;

  if (typeof window.gtag === "function") {
    if (params) window.gtag("event", name, params);
    else window.gtag("event", name);
    return;
  }

  window.dataLayer = window.dataLayer || [];
  const args: unknown[] = ["event", name];
  if (params) args.push(params);
  window.dataLayer.push(args);
}
