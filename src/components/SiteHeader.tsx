"use client";
import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { LanguageSelector, useLocale } from "@/lib/i18n";
import { BrandMark } from "./BrandMark";

export function SiteHeader({
  right,
  showBrand = true,
}: {
  right?: React.ReactNode;
  showBrand?: boolean;
}) {
  const { t } = useLocale();
  return (
    <header className="sticky top-0 z-40 -mx-1 flex items-center justify-between gap-3 bg-[#07040f]/85 px-1 py-2 backdrop-blur">
      {showBrand ? (
        <Link href="/" className="flex items-center gap-2.5" aria-label={`${SITE_CONFIG.brand.name} 홈`}>
          <BrandMark size="md" />
          <span className="flex flex-col leading-none">
            <span className="text-[15px] font-extrabold tracking-tight text-white">
              {t("brandName")}
            </span>
            <span className="mt-1 text-[9px] font-bold tracking-[0.22em] text-white/40">
              {SITE_CONFIG.brand.nameEn}
            </span>
          </span>
        </Link>
      ) : (
        <span />
      )}
      <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">{right}<LanguageSelector /></div>
    </header>
  );
}
