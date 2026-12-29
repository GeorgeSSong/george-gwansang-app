"use client";
import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { useLocale } from "@/lib/i18n";

export function SiteFooter() {
  const { t } = useLocale();
  const { contact, business, links } = SITE_CONFIG;
  const email = business.email;
  return (
    <footer className="mt-12 border-t border-white/8 pt-6 text-[11px] leading-relaxed text-white/45">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href={links.terms} className="font-bold underline decoration-white/25 underline-offset-2 hover:text-white/75">
          {t("terms")}
        </Link>
        <Link href={links.privacy} className="font-bold underline decoration-white/25 underline-offset-2 hover:text-white/75">
          {t("privacy")}
        </Link>
        <Link href={links.refund} className="underline decoration-white/25 underline-offset-2 hover:text-white/75">
          {t("refundShort")}
        </Link>
        {contact.kakaoChannelUrl ? (
          <a
            href={contact.kakaoChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-white/25 underline-offset-2 hover:text-white/75"
          >
            {contact.kakaoChannelLabel}
          </a>
        ) : (
          <span className="text-white/30">KakaoTalk {t("preparing")}</span>
        )}
      </div>

      {/* 사업자 정보 — 포트원 PG 심사 요건에 따라 모든 페이지 하단에 상시 표시 */}
      <div className="mt-3 space-y-1 text-white/40">
        <p>
          {t("tradeName")} <span className="text-white/60">{business.tradeName}</span> · {t("representative")}{" "}
          <span className="text-white/60">{business.representative}</span> · {t("bizNumber")}{" "}
          <span className="text-white/60">{business.businessRegistrationNumber}</span> ·
          {t("mailOrder")}{" "}
          <span className="text-white/60">{business.mailOrderReportNumber}</span>
        </p>
        <p>{t("address")}{business.address}</p>
        <p>
          {t("support")}{" "}
          <a
            href={`tel:${business.phone.replace(/[^0-9]/g, "")}`}
            className="text-white/60 underline decoration-white/20 underline-offset-2 hover:text-white/80"
          >
            {business.phone}
          </a>{" "}
          ({business.customerServiceHours}) · {t("emailLabel")}{" "}
          <a
            href={`mailto:${email}`}
            className="text-white/60 underline decoration-white/20 underline-offset-2 hover:text-white/80"
          >
            {email}
          </a>
          {contact.kakaoChannelUrl ? (
            <>
              {" "}·{" "}
              <a
                href={contact.kakaoChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/60 underline decoration-white/20 underline-offset-2 hover:text-white/80"
              >
                {t("kakaoInquiry")}
              </a>
            </>
          ) : null}
        </p>
      </div>

      <p className="mt-3 text-white/35">{t("disclaimer")}</p>
      <p className="mt-2 text-white/30">
        © {new Date().getFullYear()} {t("brandName")}. All rights reserved.{" "}
        <span className="ml-2 inline-block rounded bg-yellow-400 px-2 py-0.5 font-bold text-black">Build {process.env.NEXT_PUBLIC_BUILD_DATE} · {process.env.NEXT_PUBLIC_BUILD_SHA}</span>
      </p>
    </footer>
  );
}
