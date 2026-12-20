"use client";

import { useEffect, useState } from "react";
import { SITE_CONFIG } from "@/config/site";

export function PremiumLockCard() {
  const [open, setOpen] = useState(false);
  const { premium, contact } = SITE_CONFIG;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const mailtoHref = contact.email
    ? `mailto:${contact.email}?subject=${encodeURIComponent(
        `[${SITE_CONFIG.brand.name}] 프리미엄 리포트 출시 알림 신청`,
      )}&body=${encodeURIComponent("프리미엄 정밀 관상·대운 리포트가 출시되면 알려주세요.")}`
    : "";

  const hasChannel = Boolean(premium.alertFormUrl || contact.kakaoChannelUrl || mailtoHref);

  return (
    <>
      <section className="gold-frame relative overflow-hidden p-5" aria-label="프리미엄 리포트 예고">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-gold/15 blur-2xl"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between">
          <span className="label-eyebrow">PREMIUM REPORT</span>
          <span className="rounded-full border border-gold/45 bg-gold/10 px-2.5 py-1 text-[10px] font-extrabold text-gold-soft">
            {premium.priceLabel}
          </span>
        </div>

        <h2 className="section-title mt-2.5 text-[19px] leading-snug">{premium.name}</h2>
        <p className="mt-1.5 text-[12px] leading-relaxed text-white/60">
          무료 리포트에 이어, 타고난 흐름을 길게 내다보는 정밀 심층 리포트예요.
        </p>

        {/* 잠금 미리보기 */}
        <div className="relative mt-4">
          <ul className="grid grid-cols-2 gap-2 blur-[2.5px] select-none" aria-hidden="true">
            {premium.highlights.map((item) => (
              <li
                key={item.title}
                className="rounded-2xl border border-white/10 bg-white/5 p-3"
              >
                <p className="text-[12px] font-extrabold text-gold-soft">🔒 {item.title}</p>
                <p className="mt-1 text-[10.5px] leading-snug text-white/55">{item.desc}</p>
              </li>
            ))}
          </ul>
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="rounded-full border border-gold/45 bg-night-900/85 px-4 py-1.5 text-[11.5px] font-extrabold text-gold-soft shadow-lg backdrop-blur">
              🔒 프리미엄 콘텐츠 · 준비 중
            </span>
          </div>
        </div>

        <ul className="mt-3 space-y-1 text-[11px] text-white/45">
          {premium.highlights.slice(0, 3).map((item) => (
            <li key={item.title} className="flex gap-2">
              <span className="text-gold/70">✦</span>
              {item.title} — {item.desc}
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="btn-ghost mt-4 w-full border-gold/40 bg-gold/10 text-gold-soft"
        >
          🔔 출시 알림 신청
        </button>
      </section>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0"
          role="dialog"
          aria-modal="true"
          aria-label="프리미엄 리포트 출시 알림 신청"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="glass-strong w-full max-w-md p-5 fade-up">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="label-eyebrow">COMING SOON</span>
                <h3 className="section-title mt-1.5 text-[19px]">{premium.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="닫기"
                className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70"
              >
                ✕
              </button>
            </div>

            <p className="mt-3 text-[12.5px] leading-relaxed text-white/70">
              정밀 리포트는 지금 정성껏 준비 중이에요. 아래 채널에서 가장 먼저 출시 소식을
              받아보세요.
            </p>

            <div className="mt-4 space-y-2">
              {premium.alertFormUrl ? (
                <a
                  href={premium.alertFormUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  ✉️ 출시 알림 신청 폼 열기
                </a>
              ) : null}
              {contact.kakaoChannelUrl ? (
                <a
                  href={contact.kakaoChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary"
                >
                  💬 {contact.kakaoChannelLabel} 추가하고 소식 받기
                </a>
              ) : null}
              {mailtoHref ? (
                <a href={mailtoHref} className="btn-ghost w-full">
                  ✉️ {contact.email} 로 알림 신청 메일 보내기
                </a>
              ) : null}
              {!hasChannel ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-[12px] leading-relaxed text-white/60">
                  알림 신청 채널을 준비하고 있어요.
                  <br />
                  곧 카카오톡 채널과 신청 폼이 열릴 예정이에요.
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="btn-ghost mt-3 w-full"
            >
              닫기
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
