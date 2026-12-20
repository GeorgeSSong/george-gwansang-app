"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { Suspense, useEffect } from "react";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

/**
 * GA4 (Google Analytics 4) 로더.
 * - NEXT_PUBLIC_GA_ID 가 있을 때만 gtag.js 를 불러옵니다.
 * - App Router 의 클라이언트 페이지 이동에서도 page_view 를 수동 전송합니다.
 */
export function GoogleAnalytics() {
  if (!GA_ID) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
          window.gtag('js', new Date());
          window.gtag('config', '${GA_ID}', { send_page_view: false });
        `}
      </Script>
      <Suspense fallback={null}>
        <PageViewTracker gaId={GA_ID} />
      </Suspense>
    </>
  );
}

function PageViewTracker({ gaId }: { gaId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams?.toString() ?? "";

  useEffect(() => {
    const pagePath = pathname + (query ? `?${query}` : "");
    const params = {
      send_to: gaId,
      page_path: pagePath,
      page_location: window.location.href,
      page_title: document.title,
    };

    if (typeof window.gtag === "function") {
      window.gtag("event", "page_view", params);
    } else {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(["event", "page_view", params]);
    }
  }, [gaId, pathname, query]);

  return null;
}
