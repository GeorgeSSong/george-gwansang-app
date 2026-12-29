"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { PrivacyAssurance } from "@/components/PrivacyAssurance";
import { storedLocale, useLocale } from "@/lib/i18n";
import { SiteHeader } from "@/components/SiteHeader";
import { SITE_CONFIG } from "@/config/site";
import {
  formatBytes,
  ImagePrepError,
  makeDemoPlaceholderImage,
  prepareAgeTransformImage,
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
  MULTIPLE_FACES_CODE,
  MULTIPLE_FACES_MESSAGE,
  FACE_REJECTION_TIP,
  FACE_REJECTION_TITLE,
  sanitizeRejectionDetail,
  type FaceRejection,
} from "@/lib/face-rejection";
import { gaEvent } from "@/lib/ga";
import { saveImageToPhone } from "@/lib/save-image";
import { clearCounselDraft } from "@/lib/counsel";
import { clearPaidSoulmateImage } from "@/lib/soulmate";
import { clearAgeTransformImage, clearPendingAgeTransformDraw } from "@/lib/age-transform";
import {
  clearAgePhoto,
  clearLastPhoto,
  clearLastResult,
  resultIdentity,
  loadLastBeautyMode,
  saveLastBeautyMode,
  saveAgePhoto,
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

export function ReadingForm({ demoMode, autoRetake = false }: { demoMode: boolean; autoRetake?: boolean }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const albumInputRef = useRef<HTMLInputElement>(null);
  const photoSectionRef = useRef<HTMLElement>(null);

  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  /** 촬영 직후 압축본이 준비될 때까지 어두운 자리표시자를 보여줍니다.
      풀해상도 원본을 <img>로 띄우면 iOS가 12MP를 디코딩하며 화면을 하얗게
      다시 그리는 일이 간간히 생겨, 원본은 화면에 올리지 않습니다. */
  const [photoPending, setPhotoPending] = useState(false);
  /** 백그라운드 사진 준비(압축·얼굴 검사) 작업 — 제출 시 완료를 기다릴 수 있게 보관 */
  const prepJobRef = useRef<Promise<{ photo: PreparedImage | null; rejected: boolean }> | null>(
    null,
  );
  /** 다시 찍기/삭제 시 이전 백그라운드 작업 결과를 버리기 위한 세대 번호 */
  const prepGenRef = useRef(0);
  // 나이 변환 전용 입력본(얼굴 중심 정사각·1024px) — 분석용 압축본과 별도 보관
  const agePhotoRef = useRef<string | null>(null);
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

  const [consent, setConsent] = useState(autoRetake);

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
        await new Promise<void>((resolve) => window.setTimeout(resolve, 900));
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

  // 인페이지 카메라: capture 파일 입력은 iOS가 카메라/사진 시트를 띄우는데,
  // 그 시트 자체가 하얗게 뜨는 현상이 반복돼 웹 코드로는 못 고칩니다.
  // getUserMedia로 페이지 안에서 촬영하면 iOS 시트를 거치지 않습니다.
  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  }

  function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraInputRef.current?.click();
      return;
    }
    setCameraOpen(true);
  }

  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (!autoRetake || autoOpenedRef.current) return;
    autoOpenedRef.current = true;
    openCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRetake]);

  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;
    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        // 권한 거부/카메라 없음 — 기존 파일 입력(capture)으로 폴백
        if (!cancelled) {
          setCameraOpen(false);
          cameraInputRef.current?.click();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cameraOpen]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  function captureFromCamera() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // 미리보기와 같은 방향(거울)으로 저장
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        stopCamera();
        if (blob) handleFile(new File([blob], "selfie.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.92,
    );
  }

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
    agePhotoRef.current = null;
    setPhoto(null);

    // 1) 풀해상도 원본은 화면에 올리지 않습니다. 어두운 자리표시자를 띄우고
    //    압축본(768px)이 준비되면 그것만 표시합니다. (iOS 풀해상도 디코딩 시
    //    화면 타일을 버리고 하얗게 다시 그리는 현상 방지)
    setPhotoPending(true);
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

        const prepared = await prepareFaceImage(file);
        if (gen !== prepGenRef.current) return { photo: null, rejected: false };

        // 압축본을 먼저 화면에 띄웁니다. 얼굴 검사·뷰티 보정이 끝날 때까지
        // 자리표시자만 보여주면 그 사이 화면이 단색으로 덮인 것처럼 보입니다.
        beautyCacheRef.current = null;
        setBeautyPreview(prepared.dataUrl);
        setPhoto(prepared);
        setPhotoPending(false);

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
            setPhotoPending(false);
            setFaceRejection({
              code: verdict.reason === "multiple_faces" ? MULTIPLE_FACES_CODE : FACE_REJECTION_CODE,
              message: verdict.reason === "multiple_faces" ? MULTIPLE_FACES_MESSAGE : FACE_REJECTION_MESSAGE,
              detail: verdict.detail ?? null,
              source: "client",
              reason: verdict.reason,
            });
            gaEvent("face_rejected", { source: "client", reason: verdict.reason ?? "unknown" });
            return { photo: null, rejected: true };
          }
        }

        // 나이 변환 전용 고품질본은 원본 파일에서 따로 만든다 (실패해도 분석은 계속).
        try {
          const ageImg = await prepareAgeTransformImage(file);
          if (gen === prepGenRef.current) agePhotoRef.current = ageImg?.dataUrl ?? null;
        } catch { /* 폴백: 변환 시 압축본 사용 */ }

        return { photo: prepared, rejected: false };
      } catch (error) {
        if (gen === prepGenRef.current) {
          setPhotoPending(false);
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
    if (autoRetake) {
      void job.then((outcome) => {
        if (outcome.photo && gen === prepGenRef.current) {
          void submitAnalysis(outcome.photo);
        }
      });
    }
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
    agePhotoRef.current = null;
    setPhotoPending(false);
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
    setPhotoPending(false);
  }

  function validate(): string | null {
    // 백그라운드 준비 중인 사진도 제출할 수 있습니다 — 완료를 기다립니다.
    if (!photo && !photoPending && !demoMode) return t("errPhotoAdd");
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
    await submitAnalysis(null);
  }

  async function submitAnalysis(presetPhoto: PreparedImage | null) {
    // 사진이 아직 백그라운드 준비 중이면 끝날 때까지 기다린 뒤 제출합니다.
    let currentPhoto = presetPhoto ?? photo;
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
      if (response.status === 422 || data?.code === FACE_REJECTION_CODE || data?.code === MULTIPLE_FACES_CODE) {
        setSubmitting(false);
        setRetryPhoto(null);
        beautyCacheRef.current = null;
        setBeautyPreview(null);
        setPhoto(null);
        setOverlaySrc(null);
        setFaceRejection({
          code: data?.code === MULTIPLE_FACES_CODE ? MULTIPLE_FACES_CODE : FACE_REJECTION_CODE,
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

      // 새 촬영은 항상 새 결과 — 이전 결과·상담 대화를 지우고 새 결과만 저장합니다.
      // (같은 사람인지 판단과 무관하게, 촬영이 새로 이뤄지면 결과도 새로 생성됩니다.)
      clearCounselDraft();
      clearPaidSoulmateImage();
      clearAgeTransformImage();
      clearPendingAgeTransformDraw();
      clearLastResult();
      saveLastBeautyMode(beautyMode);
      if (currentPhoto) saveLastPhoto(currentPhoto.dataUrl);
      else clearLastPhoto();
      if (currentPhoto && agePhotoRef.current) saveAgePhoto(agePhotoRef.current);
      else clearAgePhoto();
      saveLastResult(data.result);
      gaEvent("free_analysis_complete", {
        has_birth_date: false,
        focus: "overall",
        demo: demoMode,
      });
      router.push(`/result?r=${encodeURIComponent(resultIdentity(data.result))}`);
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

      <PrivacyAssurance className="mt-4" />

      {demoMode ? (
        <div className="mt-4 rounded-2xl border border-gold/35 bg-gold/10 px-4 py-3 text-[12px] leading-relaxed text-gold-soft">
          <strong className="font-extrabold">{t("demoMode")}</strong>{t("demoDesc")}
        </div>
      ) : null}

      {faceRejection ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 px-6" role="alertdialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#17131f] p-6 text-center shadow-2xl">
            <p aria-hidden="true" className="text-3xl">📷</p>
            <p className="mt-3 text-[15px] font-bold leading-relaxed text-white">{t("rejectPopup")}</p>
            {faceRejection.detail ? (
              <p className="mt-2 text-[12px] leading-relaxed text-white/55">{faceRejection.detail}</p>
            ) : null}
            <button
              type="button"
              autoFocus
              onClick={() => { setFaceRejection(null); openCamera(); }}
              className="btn-primary mt-5 w-full text-[14px]"
            >
              OK
            </button>
          </div>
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
                <span aria-hidden="true">📷</span> {t(faceRejection.code === MULTIPLE_FACES_CODE ? "rejectMultiTitle" : "rejectTitle")}
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-rose-50/85">
                {t(faceRejection.code === MULTIPLE_FACES_CODE ? "rejectMultiDesc" : "rejectDesc")}
              </p>
              {faceRejection.detail ? (
                <p className="mt-1 text-[11px] leading-relaxed text-rose-100/70">
                  {t("rejectReason")}{faceRejection.detail}
                </p>
              ) : null}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={openCamera}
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

          {photo || photoPending ? (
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
                    {photo ? (
                      // 압축본(768px)만 표시합니다. 풀해상도 원본은 DOM에 올리지 않습니다.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={overlaySrc ?? photo.dataUrl}
                        alt="face photo"
                        decoding="async"
                        onError={() => setOverlaySrc(null)}
                        className="mx-auto max-h-[320px] min-h-[240px] w-full bg-[#07040f] object-contain"
                      />
                    ) : (
                      <div
                        className="mx-auto flex min-h-[280px] w-full flex-col items-center justify-center gap-3 bg-[#07040f]"
                        role="status"
                        aria-live="polite"
                      >
                        <div
                          className="h-10 w-10 animate-spin-slow rounded-full border-2 border-white/10 border-t-gold"
                          aria-hidden="true"
                        />
                        <p className="text-[12px] font-semibold text-white/60">
                          {t("processingPhoto")}
                        </p>
                      </div>
                    )}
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
              {photo ? (
                <button
                  type="button"
                  className="btn-ghost mt-2.5 w-full text-[12.5px]"
                  onClick={() =>
                    void saveImageToPhone(overlaySrc ?? beautyPreview ?? photo.dataUrl, "gwansanglab-selfie")
                  }
                >
                  {t("savePhoto")}
                </button>
              ) : null}
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className="btn-ghost text-[12.5px]"
                  onClick={openCamera}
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
                onClick={openCamera}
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


      {cameraOpen ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-modal="true">
          <div className="relative flex-1 overflow-hidden">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
            />
            <div
              className="pointer-events-none absolute left-1/2 top-1/2 h-[62%] w-[74%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-2 border-white/50"
              aria-hidden="true"
            />
            <p className="absolute inset-x-0 top-6 text-center text-[13px] font-bold text-white drop-shadow">
              {t("cameraGuide")}
            </p>
          </div>
          <div className="flex items-center justify-between px-8 py-6">
            <button
              type="button"
              onClick={stopCamera}
              className="rounded-full border border-white/30 px-5 py-2.5 text-[13px] font-bold text-white"
            >
              {t("close")}
            </button>
            <button
              type="button"
              onClick={captureFromCamera}
              aria-label={t("cameraShoot")}
              className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white bg-white/20 active:scale-95"
            >
              <span className="h-14 w-14 rounded-full bg-white" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => { stopCamera(); window.setTimeout(() => albumInputRef.current?.click(), 50); }} className="w-[76px] rounded-full border border-white/30 px-2 py-2.5 text-[11px] font-bold text-white">🖼️ {t("chooseAlbum")}</button>
          </div>
        </div>
      ) : null}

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
