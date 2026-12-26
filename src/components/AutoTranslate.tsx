"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useLocale } from "@/lib/i18n";

/** 약관 등 긴 한국어 문서를 선택 언어로 자동 번역 (원본 한국어 우선 고지 포함) */
export function AutoTranslate({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (locale === "ko" || !ref.current) return;
    const nodes: Text[] = [];
    const walker = document.createTreeWalker(ref.current, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = node as Text;
      if (/[가-힣]/.test(text.data) && text.data.trim()) nodes.push(text);
    }
    if (!nodes.length) return;
    const originals = nodes.map((n) => n.data);
    let cancelled = false;
    (async () => {
      for (let i = 0; i < originals.length; i += 60) {
        const chunk = originals.slice(i, i + 60);
        try {
          const res = await fetch("/api/translate", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ texts: chunk, locale }),
          });
          const data = await res.json();
          if (cancelled || !Array.isArray(data.texts)) return;
          data.texts.forEach((translated: string, j: number) => {
            if (typeof translated === "string" && translated.trim()) nodes[i + j].data = translated;
          });
        } catch { return; }
      }
    })();
    return () => { cancelled = true; nodes.forEach((n, i) => { n.data = originals[i]; }); };
  }, [locale]);
  return (
    <div ref={ref}>
      {locale !== "ko" ? (
        <p className="mt-3 rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-[11px] text-white/60">
          {locale === "en" ? "Auto-translated for reference. The Korean original prevails." : locale === "ja" ? "参考用の自動翻訳です。韓国語の原文が優先します。" : "自动翻译仅供参考，以韩语原文为准。"}
        </p>
      ) : null}
      {children}
    </div>
  );
}
