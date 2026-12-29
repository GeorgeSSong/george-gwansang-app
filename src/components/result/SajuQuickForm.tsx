"use client";

import { useMemo, useState } from "react";
import { GENDER_OPTIONS, SITE_CONFIG } from "@/config/site";
import { gaEvent } from "@/lib/ga";
import { makeDemoPlaceholderImage } from "@/lib/image";
import { migrateCounselDraft } from "@/lib/counsel";
import { migratePaidSoulmateImage } from "@/lib/soulmate";
import { migrateAgeTransformImage } from "@/lib/age-transform";
import { resultIdentity, saveLastResult } from "@/lib/storage";
import type { AnalysisResult, CalendarType, Gender } from "@/lib/types";
import { storedLocale, useLocale } from "@/lib/i18n";
import { BIRTH_COUNTRIES, birthCountryLabel, defaultBirthTimezone } from "@/lib/birth-country";

/**
 * 결과 화면에서 바로 펼쳐지는 "사주 정보 바로 입력" 폼.
 * - 결과 화면을 떠나 첫 화면으로 돌아가지 않고, 방금 분석에 쓴 사진(세션 보관 압축본)을
 *   그대로 재사용해 관상 + 사주 결합 리포트로 즉시 재분석합니다.
 * - 이름·생년월일·음력/윤달·태어난 시간·성별만 입력하면 됩니다. (관심 분야는 기존 값 유지)
 */
export function SajuQuickForm({
  result,
  photoDataUrl,
  onUpdated,
}: {
  result: AnalysisResult;
  photoDataUrl: string | null;
  onUpdated: (result: AnalysisResult) => void;
}) {
  const { t, locale } = useLocale();
  const demo = result.meta.mode === "demo";
  const [name, setName] = useState(
    result.profile.name === SITE_CONFIG.defaultName ? "" : result.profile.name,
  );
  const [gender, setGender] = useState<Gender>(
    result.profile.gender !== "unspecified"
      ? result.profile.gender
      : (result.profile.detectedGender ?? "unspecified"),
  );
  const [birthDate, setBirthDate] = useState("");
  const [dateTextMode, setDateTextMode] = useState(false);
  const [dateText, setDateText] = useState("");
  const [calendarType, setCalendarType] = useState<CalendarType>("solar");
  const [isLeapMonth, setIsLeapMonth] = useState(false);
  const [timeUnknown, setTimeUnknown] = useState(false);
  const [birthTime, setBirthTime] = useState("");
  const [birthTimezone, setBirthTimezone] = useState(() => defaultBirthTimezone(storedLocale()));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const todayIso = useMemo(() => {
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    return now.toISOString().slice(0, 10);
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (!birthDate) {
      setError(t("errBirth"));
      return;
    }

    const imageData = photoDataUrl ?? (demo ? makeDemoPlaceholderImage() : "");
    if (!imageData) {
      setError(t("errPhotoGone"));
      return;
    }

    setSubmitting(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 75_000);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: imageData,
          name: name.trim(),
          gender,
          birthDate,
          calendarType,
          isLeapMonth: calendarType === "lunar" ? isLeapMonth : false,
          birthTime: timeUnknown || !birthTime ? null : birthTime,
          birthTimezone,
          focus: result.profile.focus,
          locale: storedLocale(),
          demo,
        }),
        signal: controller.signal,
        cache: "no-store",
      });

      const data = (await response.json().catch(() => null)) as
        | { result?: AnalysisResult; error?: string }
        | null;

      if (!response.ok || !data?.result) {
        throw new Error(data?.error || t("errAnalyze"));
      }

      migrateCounselDraft(resultIdentity(result), resultIdentity(data.result));
      migratePaidSoulmateImage(resultIdentity(result), resultIdentity(data.result));
      migrateAgeTransformImage(resultIdentity(result), resultIdentity(data.result));
      saveLastResult(data.result);
      gaEvent("saju_quick_reanalyze", {
        calendar_type: calendarType,
        has_birth_time: Boolean(birthTime) && !timeUnknown,
        demo,
      });
      onUpdated(data.result);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setError(t("errSlow"));
      } else {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t("errAnalyze2"),
        );
      }
    } finally {
      clearTimeout(timeout);
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-3.5" noValidate>
      <p className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[10.5px] leading-relaxed text-white/60">
        {t("sajuReuse")}{demo ? t("sajuDemoNote") : ""}
      </p>

      {/* 이름 */}
      <div>
        <label htmlFor="quick-name" className="field-label">
          {t("nameLabel")} <span className="font-medium text-white/40">{t("nicknameOpt")}</span>
        </label>
        <input
          id="quick-name"
          type="text"
          className="field-input mt-1.5"
          placeholder={t("namePlaceholder")}
          maxLength={16}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
        />
      </div>

      {/* 생년월일 + 양력/음력 */}
      <div>
        <label htmlFor="quick-birthDate" className="field-label">
          {t("birthLabel")} <span className="font-medium text-gold-soft/80">{t("required")}</span>
        </label>
        <div className="mt-1.5 flex gap-2">
          {dateTextMode ? (
            <input
              id="quick-birthDate"
              type="text"
              inputMode="numeric"
              className="field-input flex-1"
              placeholder="YYYYMMDD"
              maxLength={8}
              value={dateText}
              autoFocus
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
                setDateText(digits);
                if (digits.length === 8) {
                  const iso = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
                  const d = new Date(`${iso}T00:00:00`);
                  if (!Number.isNaN(d.getTime()) && iso >= "1920-01-01" && iso <= todayIso) {
                    setBirthDate(iso);
                  } else {
                    setBirthDate("");
                  }
                } else {
                  setBirthDate("");
                }
              }}
            />
          ) : (
            <input
              id="quick-birthDate"
              type="date"
              className="field-input flex-1"
              min="1920-01-01"
              max={todayIso}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              onClick={(e) => {
                if (document.activeElement === e.currentTarget && birthDate) {
                  setDateText(birthDate.replace(/-/g, ""));
                  setDateTextMode(true);
                }
              }}
            />
          )}
          <button
            type="button"
            aria-pressed={dateTextMode}
            onClick={() => {
              setDateText(birthDate.replace(/-/g, ""));
              setDateTextMode((v) => !v);
            }}
            className="shrink-0 rounded-2xl border border-white/12 bg-white/5 px-3 text-[12px] font-extrabold text-white/65"
          >
            {dateTextMode ? "달력" : "숫자 입력"}
          </button>
          <div className="flex shrink-0 overflow-hidden rounded-2xl border border-white/12 bg-white/5 p-1">
            {(["solar", "lunar"] as const).map((type) => {
              const active = calendarType === type;
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCalendarType(type)}
                  className={`rounded-xl px-3 py-1.5 text-[12px] font-extrabold transition ${
                    active ? "bg-lilac text-[#140b26]" : "text-white/60"
                  }`}
                >
                  {type === "solar" ? t("solar") : t("lunar")}
                </button>
              );
            })}
          </div>
        </div>
        {calendarType === "lunar" ? (
          <label className="mt-2 flex items-center gap-2 text-[12px] font-semibold text-white/70">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#a78bfa]"
              checked={isLeapMonth}
              onChange={(e) => setIsLeapMonth(e.target.checked)}
            />
            {t("leapMonth")}
          </label>
        ) : null}
      </div>

      {/* 태어난 시간 */}
      <div>
        <label htmlFor="quick-birthTime" className="field-label">
          {t("birthTime")} <span className="font-medium text-white/40">{t("optional")}</span>
        </label>
        <div className="mt-1.5 flex gap-2">
          <input
            id="quick-birthTime"
            type="time"
            className="field-input flex-1"
            value={birthTime}
            disabled={timeUnknown}
            onChange={(e) => setBirthTime(e.target.value)}
          />
          <button
            type="button"
            aria-pressed={timeUnknown}
            onClick={() => setTimeUnknown((v) => !v)}
            className={`shrink-0 rounded-2xl border px-4 text-[12.5px] font-extrabold transition ${
              timeUnknown
                ? "border-gold/70 bg-gold/15 text-gold-soft"
                : "border-white/12 bg-white/5 text-white/65"
            }`}
          >
            {timeUnknown ? `${t("unknown")} ✓` : t("unknown")}
          </button>
        </div>
      </div>

      {/* 태어난 나라 */}
      <div>
        <label htmlFor="quick-birthCountry" className="field-label">
          {t("birthTimezone")} <span className="font-medium text-white/40">{t("optional")}</span>
        </label>
        <select
          id="quick-birthCountry"
          className="field-input mt-1.5"
          value={birthTimezone}
          onChange={(e) => setBirthTimezone(e.target.value)}
        >
          {BIRTH_COUNTRIES.map((country) => (
            <option key={country.timezone} value={country.timezone}>
              {birthCountryLabel(country, locale)}
            </option>
          ))}
        </select>
      </div>

      {/* 성별 */}
      <div>
        <span className="field-label">
          {t("genderLabel")} <span className="font-medium text-white/40">{t("optional")}</span>
        </span>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5" role="group" aria-label={t("genderLabel")}>
          {GENDER_OPTIONS.map((option) => {
            const active = gender === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setGender(option.id)}
                className={`rounded-xl border px-2 py-2.5 text-[12.5px] font-bold transition ${
                  active
                    ? "border-gold/70 bg-gold/15 text-gold-soft"
                    : "border-white/12 bg-white/5 text-white/65"
                }`}
              >
                {t(option.id === "female" ? "female" : option.id === "male" ? "male" : "unspecified")}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-[12px] font-semibold text-rose-200"
        >
          {error}
        </div>
      ) : null}

      <button type="submit" className="btn-primary" disabled={submitting}>
        {submitting ? t("makingSaju") : t("redoSaju")}
      </button>
    </form>
  );
}
