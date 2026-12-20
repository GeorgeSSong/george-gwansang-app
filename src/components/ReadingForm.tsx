"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { FOCUS_OPTIONS, GENDER_OPTIONS, SITE_CONFIG } from "@/config/site";
import {
  formatBytes,
  ImagePrepError,
  prepareFaceImage,
  type PreparedImage,
} from "@/lib/image";
import { saveLastResult } from "@/lib/storage";
import type { AnalysisResult, CalendarType, FocusId, Gender } from "@/lib/types";

const LOADING_MESSAGES = [
  "얼굴의 삼정과 이목구비를 읽고 있어요",
  "동물상과 기운의 결을 살펴보는 중이에요",
  "사주 팔자와 오행을 맞춰보고 있어요",
  "관상과 사주를 하나의 이야기로 엮는 중이에요",
  "마지막으로 리포트를 다듬고 있어요",
];

function makeDemoPlaceholderImage(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 200;
  canvas.height = 240;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const grad = ctx.createLinearGradient(0, 0, 200, 240);
  grad.addColorStop(0, "#2a1b56");
  grad.addColorStop(0.55, "#5b3fb0");
  grad.addColorStop(1, "#c79a52");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 200, 240);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "700 22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("DEMO", 100, 118);
  ctx.font = "500 13px sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillText("sample", 100, 142);
  return canvas.toDataURL("image/jpeg", 0.7);
}

export function ReadingForm({ demoMode }: { demoMode: boolean }) {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [gender, setGender] = useState<Gender>("unspecified");
  const [birthDate, setBirthDate] = useState("");
  const [calendarType, setCalendarType] = useState<CalendarType>("solar");
  const [isLeapMonth, setIsLeapMonth] = useState(false);
  const [timeUnknown, setTimeUnknown] = useState(false);
  const [birthTime, setBirthTime] = useState("");
  const [focus, setFocus] = useState<FocusId>("overall");
  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const todayIso = useMemo(() => {
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    return now.toISOString().slice(0, 10);
  }, []);

  useEffect(() => {
    if (!submitting) {
      setLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStep((s) => Math.min(s + 1, LOADING_MESSAGES.length - 1));
    }, 2600);
    return () => clearInterval(timer);
  }, [submitting]);

  async function handleFile(file: File | undefined | null) {
    if (!file) return;
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      const prepared = await prepareFaceImage(file);
      setPhoto(prepared);
    } catch (error) {
      setPhotoError(
        error instanceof ImagePrepError
          ? error.message
          : "사진을 처리하지 못했어요. 다른 사진으로 다시 시도해 주세요.",
      );
    } finally {
      setPhotoBusy(false);
    }
  }

  function resetInputs() {
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (albumInputRef.current) albumInputRef.current.value = "";
  }

  function validate(): string | null {
    if (!photo && !demoMode) return "얼굴 사진을 추가해 주세요.";
    if (!name.trim()) return "이름(닉네임)을 입력해 주세요.";
    if (!birthDate) return "생년월일을 입력해 주세요.";
    if (!timeUnknown && !birthTime) {
      return "태어난 시간을 입력하거나 '모름'을 선택해 주세요.";
    }
    if (!consent) return "사진 처리 및 분석 안내에 동의해 주세요.";
    return null;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    const problem = validate();
    if (problem) {
      setSubmitError(problem);
      return;
    }

    const imageData = photo?.dataUrl ?? (demoMode ? makeDemoPlaceholderImage() : "");
    if (!imageData) {
      setSubmitError("얼굴 사진을 추가해 주세요.");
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
          birthTime: timeUnknown ? null : birthTime,
          focus,
          demo: demoMode,
        }),
        signal: controller.signal,
        cache: "no-store",
      });

      const data = (await response.json().catch(() => null)) as
        | { result?: AnalysisResult; error?: string }
        | null;

      if (!response.ok || !data?.result) {
        throw new Error(data?.error || "분석에 실패했어요. 잠시 후 다시 시도해 주세요.");
      }

      saveLastResult(data.result);
      router.push("/result");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setSubmitError("시간이 조금 오래 걸리고 있어요. 잠시 후 다시 시도해 주세요.");
      } else {
        setSubmitError(
          error instanceof Error && error.message
            ? error.message
            : "분석 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.",
        );
      }
      setSubmitting(false);
    } finally {
      clearTimeout(timeout);
    }
  }

  const selectedFocus = FOCUS_OPTIONS.find((o) => o.id === focus);

  return (
    <div className="app-shell">
      <SiteHeader
        right={
          <Link
            href="/"
            className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/75"
          >
            ← 홈
          </Link>
        }
      />

      <div className="mt-6 fade-up">
        <span className="label-eyebrow">FREE READING</span>
        <h1 className="section-title mt-2 text-[25px] leading-tight">
          오늘의 관상과 사주를
          <br />
          읽어드릴게요
        </h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/60">
          아래 정보를 채우면 AI가 얼굴 관상과 생년월일 사주를 함께 풀어드려요.
        </p>
      </div>

      {demoMode ? (
        <div className="mt-4 rounded-2xl border border-gold/35 bg-gold/10 px-4 py-3 text-[12px] leading-relaxed text-gold-soft">
          <strong className="font-extrabold">데모 체험 모드</strong> — 사진을 올리지 않아도
          아래 정보만으로 샘플 리포트를 볼 수 있어요. 사진을 올리면 그 사진은 사용되지 않고
          즉시 폐기됩니다.
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
        {/* 1. 얼굴 사진 */}
        <section className="glass-strong p-4">
          <div className="flex items-center justify-between">
            <h2 className="field-label text-[14px]">
              <span className="text-gold">01</span> 얼굴 사진
            </h2>
            <span className="text-[10.5px] font-semibold text-white/40">
              768px · 300KB 이하 자동 압축
            </span>
          </div>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              resetInputs();
            }}
          />
          <input
            ref={albumInputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              resetInputs();
            }}
          />

          {photo ? (
            <div className="mt-3">
              <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-black/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.dataUrl}
                  alt="업로드한 얼굴 사진 미리보기"
                  className="mx-auto max-h-[320px] w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  aria-label="사진 삭제"
                  className="absolute right-2.5 top-2.5 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-[11px] font-bold text-white/90 backdrop-blur"
                >
                  ✕ 삭제
                </button>
              </div>
              <p className="mt-2 text-[11px] text-white/50">
                {photo.width}×{photo.height}px · {formatBytes(photo.bytes)} · JPEG로
                재인코딩되어 EXIF(위치·촬영정보)가 제거됐어요.
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn-ghost text-[12.5px]"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  🤳 다시 찍기
                </button>
                <button
                  type="button"
                  className="btn-ghost text-[12.5px]"
                  onClick={() => albumInputRef.current?.click()}
                >
                  🖼️ 다른 사진
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => cameraInputRef.current?.click()}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-lilac/35 bg-linear-to-b from-violet-500/25 to-violet-500/5 px-3 py-5 text-center transition active:scale-[0.98] disabled:opacity-50"
              >
                <span className="text-[26px]" aria-hidden="true">
                  🤳
                </span>
                <span className="text-[13px] font-extrabold text-white">셀카 찍기</span>
                <span className="text-[10.5px] text-white/50">카메라로 바로 촬영</span>
              </button>
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => albumInputRef.current?.click()}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/12 bg-white/5 px-3 py-5 text-center transition active:scale-[0.98] disabled:opacity-50"
              >
                <span className="text-[26px]" aria-hidden="true">
                  🖼️
                </span>
                <span className="text-[13px] font-extrabold text-white">앨범에서 선택</span>
                <span className="text-[10.5px] text-white/50">최근 사진 · 정면 얼굴</span>
              </button>
            </div>
          )}

          {photoBusy ? (
            <p className="mt-2 text-[11.5px] font-semibold text-lilac">
              사진을 768px·300KB 이하로 압축하는 중이에요…
            </p>
          ) : null}
          {photoError ? (
            <p className="mt-2 text-[11.5px] font-semibold text-rose-300">{photoError}</p>
          ) : null}
          <p className="mt-2.5 text-[10.5px] leading-relaxed text-white/40">
            정면을 바라보는 밝은 사진일수록 정확해요. 모자·선글라스가 없다면 더 좋아요.
          </p>
        </section>

        {/* 2. 기본 정보 */}
        <section className="glass-strong space-y-4 p-4">
          <h2 className="field-label text-[14px]">
            <span className="text-gold">02</span> 기본 정보
          </h2>

          {/* 닉네임 */}
          <div>
            <label htmlFor="name" className="field-label">
              이름 <span className="font-medium text-white/40">(닉네임)</span>
            </label>
            <input
              id="name"
              type="text"
              className="field-input mt-1.5"
              placeholder="관상에 불려질 이름 (예: 별이)"
              maxLength={16}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
            />
            <p className="mt-1 text-[10.5px] text-white/40">
              {name.trim().length}/16자 · 결과 카드에 표시돼요.
            </p>
          </div>

          {/* 성별 */}
          <div>
            <span className="field-label">성별</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5" role="group" aria-label="성별 선택">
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
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 생년월일 */}
          <div>
            <label htmlFor="birthDate" className="field-label">
              생년월일
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="birthDate"
                type="date"
                className="field-input flex-1"
                min="1920-01-01"
                max={todayIso}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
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
                      {type === "solar" ? "양력" : "음력"}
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
                윤달(閏月)에 태어났어요
              </label>
            ) : null}
            <p className="mt-1 text-[10.5px] text-white/40">
              {calendarType === "lunar"
                ? "한국 음력 기준으로 양력 생일을 계산해 사주를 풀어요."
                : "양력 생일 그대로 사주를 풀어요. 음력이면 오른쪽 '음력'을 눌러주세요."}
            </p>
          </div>

          {/* 태어난 시간 */}
          <div>
            <label htmlFor="birthTime" className="field-label">
              태어난 시간 <span className="font-medium text-white/40">(선택)</span>
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="birthTime"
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
                {timeUnknown ? "모름 ✓" : "모름"}
              </button>
            </div>
            <p className="mt-1 text-[10.5px] text-white/40">
              {timeUnknown
                ? "시간을 모르면 시주를 제외한 세 기둥으로 풀어드려요."
                : "모르면 '모름'을 눌러주세요. 태어난 시간이 있으면 시주까지 더 정밀하게 봐요."}
            </p>
          </div>

          {/* 관심 분야 */}
          <div>
            <span className="field-label">관심 분야</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="관심 분야 선택">
              {FOCUS_OPTIONS.map((option) => {
                const active = focus === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFocus(option.id)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-gold/70 bg-gold/12"
                        : "border-white/12 bg-white/5"
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-[13px] font-extrabold text-white">
                      <span aria-hidden="true">{option.emoji}</span> {option.label}
                    </span>
                    <span className="mt-1 block text-[10.5px] leading-snug text-white/50">
                      {option.desc}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[10.5px] text-white/40">
              {selectedFocus ? `${selectedFocus.label} 조언을 더 자세히 풀어드려요.` : ""}
            </p>
          </div>
        </section>

        {/* 3. 동의 */}
        <section className="glass p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#f2c66d]"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span className="text-[12px] leading-relaxed text-white/80">
              <strong className="text-white">[필수]</strong> {SITE_CONFIG.legal.photoNotice}
              <span className="mt-1 block text-[11px] text-white/50">
                {SITE_CONFIG.legal.disclaimer}
              </span>
            </span>
          </label>
          <div className="mt-2.5 flex gap-3 text-[10.5px] text-white/40">
            <Link href="/privacy" className="underline decoration-white/25 underline-offset-2">
              사진·개인정보 처리 안내 보기
            </Link>
          </div>
        </section>

        {submitError ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-[12.5px] font-semibold text-rose-200"
          >
            {submitError}
          </div>
        ) : null}

        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? "관상을 읽는 중…" : "✦ 내 관상·사주 무료로 보기"}
        </button>

        <p className="text-center text-[10.5px] leading-relaxed text-white/40">
          버튼을 누르면 얼굴 사진이 분석을 위해 전송되며, 분석 직후 서버에서 즉시 폐기됩니다.
        </p>
      </form>

      <SiteFooter />

      {submitting ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-night-950/85 px-6 backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          <div className="glass-strong w-full max-w-sm p-6 text-center">
            <div
              className="mx-auto h-14 w-14 animate-spin-slow rounded-full border-2 border-white/10 border-t-gold"
              aria-hidden="true"
            />
            <p className="section-title mt-5 text-[18px] leading-snug">
              {LOADING_MESSAGES[loadingStep]}
            </p>
            <p className="mt-2 text-[12px] text-white/55">
              얼굴 사진은 분석이 끝나는 즉시 서버에서 폐기돼요.
            </p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-linear-to-r from-lilac to-gold transition-all duration-700"
                style={{
                  width: `${Math.round(((loadingStep + 1) / LOADING_MESSAGES.length) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
