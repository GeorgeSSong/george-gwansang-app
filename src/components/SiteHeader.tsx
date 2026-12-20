import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { BrandMark } from "./BrandMark";

export function SiteHeader({
  right,
  showBrand = true,
}: {
  right?: React.ReactNode;
  showBrand?: boolean;
}) {
  return (
    <header className="flex items-center justify-between gap-3">
      {showBrand ? (
        <Link href="/" className="flex items-center gap-2.5" aria-label={`${SITE_CONFIG.brand.name} 홈`}>
          <BrandMark size="md" />
          <span className="flex flex-col leading-none">
            <span className="text-[15px] font-extrabold tracking-tight text-white">
              {SITE_CONFIG.brand.name}
            </span>
            <span className="mt-1 text-[9px] font-bold tracking-[0.22em] text-white/40">
              {SITE_CONFIG.brand.nameEn}
            </span>
          </span>
        </Link>
      ) : (
        <span />
      )}
      {right}
    </header>
  );
}
