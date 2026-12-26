"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadLastResult } from "@/lib/storage";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { PrivacyAssurance } from "@/components/PrivacyAssurance";
import { useLocale } from "@/lib/i18n";
import { SITE_CONFIG } from "@/config/site";

/**
 * 홈 — 1화면 · 버튼 1개.
 * 가격표·긴 설명 없이, {t("homeTitle1")} 무엇을 받는지만 한눈에 보여줍니다.
 * (2026-12-21 벤치마킹 기반 UI 개편안 ①)
 */
export default function HomePage() {
  const { t } = useLocale();
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    const last = loadLastResult();
    if (last && last.meta?.mode !== "demo") { router.replace("/result"); return; }
    setChecking(false);
  }, [router]);
  if (checking) return <div className="app-shell" />;
  return (
    <div className="app-shell">
      <SiteHeader />

      <section className="relative mt-10 text-center">
        <span className="label-eyebrow">{t("homeEyebrow")}</span>
        <h1 className="section-title mt-3 text-[32px] leading-[1.3] text-shadow-glow">
          {t("homeTitle1")}
          <br />
          {t("homeTitle2")}
        </h1>

        <div className="mx-auto mt-6 flex max-w-[320px] items-center justify-center gap-2">
          <span className="chip">{t("chipAnimal")}</span>
          <span className="chip">{t("chipTitle")}</span>
          <span className="chip">{t("chipFortune")}</span>
        </div>

        <div className="mx-auto mt-8 flex h-[150px] w-[150px] items-center justify-center">
          <svg viewBox="0 0 200 200" className="h-full w-full float-slow" aria-hidden="true">
            <defs>
              <linearGradient id="ring" x1="0" y1="0" x2="200" y2="200" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#a78bfa" />
                <stop offset="0.55" stopColor="#f2c66d" />
                <stop offset="1" stopColor="#8b5cf6" />
              </linearGradient>
              <radialGradient id="core" cx="50%" cy="42%" r="60%">
                <stop offset="0" stopColor="#3b2a6d" stopOpacity="0.9" />
                <stop offset="1" stopColor="#120b28" stopOpacity="0.95" />
              </radialGradient>
            </defs>
            <circle cx="100" cy="100" r="86" fill="url(#core)" stroke="url(#ring)" strokeWidth="1.6" />
            <circle cx="100" cy="100" r="72" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="2 6" />
            <text x="100" y="117" textAnchor="middle" fontSize="52" fontWeight="800" fill="url(#ring)" fontFamily="'NanumMyeongjo',serif">
              {SITE_CONFIG.brand.mark}
            </text>
            <text x="42" y="38" fontSize="14" fill="rgba(255,227,168,0.9)">✦</text>
            <text x="150" y="168" fontSize="11" fill="rgba(196,181,253,0.85)">✦</text>
          </svg>
        </div>

        <div className="mt-8">
          <Link href="/reading" className="btn-primary">
            {t("homeCta")}
          </Link>
          <p className="mt-3 text-[11.5px] font-semibold text-white/55">
            {SITE_CONFIG.preopen.free3m
              ? t("homeFree")
              : t("homeNoSignup")}
          </p>
          <Link
            href="/reading?demo=1"
            className="mt-3 inline-block text-[12px] font-semibold text-white/45 underline decoration-white/25 underline-offset-4"
          >
            {t("homeDemo")}
          </Link>
        </div>

        <PrivacyAssurance className="mx-auto mt-6 max-w-[360px]" />
      </section>

      <SiteFooter />
    </div>
  );
}
