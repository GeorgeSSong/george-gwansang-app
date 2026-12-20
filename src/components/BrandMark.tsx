import { SITE_CONFIG } from "@/config/site";

const SIZES = {
  sm: "h-8 w-8 rounded-[0.65rem] text-[15px]",
  md: "h-10 w-10 rounded-xl text-[19px]",
  lg: "h-14 w-14 rounded-2xl text-[26px]",
} as const;

export function BrandMark({ size = "md" }: { size?: keyof typeof SIZES }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center bg-linear-to-br from-violet-500 via-[#b79cff] to-gold font-serif font-extrabold text-[#140b26] shadow-[0_8px_24px_-8px_rgba(167,139,250,0.8)] ${SIZES[size]}`}
    >
      {SITE_CONFIG.brand.mark}
      <span className="absolute -right-0.5 -top-0.5 text-[9px] text-white">✦</span>
    </span>
  );
}
