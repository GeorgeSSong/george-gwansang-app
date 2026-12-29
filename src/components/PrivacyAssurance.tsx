"use client";

import { useLocale } from "@/lib/i18n";

/** 카메라 진입 전·홈에서 눈에 띄게 보여주는 개인정보 안심 문구 */
export function PrivacyAssurance({ className = "" }: { className?: string }) {
  const { t } = useLocale();
  return (
    <div
      role="note"
      className={`rounded-2xl border border-emerald-300/45 bg-emerald-400/10 px-4 py-3 text-left ${className}`}
    >
      <p className="text-[13.5px] font-extrabold leading-relaxed text-emerald-100">
        {t("privacyAssurance")}
      </p>
      <p className="mt-1 text-[11.5px] leading-relaxed text-white/70">
        {t("privacyAssuranceNote")}
      </p>
    </div>
  );
}
