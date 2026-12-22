"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { FOCUS_OPTIONS, GENDER_OPTIONS, SITE_CONFIG } from "@/config/site";
import {
  formatBytes,
  ImagePrepError,
  makeDemoPlaceholderImage,
  prepareFaceImage,
  type PreparedImage,
} from "@/lib/image";
import {
  BEAUTY_PRESETS,
  beautyPreset,
  defaultBeautyModeForGender,
  renderBeautifiedPreview,
  type BeautyMode,
} from "@/lib/beautify";
import { checkHumanFaceOnClient } from "@/lib/face-check";
import {
  FACE_REJECTION_CODE,
  FACE_REJECTION_MESSAGE,
  FACE_REJECTION_TIP,
  FACE_REJECTION_TITLE,
  sanitizeRejectionDetail,
  type FaceRejection,
} from "@/lib/face-rejection";
import { gaEvent } from "@/lib/ga";
import {
  clearLastPhoto,
  loadLastBeautyMode,
  saveLastBeautyMode,
  saveLastPhoto,
  saveLastResult,
} from "@/lib/storage";
import type { AnalysisResult, CalendarType, FocusId, Gender } from "@/lib/types";

type ProcessedBeautyMode = Exclude<BeautyMode, "original">;

/** 같은 사진에 대한 프리셋별 보정 결과 캐시 (모드 전환 시 즉시 비교용) */
interface BeautyCache {
  photoDataUrl: string;
  outputs: Partial<Record<BeautyMode, string>>;
  pending: Partial<Record<ProcessedBeautyMode, Promise<string>>>;
}

function getBeautyCache(prev: BeautyCache | null, photoDataUrl: string): BeautyCache {
  if (prev && prev.photoDataUrl === photoDataUrl) return prev;
  return { photoDataUrl, outputs: {}, pending: {} };
}

function ensureBeautified(cache: BeautyCache, mode: ProcessedBeautyMode): Promise<string> {
  const done = cache.outputs[mode];
  if (done) return Promise.resolve(done);
  const inflight = cache.pending[mode];
  if (inflight) return inflight;
  const job = renderBeautifiedPreview(cache.photoDataUrl, mode)
    .then((out) => {
      cache.outputs[mode] = out;
      delete cache.pending[mode];
      return out;
    })
    .catch((error: unknown) => {
      delete cache.pending[mode];
      throw error;
    });
  cache.pending[mode] = job;
  return job;
}

const LOADING_MESSAGES = [
  "얼굴의 삼정과 이목구비를 읽고 있어요",
  "동물상과 기운의 결을 살펴보는 중이에요",
  "사주 팔자와 오행을 맞춰보고 있어요",
  "관상과 사주를 하나의 이야기로 엮는 중이에요",
  "마지막으로 리포트를 다듬고 있어요",
];

const LOADING_MESSAGES_FACE_ONLY = [
  "얼굴의 삼정과 이목구비를 읽고 있어요",
  "동물상과 아키타입을 찾고 있어요",
  "타고난 기운의 결을 살펴보는 중이에요",
  "관상의 흐름을 하나의 이야기로 엮는 중이에요",
  "마지막으로 리포트를 다듬고 있어요",
];

export function ReadingForm({ demoMode }: { demoMode: boolean }) {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const photoSectionRef = useRef<HTMLElement>(null);

  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  /** 사람 얼굴이 아니라는 1차(클라이언트)·2차(서버 AI) 반려 안내 */
  const [faceRejection, setFaceRejection] = useState<FaceRejection | null>(null);
  /** 1차 검사에서 반려된 사진 — 정상 셀카 오탐에 대비해 "그래도 계속"으로 서버 확인을 받을 수 있음 */
  const [retryPhoto, setRetryPhoto] = useState<PreparedImage | null>(null);
  const [beautyMode, setBeautyMode] = useState<BeautyMode>("radiant");
  const [beautyPreview, setBeautyPreview] = useState<string | null>(null);
  const [beautyBusy, setBeautyBusy] = useState(false);
  const beautyCacheRef = useRef<BeautyCache | null>(null);
  const processingPhotoRef = useRef(false);
  /** 카메라/앨범을 열어 파일 선택을 기다리는 중인지 (복귀 이벤트와 change 이벤트 순서가 엇갈릴 수 있음) */
  const awaitingPickRef = useRef(false);
  const pickReturnTimerRef = useRef<number | null>(null);
  /** 촬영 직후 보정 미리보기까지 끝날 때까지 다크 오버레이를 유지할 사진 */
  const pendingPreviewRef = useRef<string | null>(null);
  const overlaySafetyTimerRef = useRef<number | null>(null);
  const [shutterRing, setShutterRing] = useState(false);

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

  const hasBirthDate = Boolean(birthDate);
  const loadingMessages = hasBirthDate ? LOADING_MESSAGES : LOADING_MESSAGES_FACE_ONLY;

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

  useEffect(() => {
    const saved = loadLastBeautyMode();
    // 예전에 "원본"을 골랐던 기록 때문에 필터가 안 먹는 것처럼 보이지 않도록 원본은 복원하지 않음
    if (saved && saved !== "original") setBeautyMode(saved);
  }, []);

  /** 촬영 직후 유지하던 다크 오버레이를 걷습니다 (미리보기 준비 완료 시점에만 호출). */
  function finishPendingPreview(photoDataUrl: string) {
    if (pendingPreviewRef.current !== photoDataUrl) return;
    pendingPreviewRef.current = null;
    if (overlaySafetyTimerRef.current !== null) {
      window.clearTimeout(overlaySafetyTimerRef.current);
      overlaySafetyTimerRef.current = null;
    }
    setPhotoBusy(false);
  }

  // 선택한 프리셋(또는 성별 자동 프리셋)으로 미리보기 이미지를 만듭니다.
  // AI 분석에는 이 미리보기가 아니라 원본 사진(photo.dataUrl)이 전송됩니다.
  useEffect(() => {
    if (!photo) {
      beautyCacheRef.current = null;
      setBeautyPreview(null);
      setBeautyBusy(false);
      return;
    }
    const cache = getBeautyCache(beautyCacheRef.current, photo.dataUrl);
    beautyCacheRef.current = cache;
    if (beautyMode === "original") {
      setBeautyPreview(photo.dataUrl);
      setBeautyBusy(false);
      finishPendingPreview(photo.dataUrl);
      return;
    }
    const cached = cache.outputs[beautyMode];
    if (cached) {
      setBeautyPreview(cached);
      setBeautyBusy(false);
      finishPendingPreview(photo.dataUrl);
      return;
    }
    let cancelled = false;
    setBeautyBusy(true);
    // 같은 사진의 다른 프리셋 미리보기가 있으면 유지해 깜빡임을 줄이고, 없으면 원본을 먼저 표시
    setBeautyPreview((prev) => prev ?? photo.dataUrl);
    void (async () => {
      try {
        await new Promise<void>((resolve) => {
          if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(() => resolve());
          } else {
            setTimeout(resolve, 0);
          }
        });
        const out = await ensureBeautified(cache, beautyMode);
        // 보정본 이미지를 오버레이 뒤에서 미리 디코딩한 뒤에야 화면을 전환
        await Promise.race([
          new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = out;
            if (typeof img.decode === "function") img.decode().then(resolve, resolve);
          }),
          new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
        ]);
        if (!cancelled) {
          setBeautyPreview(out);
          setBeautyBusy(false);
          // 보정본이 준비된 뒤에야 오버레이를 걷어, 무거운 연산 중 흰 화면이 보이지 않게 함
          finishPendingPreview(photo.dataUrl);
        }
      } catch {
        if (!cancelled) {
          setBeautyPreview(photo.dataUrl);
          setBeautyBusy(false);
          finishPendingPreview(photo.dataUrl);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [photo, beautyMode]);

  // 나머지 프리셋 사전 계산은 하지 않습니다.
  // 촬영 복귀 직후 무거운 픽셀 연산이 연달아 돌면 iOS에서 화면이 하얗게 번쩍이고
  // 원본이 오래 보여 필터가 안 먹는 것처럼 보이기 때문입니다. 선택한 프리셋만 계산합니다.

  /**
   * 카메라/앨범을 열기 전에 다크 처리 오버레이를 먼저 띄웁니다.
   * iOS는 네이티브 카메라에서 돌아올 때 페이지를 다시 그리며 흰 화면을 보여줄 수 있는데,
   * 오버레이가 이미 DOM에 그려져 있으면 복귀 직후에도 어두운 화면이 유지됩니다.
   */
  function startPhotoPick(input: HTMLInputElement | null) {
    setPhotoError(null);
    awaitingPickRef.current = true;
    // 상태 반영을 동기 커밋해 오버레이 DOM이 카메라를 열기 전에 반드시 존재하게 함
    flushSync(() => {
      setPhotoBusy(true);
      setShutterRing(true);
    });
    window.setTimeout(() => setShutterRing(false), 220);
    // 오버레이가 실제로 한 프레임 그려진 뒤 카메라를 엶
    requestAnimationFrame(() => requestAnimationFrame(() => input?.click()));
  }

  /** 카메라/앨범에서 취소한 경우 (cancel 이벤트를 지원하는 브라우저는 즉시 걷음) */
  function handlePickCancel() {
    awaitingPickRef.current = false;
    if (pickReturnTimerRef.current !== null) {
      window.clearTimeout(pickReturnTimerRef.current);
      pickReturnTimerRef.current = null;
    }
    if (!processingPhotoRef.current) setPhotoBusy(false);
  }

  // 파일 input의 cancel 이벤트(React 타입에 없어 직접 연결) — 취소 시 오버레이 즉시 해제
  useEffect(() => {
    const inputs = [cameraInputRef.current, albumInputRef.current].filter(
      (el): el is HTMLInputElement => el !== null,
    );
    for (const el of inputs) el.addEventListener("cancel", handlePickCancel);
    return () => {
      for (const el of inputs) el.removeEventListener("cancel", handlePickCancel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 카메라/앨범에서 돌아온 뒤의 오버레이 해제.
  // iOS에서는 focus/pageshow가 파일 change 이벤트보다 먼저 오고, 큰 사진(HEIC 변환 등)은
  // change가 1초 이상 늦게 올 수 있어, 짧은 타이머로 걷으면 그 사이 흰 화면이 번쩍입니다.
  // 취소는 cancel 이벤트로 즉시 걷고, 이 타이머는 cancel을 지원하지 않는 경우의 폴백으로만
  // 넉넉히(2.5초) 둡니다. 파일이 실제로 오면 handleFile이 awaiting 플래그를 끕니다.
  useEffect(() => {
    function onReturn() {
      if (!awaitingPickRef.current) return;
      if (pickReturnTimerRef.current !== null) {
        window.clearTimeout(pickReturnTimerRef.current);
      }
      pickReturnTimerRef.current = window.setTimeout(() => {
        pickReturnTimerRef.current = null;
        if (awaitingPickRef.current && !processingPhotoRef.current) {
          awaitingPickRef.current = false;
          setPhotoBusy(false);
        }
      }, 2500);
    }
    function onVisibility() {
      if (document.visibilityState === "visible") onReturn();
    }
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onReturn);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onReturn);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  async function handleFile(file: File | undefined | null) {
    if (!file) return;
    awaitingPickRef.current = false;
    if (pickReturnTimerRef.current !== null) {
      window.clearTimeout(pickReturnTimerRef.current);
      pickReturnTimerRef.current = null;
    }
    processingPhotoRef.current = true;
    let keepOverlayUntilPreview = false;
    setPhotoError(null);
    setFaceRejection(null);
    setRetryPhoto(null);
    setPhotoBusy(true);
    // 셔터 직후: 흰 화면 플래시 대신 다크 배경 위에 골드 링을 0.18초만 짧게 펄스
    setShutterRing(true);
    window.setTimeout(() => setShutterRing(false), 220);
    try {
      // 다크 처리 오버레이가 먼저 한 프레임 그려진 뒤에 이미지 디코딩·압축을 시작
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(() => requestAnimationFrame(done));
        }
        window.setTimeout(done, 120);
      });
      const prepared = await prepareFaceImage(file);
      // 1차 사람 얼굴 검사 (사진 선택/촬영 직후). 데모 체험 모드는 사진을 쓰지 않으므로 검사하지 않음.
      if (!demoMode) {
        const verdict = await checkHumanFaceOnClient(prepared.dataUrl);
        if (!verdict.ok) {
          beautyCacheRef.current = null;
          setBeautyPreview(null);
          setPhoto(null);
          setRetryPhoto(prepared);
          setFaceRejection({
            code: FACE_REJECTION_CODE,
            message: FACE_REJECTION_MESSAGE,
            detail: verdict.detail ?? null,
            source: "client",
            reason: verdict.reason,
          });
          gaEvent("face_rejected", { source: "client", reason: verdict.reason ?? "unknown" });
          return;
        }
      }
      // 미리보기 이미지를 오버레이 뒤에서 미리 디코딩해, 오버레이를 걷는 순간
      // 빈 이미지 타일(흰 화면처럼 보임)이 그려지지 않게 함
      await Promise.race([
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = prepared.dataUrl;
          if (typeof img.decode === "function") {
            img.decode().then(resolve, resolve);
          }
        }),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
      beautyCacheRef.current = null;
      // 보정 미리보기가 끝날 때까지 다크 오버레이 유지 (finishPendingPreview가 걷음).
      // 혹시 보정이 멈춰도 화면이 잠기지 않도록 안전 타이머를 둠.
      pendingPreviewRef.current = prepared.dataUrl;
      keepOverlayUntilPreview = true;
      if (overlaySafetyTimerRef.current !== null) {
        window.clearTimeout(overlaySafetyTimerRef.current);
      }
      overlaySafetyTimerRef.current = window.setTimeout(() => {
        finishPendingPreview(prepared.dataUrl);
      }, 8000);
      setBeautyPreview(prepared.dataUrl);
      setPhoto(prepared);
    } catch (error) {
      setPhotoError(
        error instanceof ImagePrepError
          ? error.message
          : "사진을 처리하지 못했어요. 다른 사진으로 다시 시도해 주세요.",
      );
    } finally {
      processingPhotoRef.current = false;
      if (!keepOverlayUntilPreview) setPhotoBusy(false);
    }
  }

  function resetInputs() {
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (albumInputRef.current) albumInputRef.current.value = "";
  }

  /** 1차 검사에서 반려된 사진을 사용자가 "얼굴이 맞다"고 확인한 경우 서버 AI 판별로 넘김 */
  function continueWithRejectedPhoto() {
    if (!retryPhoto) return;
    const prepared = retryPhoto;
    setFaceRejection(null);
    setRetryPhoto(null);
    beautyCacheRef.current = null;
    setBeautyPreview(prepared.dataUrl);
    setPhoto(prepared);
  }

  function validate(): string | null {
    if (!photo && !demoMode) return "얼굴 사진을 추가해 주세요.";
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

    gaEvent("free_analysis_start", {
      has_birth_date: hasBirthDate,
      focus,
      demo: demoMode,
    });

    setFaceRejection(null);
    setSubmitting(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 75_000);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: imageData,
          // 이름·성별·생년월일 등은 모두 선택 입력 — 비어 있으면 서버가 기본값으로 처리해요.
          name: name.trim(),
          gender,
          birthDate: birthDate || null,
          calendarType,
          isLeapMonth: calendarType === "lunar" ? isLeapMonth : false,
          birthTime: birthDate && !timeUnknown && birthTime ? birthTime : null,
          focus,
          demo: demoMode,
        }),
        signal: controller.signal,
        cache: "no-store",
      });

      const data = (await response.json().catch(() => null)) as
        | { result?: AnalysisResult; error?: string; code?: string; detail?: string | null }
        | null;

      // 2차 사람 얼굴 검증 반려 — 결과 화면으로 넘어가지 않고 촬영·업로드 화면에 안내
      if (response.status === 422 || data?.code === FACE_REJECTION_CODE) {
        setSubmitting(false);
        setRetryPhoto(null);
        beautyCacheRef.current = null;
        setBeautyPreview(null);
        setPhoto(null);
        setFaceRejection({
          code: FACE_REJECTION_CODE,
          message: data?.error || FACE_REJECTION_MESSAGE,
          detail: sanitizeRejectionDetail(data?.detail),
          source: "server",
        });
        gaEvent("face_rejected", { source: "server" });
        window.setTimeout(() => {
          photoSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
        return;
      }

      if (!response.ok || !data?.result) {
        throw new Error(data?.error || "분석에 실패했어요. 잠시 후 다시 시도해 주세요.");
      }

      // 결과 화면 미리보기·공유 카드·사주 정보 보완 재분석을 위해 압축본을 현재 탭에만 보관
      saveLastBeautyMode(beautyMode);
      if (photo) saveLastPhoto(photo.dataUrl);
      else clearLastPhoto();
      saveLastResult(data.result);
      gaEvent("free_analysis_complete", {
        has_birth_date: hasBirthDate,
        focus,
        demo: demoMode,
      });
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
        <span className="label-eyebrow">
          FREE READING · {SITE_CONFIG.preopen.free3m ? "프리오픈 3개월 무료" : "FREE"}
        </span>
        <h1 className="section-title mt-2 text-[25px] leading-tight">
          오늘의 관상과 사주를
          <br />
          읽어드릴게요
        </h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/60">
          얼굴 사진 한 장만 올려도 AI가 바로 관상을 읽어드려요. 이름·생년월일을 넣으면 사주
          결합 풀이까지 더해져요.
          {SITE_CONFIG.preopen.free3m ? (
            <>
              {" "}
              <strong className="text-gold-soft">지금은 프리오픈 기념 3개월까지 무료</strong>!
            </>
          ) : null}
        </p>
      </div>

      {SITE_CONFIG.preopen.free3m ? (
        <div className="mt-4 rounded-2xl border border-gold/45 bg-linear-to-r from-gold/15 via-violet-500/10 to-gold/10 px-4 py-3">
          <p className="text-[12px] font-extrabold leading-relaxed text-gold-soft">
            {SITE_CONFIG.preopen.banner}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/65">
            {SITE_CONFIG.preopen.notice} 결과 화면에서 1개월·3개월 운세 타임라인을 모두 확인하실 수
            있어요.
          </p>
        </div>
      ) : null}

      {demoMode ? (
        <div className="mt-4 rounded-2xl border border-gold/35 bg-gold/10 px-4 py-3 text-[12px] leading-relaxed text-gold-soft">
          <strong className="font-extrabold">데모 체험 모드</strong> — 사진을 올리지 않아도
          아래 정보만으로 샘플 리포트를 볼 수 있어요. 사진을 올리면 그 사진은 사용되지 않고
          즉시 폐기됩니다.
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
        {/* 1. 얼굴 사진 */}
        <section ref={photoSectionRef} className="glass-strong p-4">
          <div className="flex items-center justify-between">
            <h2 className="field-label text-[14px]">
              <span className="text-gold">01</span> 얼굴 사진
            </h2>
            <span className="text-[10.5px] font-semibold text-white/40">
              768px · 300KB 이하 자동 압축
            </span>
          </div>

          {faceRejection ? (
            <div
              role="alert"
              className="mt-3 rounded-2xl border border-rose-400/45 bg-rose-500/10 px-4 py-3.5"
            >
              <p className="flex items-center gap-2 text-[13.5px] font-extrabold text-rose-100">
                <span aria-hidden="true">📷</span> {FACE_REJECTION_TITLE}
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-rose-50/85">
                동물·사물·풍경 사진 대신{" "}
                <strong className="text-white">사람 얼굴이 또렷하게 나온 사진</strong>으로 다시 찍거나
                올려 주세요.
              </p>
              {faceRejection.detail ? (
                <p className="mt-1 text-[11px] leading-relaxed text-rose-100/70">
                  판별 사유: {faceRejection.detail}
                </p>
              ) : null}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startPhotoPick(cameraInputRef.current)}
                  className="btn-primary text-[12.5px]"
                >
                  🤳 다시 찍기
                </button>
                <button
                  type="button"
                  onClick={() => startPhotoPick(albumInputRef.current)}
                  className="btn-ghost text-[12.5px]"
                >
                  🖼️ 다른 사진 고르기
                </button>
              </div>
              {faceRejection.source === "client" && retryPhoto ? (
                <button
                  type="button"
                  onClick={continueWithRejectedPhoto}
                  className="mt-2 w-full text-center text-[10.5px] font-semibold text-white/50 underline decoration-white/20 underline-offset-2"
                >
                  사람 얼굴이 맞는데요? 이 사진으로 계속 확인하기
                </button>
              ) : null}
              <p className="mt-2 text-[10.5px] leading-relaxed text-white/45">
                {FACE_REJECTION_TIP}
              </p>
            </div>
          ) : null}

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
              <div
                className={`relative overflow-hidden rounded-2xl border border-white/12 bg-[#07040f] ${
                  beautyMode === "original"
                    ? ""
                    : beautyMode === "sharp"
                      ? "beauty-glow-sharp"
                      : "beauty-glow"
                }`}
              >
                <div
                  className={
                    beautyMode === "original"
                      ? undefined
                      : `beauty-frame beauty-frame-${beautyMode}`
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={beautyPreview ?? photo.dataUrl}
                    alt="업로드한 얼굴 사진 미리보기"
                    className="mx-auto max-h-[320px] w-full object-contain"
                    style={
                      beautyMode === "original"
                        ? undefined
                        : {
                            filter:
                              beautyMode === "sharp"
                                ? "brightness(1.05) contrast(1.06) saturate(1.04)"
                                : beautyMode === "natural"
                                  ? "brightness(1.06) contrast(1.03) saturate(1.07)"
                                  : "brightness(1.03) contrast(1.01) saturate(1.03)",
                          }
                    }
                  />
                </div>
                <span
                  className={`absolute left-2.5 top-2.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold backdrop-blur ${
                    beautyMode !== "original"
                      ? "border-gold/50 bg-black/45 text-gold-soft"
                      : "border-white/20 bg-black/50 text-white/70"
                  }`}
                >
                  {beautyMode === "original"
                    ? "원본"
                    : `${beautyPreset(beautyMode).name}${beautyBusy ? " · 보정 중…" : ""}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPhoto(null);
                    setBeautyPreview(null);
                    setFaceRejection(null);
                    setRetryPhoto(null);
                    beautyCacheRef.current = null;
                  }}
                  aria-label="사진 삭제"
                  className="absolute right-2.5 top-2.5 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-[11px] font-bold text-white/90 backdrop-blur"
                >
                  ✕ 삭제
                </button>
              </div>

              <div
                className="mt-2.5 grid grid-cols-4 gap-1.5"
                role="group"
                aria-label="뷰티 프리셋 선택"
              >
                {BEAUTY_PRESETS.map((preset) => {
                  const active = beautyMode === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setBeautyMode(preset.id)}
                      className={`rounded-xl border px-1 py-2 text-[11px] font-extrabold transition active:scale-[0.97] ${
                        active
                          ? "border-gold/70 bg-gold/20 text-gold-soft"
                          : "border-white/12 bg-white/5 text-white/60"
                      }`}
                    >
                      {preset.chip}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-white/45">
                <span className="font-bold text-white/70">{beautyPreset(beautyMode).name}</span>{" "}
                · {beautyPreset(beautyMode).tagline}
                <span className="mt-0.5 block text-white/40">
                  화면·결과 카드에만 보정 · AI 분석은 보정 전 원본(압축본) 사용
                </span>
              </p>

              <p className="mt-1.5 text-[11px] text-white/50">
                {photo.width}×{photo.height}px · {formatBytes(photo.bytes)} · JPEG로
                재인코딩되어 EXIF(위치·촬영정보)가 제거됐어요.
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn-ghost text-[12.5px]"
                  onClick={() => startPhotoPick(cameraInputRef.current)}
                >
                  🤳 다시 찍기
                </button>
                <button
                  type="button"
                  className="btn-ghost text-[12.5px]"
                  onClick={() => startPhotoPick(albumInputRef.current)}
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
                onClick={() => startPhotoPick(cameraInputRef.current)}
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
                onClick={() => startPhotoPick(albumInputRef.current)}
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

        {/* 2. 기본 정보 (선택) */}
        <section className="glass-strong space-y-4 p-4">
          <div>
            <h2 className="field-label text-[14px]">
              <span className="text-gold">02</span> 기본 정보
              <span className="font-medium text-white/40">(선택)</span>
            </h2>
            <div className="mt-2 rounded-2xl border border-lilac/30 bg-violet-500/10 px-3.5 py-3 text-[11.5px] leading-relaxed text-white/80">
              <strong className="font-extrabold text-gold-soft">
                이름·생년월일은 선택이에요 (사진만 올려도 바로 볼 수 있어요)
              </strong>
              <br />
              비워 두면 사진만으로 관상철학 풀이를, 생년월일을 넣으면 사주 팔자·오행 결합
              풀이까지 보여드려요.
            </div>
          </div>

          {/* 닉네임 */}
          <div>
            <label htmlFor="name" className="field-label">
              이름 <span className="font-medium text-white/40">(닉네임 · 선택)</span>
            </label>
            <input
              id="name"
              type="text"
              className="field-input mt-1.5"
              placeholder="비워두면 '회원님'으로 불러드려요 (예: 별이)"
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
            <span className="field-label">
              성별 <span className="font-medium text-white/40">(선택)</span>
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5" role="group" aria-label="성별 선택">
              {GENDER_OPTIONS.map((option) => {
                const active = gender === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setGender(option.id);
                      // 성별을 고르면 어울리는 기본 뷰티 프리셋을 자동 적용 (언제든 칩으로 변경 가능)
                      setBeautyMode(defaultBeautyModeForGender(option.id));
                    }}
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
              생년월일 <span className="font-medium text-white/40">(선택 · 사주 결합)</span>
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
              {hasBirthDate
                ? calendarType === "lunar"
                  ? "한국 음력 기준으로 양력 생일을 계산해 사주를 풀어요."
                  : "양력 생일 그대로 사주를 풀어요. 음력이면 오른쪽 '음력'을 눌러주세요."
                : "비워두면 사진만으로 관상 풀이를 진행해요. 입력하면 사주 팔자·오행 결합 풀이가 추가돼요."}
            </p>
          </div>

          {/* 태어난 시간 */}
          <div className={hasBirthDate ? undefined : "opacity-60"}>
            <label htmlFor="birthTime" className="field-label">
              태어난 시간 <span className="font-medium text-white/40">(선택)</span>
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="birthTime"
                type="time"
                className="field-input flex-1"
                value={birthTime}
                disabled={timeUnknown || !hasBirthDate}
                onChange={(e) => setBirthTime(e.target.value)}
              />
              <button
                type="button"
                aria-pressed={timeUnknown}
                disabled={!hasBirthDate}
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
              {!hasBirthDate
                ? "생년월일을 입력하면 태어난 시간도 함께 반영할 수 있어요."
                : timeUnknown || !birthTime
                  ? "시간을 몰라도 괜찮아요. 시주를 제외한 세 기둥으로 풀어드려요."
                  : "태어난 시간이 있으면 시주까지 더 정밀하게 봐요. 모르면 '모름'을 눌러주세요."}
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
          {submitting
            ? "관상을 읽는 중…"
            : hasBirthDate
              ? "✦ 관상·사주 무료로 보기"
              : "✦ 내 관상 무료로 보기"}
        </button>

        <p className="text-center text-[10.5px] leading-relaxed text-white/40">
          버튼을 누르면 얼굴 사진이 분석을 위해 전송되며, 분석 직후 서버에서 즉시 폐기됩니다.
        </p>
      </form>

      <SiteFooter />

      {/* 사진 준비(카메라 촬영 직후 디코딩·압축) 중에는 화면 전체를 다크 배경으로 유지 */}
      <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-[#07040f] px-6 [transform:translateZ(0)] ${
            photoBusy ? "visible opacity-100" : "pointer-events-none invisible opacity-0"
          }`}
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(90% 55% at 50% 38%, rgba(139,92,246,0.16), transparent 70%), linear-gradient(180deg, #07040f 0%, #120b26 55%, #07040f 100%)",
            }}
            aria-hidden="true"
          />
          <div className="glass-strong relative w-full max-w-xs p-6 text-center">
            <div className="relative mx-auto h-16 w-16" aria-hidden="true">
              <div className="absolute inset-0 rounded-full border-2 border-gold/25" />
              <div className="absolute inset-0 animate-spin-slow rounded-full border-2 border-transparent border-t-gold" />
              {shutterRing ? (
                <div className="animate-shutter-ring absolute -inset-1 rounded-full border-2 border-gold-soft/80" />
              ) : null}
            </div>
            <p className="mt-4 text-[14px] font-extrabold text-white">사진을 정리하고 있어요…</p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/55">
              화면은 잠시 어둡게 유지돼요. 위치·촬영 정보를 지우고 용량을 줄이는 중이에요.
            </p>
          </div>
        </div>

      {submitting ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-night-950/95 px-6 backdrop-blur-md"
          role="status"
          aria-live="polite"
        >
          <div className="glass-strong w-full max-w-sm p-6 text-center">
            <div
              className="mx-auto h-14 w-14 animate-spin-slow rounded-full border-2 border-white/10 border-t-gold"
              aria-hidden="true"
            />
            <p className="section-title mt-5 text-[18px] leading-snug">
              {loadingMessages[loadingStep]}
            </p>
            <p className="mt-2 text-[12px] text-white/55">
              얼굴 사진은 분석이 끝나는 즉시 서버에서 폐기돼요.
            </p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-linear-to-r from-lilac to-gold transition-all duration-700"
                style={{
                  width: `${Math.round(((loadingStep + 1) / loadingMessages.length) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
