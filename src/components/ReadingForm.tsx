"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { storedLocale, useLocale } from "@/lib/i18n";
import { SiteHeader } from "@/components/SiteHeader";
import { SITE_CONFIG } from "@/config/site";
import {
  formatBytes,
  ImagePrepError,
  makeDemoPlaceholderImage,
  prepareFaceImage,
  type PreparedImage,
} from "@/lib/image";
import {
  BEAUTY_PRESETS,
  beautyLabel,
  beautyPreset,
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
import type { AnalysisResult } from "@/lib/types";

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

const LOADING_KEYS = ["load1","load2","load3","load4","load5"] as const;

export function ReadingForm({ demoMode }: { demoMode: boolean }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const photoSectionRef = useRef<HTMLElement>(null);
  /** 화면에 떠 있는 원본 <img> — 압축 시 이 디코딩본을 재사용합니다 */
  const rawImgRef = useRef<HTMLImageElement>(null);

  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  /** 촬영 직후 아무 처리 없이 그대로 보여주는 원본 미리보기 (object URL) */
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string | null>(null);
  const rawPreviewUrlRef = useRef<string | null>(null);
  /** 백그라운드 사진 준비(압축·얼굴 검사) 작업 — 제출 시 완료를 기다릴 수 있게 보관 */
  const prepJobRef = useRef<Promise<{ photo: PreparedImage | null; rejected: boolean }> | null>(
    null,
  );
  /** 다시 찍기/삭제 시 이전 백그라운드 작업 결과를 버리기 위한 세대 번호 */
  const prepGenRef = useRef(0);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  /** 사람 얼굴이 아니라는 1차(클라이언트)·2차(서버 AI) 반려 안내 */
  const [faceRejection, setFaceRejection] = useState<FaceRejection | null>(null);
  /** 1차 검사에서 반려된 사진 — 정상 셀카 오탐에 대비해 "그래도 계속"으로 서버 확인을 받을 수 있음 */
  const [retryPhoto, setRetryPhoto] = useState<PreparedImage | null>(null);
  const [beautyMode, setBeautyMode] = useState<BeautyMode>("natural");
  const [beautyPreview, setBeautyPreview] = useState<string | null>(null);
  const [beautyBusy, setBeautyBusy] = useState(false);
  const beautyCacheRef = useRef<BeautyCache | null>(null);

  const [consent, setConsent] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadingMessages = LOADING_KEYS.map((k) => t(k));

  useEffect(() => {
    if (!submitting) {
      setLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStep((s) => Math.min(s + 1, LOADING_KEYS.length - 1));
    }, 2600);
    return () => clearInterval(timer);
  }, [submitting]);

  // 사진 처리 중에는 배경 애니메이션·backdrop-blur를 꺼서
  // iOS가 화면 타일을 버리고 하얗게 다시 그리는 부담을 줄입니다.
  useEffect(() => {
    const busy = photoBusy || beautyBusy;
    document.body.classList.toggle("photo-processing", busy);
    return () => document.body.classList.remove("photo-processing");
  }, [photoBusy, beautyBusy]);

  useEffect(() => {
    const saved = loadLastBeautyMode();
    if (saved) setBeautyMode(saved);
  }, []);

  // 화면을 떠날 때 원본 미리보기 object URL 정리
  useEffect(() => {
    return () => {
      if (rawPreviewUrlRef.current) URL.revokeObjectURL(rawPreviewUrlRef.current);
    };
  }, []);

  function clearRawPreview() {
    if (rawPreviewUrlRef.current) {
      URL.revokeObjectURL(rawPreviewUrlRef.current);
      rawPreviewUrlRef.current = null;
    }
    setRawPreviewUrl(null);
  }

  // 원본(object URL)은 아래층에 계속 깔아 두고, 압축본/보정본은 실제로
  // 디코딩이 끝난 뒤에만 위에 겹칩니다. 원본을 교체·폐기하지 않으므로
  // 보정본이 실패하거나 메모리에서 밀려나도 원본이 그대로 보입니다.
  const [overlaySrc, setOverlaySrc] = useState<string | null>(null);
  const targetSrc = photo ? (beautyPreview ?? photo.dataUrl) : null;
  useEffect(() => {
    if (!targetSrc) {
      setOverlaySrc(null);
      return;
    }
    if (targetSrc === overlaySrc) return;
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const show = () => {
        if (!cancelled) setOverlaySrc(targetSrc);
      };
      if (typeof img.decode === "function") img.decode().then(show, show);
      else show();
    };
    img.onerror = () => {
      // 겹치기 실패 시 원본 표시를 그대로 둡니다.
    };
    img.src = targetSrc;
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetSrc]);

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
      return;
    }
    const cached = cache.outputs[beautyMode];
    if (cached) {
      setBeautyPreview(cached);
      setBeautyBusy(false);
      return;
    }
    let cancelled = false;
    setBeautyBusy(true);
    // 같은 사진의 다른 프리셋 미리보기가 있으면 유지해 깜빡임을 줄이고, 없으면 원본을 먼저 표시
    setBeautyPreview((prev) => prev ?? photo.dataUrl);
    void (async () => {
      try {
        // 원본/압축본이 화면에 안정적으로 뜬 뒤에만 필터를 백그라운드에서 계산
        await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
        if (cancelled) return;
        const out = await ensureBeautified(cache, beautyMode);
        if (!cancelled) {
          setBeautyPreview(out);
          setBeautyBusy(false);
        }
      } catch {
        if (!cancelled) {
          setBeautyPreview(photo.dataUrl);
          setBeautyBusy(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [photo, beautyMode]);

  // 나머지 프리셋은 미리 계산하지 않습니다. 촬영 직후 백그라운드 연산은
  // 선택된 프리셋 하나만 하고, 다른 프리셋은 칩을 누를 때 계산해 교체합니다.
  // (사진은 그 동안 원본/이전 보정본 그대로 화면에 떠 있습니다.)

  /**
   * 촬영/선택 직후에는 아무 처리도 하지 않고 찍은 사진 원본을 그대로 보여줍니다.
   * 압축·얼굴 검사·뷰티 보정은 화면이 그려진 뒤 백그라운드에서 진행하고,
   * 준비가 끝나면 미리보기를 교체합니다. (촬영 직후 흰 화면 방지)
   */
  function handleFile(file: File | undefined | null) {
    if (!file) return;
    const gen = ++prepGenRef.current;
    setPhotoError(null);
    setFaceRejection(null);
    setRetryPhoto(null);
    beautyCacheRef.current = null;
    setBeautyPreview(null);
    setBeautyBusy(false);
    setPhoto(null);

    // 1) 찍은 사진 원본을 가공 없이 그대로 즉시 표시합니다.
    //    표시 경로에서는 canvas/createImageBitmap/디코딩 가공을 일절 하지 않습니다.
    if (rawPreviewUrlRef.current) URL.revokeObjectURL(rawPreviewUrlRef.current);
    const rawUrl = URL.createObjectURL(file);
    rawPreviewUrlRef.current = rawUrl;
    setRawPreviewUrl(rawUrl);
    setOverlaySrc(null);
    setPhotoBusy(true);

    // 2) 압축·얼굴 검사·뷰티 필터는 화면이 안정된 뒤 백그라운드에서 순차 처리.
    //    실패해도 원본 화면은 그대로 유지합니다.
    const job = (async (): Promise<{ photo: PreparedImage | null; rejected: boolean }> => {
      try {
        // 원본이 한 번 그려진 뒤(2프레임) 바로 시작합니다.
        // 예전의 2초+idle(최대 3초) 대기는 처리 구간을 5~10초로 늘려
        // 그 사이 화면이 하얗게 비어 보이는 시간을 길게 만들었습니다.
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => window.setTimeout(resolve, 250)),
          );
        });
        if (gen !== prepGenRef.current) return { photo: null, rejected: false };

        const prepared = await prepareFaceImage(file, rawImgRef.current);
        if (gen !== prepGenRef.current) return { photo: null, rejected: false };

        // 1차 사람 얼굴 검사. 데모 체험 모드는 사진을 쓰지 않으므로 검사하지 않음.
        if (!demoMode) {
          const verdict = await checkHumanFaceOnClient(prepared.dataUrl);
          if (gen !== prepGenRef.current) return { photo: null, rejected: false };
          if (!verdict.ok) {
            beautyCacheRef.current = null;
            setBeautyPreview(null);
            setPhoto(null);
            setOverlaySrc(null);
            setRetryPhoto(prepared);
            setFaceRejection({
              code: FACE_REJECTION_CODE,
              message: FACE_REJECTION_MESSAGE,
              detail: verdict.detail ?? null,
              source: "client",
              reason: verdict.reason,
            });
            gaEvent("face_rejected", { source: "client", reason: verdict.reason ?? "unknown" });
            return { photo: null, rejected: true };
          }
        }

        // 준비 완료: 원본 미리보기를 압축본으로 교체하고, 뷰티 보정은
        // photo 변경을 감지한 effect가 백그라운드에서 이어서 계산합니다.
        beautyCacheRef.current = null;
        setBeautyPreview(prepared.dataUrl);
        setPhoto(prepared);
        return { photo: prepared, rejected: false };
      } catch (error) {
        if (gen === prepGenRef.current) {
          // 백그라운드 처리가 실패해도 찍은 사진 화면은 그대로 유지
          setPhotoError(
            error instanceof ImagePrepError
              ? error.message
              : t("errPhotoProcess"),
          );
        }
        return { photo: null, rejected: false };
      } finally {
        if (gen === prepGenRef.current) setPhotoBusy(false);
      }
    })();
    prepJobRef.current = job;
  }

  /** 사진 삭제/초기화 — 진행 중인 백그라운드 작업 결과도 함께 버립니다. */
  function clearPhoto() {
    prepGenRef.current += 1;
    prepJobRef.current = null;
    setPhotoBusy(false);
    setOverlaySrc(null);
    setPhoto(null);
    setBeautyPreview(null);
    setBeautyBusy(false);
    setFaceRejection(null);
    setRetryPhoto(null);
    beautyCacheRef.current = null;
    clearRawPreview();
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
    // 백그라운드 준비 중인 사진(rawPreviewUrl)도 제출할 수 있습니다 — 완료를 기다립니다.
    if (!photo && !rawPreviewUrl && !demoMode) return t("errPhotoAdd");
    if (!consent) return t("errConsent");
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

    // 사진이 아직 백그라운드 준비 중이면 끝날 때까지 기다린 뒤 제출합니다.
    let currentPhoto = photo;
    if (!currentPhoto && prepJobRef.current) {
      const outcome = await prepJobRef.current;
      currentPhoto = outcome.photo;
      if (!currentPhoto && outcome.rejected) return; // 반려 안내는 이미 표시됨
    }

    const imageData = currentPhoto?.dataUrl ?? (demoMode ? makeDemoPlaceholderImage() : "");
    if (!imageData) {
      setSubmitError(t("errPhotoAdd"));
      return;
    }

    gaEvent("free_analysis_start", {
      has_birth_date: false,
      focus: "overall",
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
          // 입력은 사진 1장만 — 사주 정보는 결과 화면에서 추가 입력해요.
          name: "",
          gender: "unspecified",
          birthDate: null,
          calendarType: "solar",
          isLeapMonth: false,
          birthTime: null,
          focus: "overall",
          demo: demoMode,
          locale: storedLocale(),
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
        setOverlaySrc(null);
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
        throw new Error(data?.error || t("errAnalyze"));
      }

      // 결과 화면 미리보기·공유 카드·사주 정보 보완 재분석을 위해 압축본을 현재 탭에만 보관
      saveLastBeautyMode(beautyMode);
      if (currentPhoto) saveLastPhoto(currentPhoto.dataUrl);
      else clearLastPhoto();
      saveLastResult(data.result);
      gaEvent("free_analysis_complete", {
        has_birth_date: false,
        focus: "overall",
        demo: demoMode,
      });
      router.push("/result");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        setSubmitError(t("errSlow"));
      } else {
        setSubmitError(
          error instanceof Error && error.message
            ? error.message
            : t("errAnalyze2"),
        );
      }
      setSubmitting(false);
    } finally {
      clearTimeout(timeout);
    }
  }

  return (
    <div className="app-shell">
      <SiteHeader
        right={
          <Link
            href="/"
            className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/75"
          >
            {t("home")}
          </Link>
        }
      />

      <div className="mt-6 text-center fade-up">
        <h1 className="section-title text-[25px] leading-tight">{t("oneSelfie")}</h1>
        <p className="mt-2 text-[12.5px] text-white/60">
          {t("oneSelfieDesc")}
          {SITE_CONFIG.preopen.free3m ? (
            <strong className="text-gold-soft">{t("free3mStrong")}</strong>
          ) : null}
        </p>
        <p className="mt-1 text-[11px] text-white/40">{t("addLater")}</p>
      </div>

      {demoMode ? (
        <div className="mt-4 rounded-2xl border border-gold/35 bg-gold/10 px-4 py-3 text-[12px] leading-relaxed text-gold-soft">
          <strong className="font-extrabold">{t("demoMode")}</strong>{t("demoDesc")}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-5 space-y-5" noValidate>
        {/* 1. 얼굴 사진 */}
        <section ref={photoSectionRef} className="glass-strong p-4">
          <div className="flex items-center justify-between">
            <h2 className="field-label text-[14px]">
              {t("facePhoto")}
            </h2>
            <span className="text-[10.5px] font-semibold text-white/40">
              {t("compressNote")}
            </span>
          </div>

          {faceRejection ? (
            <div
              role="alert"
              className="mt-3 rounded-2xl border border-rose-400/45 bg-rose-500/10 px-4 py-3.5"
            >
              <p className="flex items-center gap-2 text-[13.5px] font-extrabold text-rose-100">
                <span aria-hidden="true">📷</span> {t("rejectTitle")}
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-rose-50/85">
                {t("rejectDesc")}
              </p>
              {faceRejection.detail ? (
                <p className="mt-1 text-[11px] leading-relaxed text-rose-100/70">
                  {t("rejectReason")}{faceRejection.detail}
                </p>
              ) : null}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="btn-primary text-[12.5px]"
                >
                  {t("retake")}
                </button>
                <button
                  type="button"
                  onClick={() => albumInputRef.current?.click()}
                  className="btn-ghost text-[12.5px]"
                >
                  {t("chooseOther")}
                </button>
              </div>
              {faceRejection.source === "client" && retryPhoto ? (
                <button
                  type="button"
                  onClick={continueWithRejectedPhoto}
                  className="mt-2 w-full text-center text-[10.5px] font-semibold text-white/50 underline decoration-white/20 underline-offset-2"
                >
                  {t("continueAnyway")}
                </button>
              ) : null}
              <p className="mt-2 text-[10.5px] leading-relaxed text-white/45">
                {t("photoTip")}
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
              handleFile(e.target.files?.[0]);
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
              handleFile(e.target.files?.[0]);
              resetInputs();
            }}
          />

          {photo || rawPreviewUrl ? (
            <div className="mt-3">
              <div
                className={`relative overflow-hidden rounded-2xl border border-white/12 bg-[#07040f] ${
                  !photo || beautyMode === "original"
                    ? ""
                    : beautyMode === "sharp"
                      ? "beauty-glow-sharp"
                      : "beauty-glow"
                }`}
              >
                <div
                  className={
                    !photo || beautyMode === "original"
                      ? undefined
                      : `beauty-frame beauty-frame-${beautyMode}`
                  }
                >
                  <div className="relative">
                    {/* 아래층: 찍은 원본 그대로. 어떤 백그라운드 처리 결과로도 교체·폐기하지 않습니다. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {!overlaySrc || !rawPreviewUrl ? (
                    <img
                      ref={rawImgRef}
                      src={rawPreviewUrl ?? overlaySrc ?? undefined}
                      alt="face photo"
                      decoding="async"
                      className="mx-auto max-h-[320px] min-h-[240px] w-full bg-[#07040f] object-contain"
                    />
                    ) : (
                      // 오버레이(압축본/보정본)가 디코딩돼 뜬 뒤에는 풀해상도 원본
                      // 비트맵을 DOM에서 내려 메모리 압박(하얀 repaint)을 줄입니다.
                      <div className="mx-auto max-h-[320px] min-h-[240px] w-full bg-[#07040f]" style={photo ? { aspectRatio: `${photo.width} / ${photo.height}` } : undefined} aria-hidden="true" />
                    )}
                    {/* 위층: 디코딩이 끝난 압축본/보정본만 겹칩니다. 실패하면 걷어내고 원본이 보입니다. */}
                    {overlaySrc && rawPreviewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={overlaySrc}
                        alt=""
                        aria-hidden="true"
                        decoding="async"
                        onError={() => setOverlaySrc(null)}
                        className="absolute inset-0 mx-auto h-full max-h-[320px] min-h-[240px] w-full object-contain"
                      />
                    ) : null}
                  </div>
                </div>
                <span
                  className={`absolute left-2.5 top-2.5 rounded-full border px-2.5 py-1 text-[10px] font-extrabold backdrop-blur ${
                    photo && beautyMode !== "original"
                      ? "border-gold/50 bg-black/45 text-gold-soft"
                      : "border-white/20 bg-black/50 text-white/70"
                  }`}
                >
                  {!photo
                    ? t("originalProcessing")
                    : beautyMode === "original"
                      ? t("original")
                      : `${beautyLabel(beautyMode, locale).name}${beautyBusy ? t("beautifying") : ""}`}
                </span>
                <button
                  type="button"
                  onClick={clearPhoto}
                  aria-label={t("delete")}
                  className="absolute right-2.5 top-2.5 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-[11px] font-bold text-white/90 backdrop-blur"
                >
                  {t("delete")}
                </button>
              </div>

              {photo ? (
                <>
                  <div
                    className="mt-2.5 grid grid-cols-4 gap-1.5"
                    role="group"
                    aria-label="beauty preset"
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
                      {beautyLabel(preset.id, locale).chip}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed text-white/45">
                <span className="font-bold text-white/70">{beautyLabel(beautyMode, locale).name}</span>{" "}
                · {beautyLabel(beautyMode, locale).tagline}
                <span className="mt-0.5 block text-white/40">
                  {t("beautyNote")}
                </span>
              </p>

                  <p className="mt-1.5 text-[11px] text-white/50">
                    {photo.width}×{photo.height}px · {formatBytes(photo.bytes)} · {t("exifNote")}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-[11px] leading-relaxed text-white/50">
                  {t("rawNote")}
                </p>
              )}
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn-ghost text-[12.5px]"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  {t("retake")}
                </button>
                <button
                  type="button"
                  className="btn-ghost text-[12.5px]"
                  onClick={() => albumInputRef.current?.click()}
                >
                  {t("otherPhoto")}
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
                <span className="text-[13px] font-extrabold text-white">{t("takeSelfie")}</span>
                <span className="text-[10.5px] text-white/50">{t("cameraNow")}</span>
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
                <span className="text-[13px] font-extrabold text-white">{t("chooseAlbum")}</span>
                <span className="text-[10.5px] text-white/50">{t("recentFace")}</span>
              </button>
            </div>
          )}

          {photoBusy && !photo ? (
            <p className="mt-2 text-[11.5px] font-semibold text-lilac">
              {t("processingPhoto")}
            </p>
          ) : null}
          {photoError ? (
            <p className="mt-2 text-[11.5px] font-semibold text-rose-300">{photoError}</p>
          ) : null}
          <p className="mt-2.5 text-[10.5px] leading-relaxed text-white/40">
            {t("photoTip")}
          </p>
        </section>

        {/* 동의 */}
        <section className="glass p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-[#f2c66d]"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span className="text-[12px] leading-relaxed text-white/80">
              <strong className="text-white">{t("requiredTag")}</strong> {t("photoNotice")}
              <span className="mt-1 block text-[11px] text-white/50">
                {t("disclaimer")}
              </span>
            </span>
          </label>
          <div className="mt-2.5 flex gap-3 text-[10.5px] text-white/40">
            <Link href="/privacy" className="underline decoration-white/25 underline-offset-2">
              {t("privacyLink")}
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
          {submitting ? t("readingNow") : t("seeFree")}
        </button>

        <p className="text-center text-[10.5px] leading-relaxed text-white/40">
          {t("submitNote")}
        </p>
      </form>

      <SiteFooter />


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
              {t("photoDeleted")}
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
