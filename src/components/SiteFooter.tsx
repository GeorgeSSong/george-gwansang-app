import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";

export function SiteFooter() {
  const { contact } = SITE_CONFIG;
  return (
    <footer className="mt-12 border-t border-white/8 pt-6 text-[11px] leading-relaxed text-white/45">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/privacy" className="underline decoration-white/25 underline-offset-2 hover:text-white/75">
          사진·개인정보 처리 안내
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
          <span className="text-white/30">{contact.kakaoChannelLabel} 준비 중</span>
        )}
        {contact.email ? (
          <a
            href={`mailto:${contact.email}`}
            className="underline decoration-white/25 underline-offset-2 hover:text-white/75"
          >
            {contact.email}
          </a>
        ) : null}
      </div>
      <p className="mt-3 text-white/35">{SITE_CONFIG.legal.disclaimer}</p>
      <p className="mt-2 text-white/30">
        © {new Date().getFullYear()} {SITE_CONFIG.brand.name}. All rights reserved.
      </p>
    </footer>
  );
}
