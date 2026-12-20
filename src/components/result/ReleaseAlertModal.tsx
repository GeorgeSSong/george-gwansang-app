"use client";

import { useEffect } from "react";
import { PREOPEN_FREE_3M, SITE_CONFIG } from "@/config/site";
import { gaEvent } from "@/lib/ga";
import {
  PAID_TIER_ORDER,
  TIMELINE_TIERS,
  timelineLabelsForTier,
  type PaidTier,
} from "@/lib/timeline";

export type { PaidTier };

/**
 * 유료 팩 출시 알림 신청 모달.
 * 타임라인 잠금 카드와 하단 유료 리포트 안내 카드가 함께 사용합니다.
 * - 라이트 팩 (3개월 · 예정가 990원)
 * - 스탠다드 팩 (6개월 · 예정가 3,900원)
 * - 골드 팩 (1년 · 예정가 6,900원)
 * - 프리미엄 팩 (3년·5년 · 예정가 9,900원)
 */
export function ReleaseAlertModal({
  tier,
  onClose,
}: {
  tier: PaidTier;
  onClose: () => void;
}) {
  const info = TIMELINE_TIERS[tier];
  const { contact, brand, premium } = SITE_CONFIG;

  useEffect(() => {
    gaEvent("premium_alert_open", { tier });
  }, [tier]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const periodText = timelineLabelsForTier(tier).join(" · ");

  const mailtoHref = contact.email
    ? `mailto:${contact.email}?subject=${encodeURIComponent(
        `[${brand.name}] ${info.name} 출시 알림 신청`,
      )}&body=${encodeURIComponent(
        `${info.name}(${info.summary}) 리포트가 출시되면 알려주세요.`,
      )}`
    : "";

  const hasChannel = Boolean(premium.alertFormUrl || contact.kakaoChannelUrl || mailtoHref);
  const isPremium = tier === "premium";
  const isGoldTier = tier === "gold" || isPremium;

  const included = isPremium
    ? [
        `${periodText} 중장기 대운 전환점 전체`,
        "기간별 점수·키워드·흐름 그래프",
        ...premium.highlights.slice(1, 3).map((item) => item.title),
      ]
    : [
        `${periodText} 운세 타임라인`,
        "기간별 점수·키워드와 4단계 흐름 그래프",
        "구간별 핵심 조언과 행동 가이드",
      ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0"
      role="dialog"
      aria-modal="true"
      aria-label={`${info.name} 출시 알림 신청`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-strong w-full max-w-md p-5 fade-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="label-eyebrow">COMING SOON</span>
            <h3 className="section-title mt-1.5 text-[19px]">{info.name}</h3>
            <p className="mt-1 text-[11px] font-bold text-gold-soft/90">
              {info.summary} · {info.priceLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70"
          >
            ✕
          </button>
        </div>

        <p className="mt-3 text-[12.5px] leading-relaxed text-white/70">
          {info.name}은 지금 정성껏 준비 중이에요. 결제 연동과 함께 열릴 예정이며, 아래
          채널에서 가장 먼저 출시 소식을 받아보세요.
        </p>

        {/* 4단 가격 사다리 — 현재 선택한 팩 강조 */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {PAID_TIER_ORDER.map((t) => {
            const tierInfo = TIMELINE_TIERS[t];
            const active = t === tier;
            const freeInPreopen = PREOPEN_FREE_3M && t === "lite";
            return (
              <span
                key={t}
                className={`rounded-full border px-2.5 py-1 text-[10px] font-extrabold ${
                  active
                    ? "border-gold/60 bg-gold/15 text-gold-soft"
                    : freeInPreopen
                      ? "border-mint/35 bg-mint/10 text-mint/80"
                      : "border-white/10 bg-white/5 text-white/45"
                }`}
              >
                {freeInPreopen
                  ? `${tierInfo.name.replace(" 팩", "")} 0원 (프리오픈 무료)`
                  : `${tierInfo.name.replace(" 팩", "")} ${tierInfo.priceLabel.replace("예정가 ", "")}`}
              </span>
            );
          })}
        </div>

        <ul className="mt-3 space-y-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
          {included.map((line) => (
            <li key={line} className="flex gap-2 text-[11.5px] leading-relaxed text-white/70">
              <span className={isGoldTier ? "text-gold/80" : "text-lilac"}>✦</span>
              {line}
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-2">
          {premium.alertFormUrl ? (
            <a
              href={premium.alertFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              ✉️ {info.name} 출시 알림 신청 폼 열기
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

        <button type="button" onClick={onClose} className="btn-ghost mt-3 w-full">
          닫기
        </button>
      </div>
    </div>
  );
}
