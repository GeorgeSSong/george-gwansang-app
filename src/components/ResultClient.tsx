"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FortuneTimeline } from "@/components/result/FortuneTimeline";
import { CounselCard } from "@/components/result/CounselCard";
import { PowerSummary } from "@/components/result/PowerSummary";
import { FaceReadingSection } from "@/components/result/FaceReadingSection";
import { SajuQuickForm } from "@/components/result/SajuQuickForm";
import { ScoreRing } from "@/components/result/ScoreRing";
import { SiteFooter } from "@/components/SiteFooter";
import { useLocale } from "@/lib/i18n";
import { localizedAnimalName } from "@/lib/animal";
import { hasCachedTranslation, prefetchTranslations, translateResult } from "@/lib/translate-result";
import { SiteHeader } from "@/components/SiteHeader";
import { FOCUS_OPTIONS, SITE_CONFIG, focusLabel, honorificName } from "@/config/site";
import {
  BEAUTY_PRESETS,
  beautyLabel,
  beautyPreset,
  defaultBeautyModeForGender,
  renderBeautifiedPreview,
  type BeautyMode,
} from "@/lib/beautify";
import { gaEvent } from "@/lib/ga";
import {
  SHARE_KAKAO_CLIPBOARD_TEXT,
  SHARE_KAKAO_URL,
  SHARE_RECOMMEND_TEXT,
  decodeSharePayload,
  copyText,
  type SharePayload,
} from "@/lib/share";
import { saveOrShareCard } from "@/lib/share-card";
import { saveImageToPhone } from "@/lib/save-image";
import { Lightbox } from "@/components/Lightbox";
import {
  resultIdentity,
  loadLastBeautyMode,
  loadLastPhoto,
  loadLastResult,
  saveLastBeautyMode,
} from "@/lib/storage";
import { normalizeTimeline } from "@/lib/timeline";
import type { AnalysisResult, FortuneKey } from "@/lib/types";

type ViewState =
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "shared"; payload: SharePayload }
  | { kind: "ready"; result: AnalysisResult };

const FORTUNE_META: Record<FortuneKey, { label: string; emoji: string }> = {
  wealth: { label: "wealth", emoji: "💰" },
  love: { label: "loveF", emoji: "💘" },
  career: { label: "careerF", emoji: "🚀" },
  yearly: { label: "yearlyF", emoji: "🌟" },
  overall: { label: "overallF", emoji: "✨" },
};

function focusKey(focus: string): "wealth"|"loveF"|"careerF"|"overallF" { return focus==="wealth"?"wealth":focus==="love"?"loveF":focus==="career"?"careerF":"overallF"; }
const FORTUNE_ORDER: FortuneKey[] = ["wealth", "love", "career", "yearly", "overall"];

export function ResultClient({ shareParam, resultParam = null }: { shareParam: string | null; resultParam?: string | null }) {
  const { t, locale } = useLocale();
  const [state, setState] = useState<ViewState>({ kind: "loading" });

  const handleResultUpdate = useCallback((result: AnalysisResult) => {
    setState({ kind: "ready", result });
  }, []);

  const [translated, setTranslated] = useState<AnalysisResult | null>(null);
  const [translating, setTranslating] = useState(false);
  useEffect(() => {
    if (state.kind !== "ready") return;
    let cancelled = false;
    // 캐시가 있으면 즉시 전환, 없을 때만 0.6초 뒤 작은 표시
    const cached = hasCachedTranslation(state.result, locale);
    const timer = cached ? null : setTimeout(() => { if (!cancelled) setTranslating(true); }, 600);
    translateResult(state.result, locale)
      .then((r) => { if (!cancelled) setTranslated(r); })
      .catch(() => { if (!cancelled) setTranslated(state.result); })
      .finally(() => { if (!cancelled) setTranslating(false); });
    // 나머지 언어는 백그라운드로 미리 번역
    prefetchTranslations(state.result, locale);
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [state, locale]);

  useEffect(() => {
    if (shareParam) {
      const payload = decodeSharePayload(shareParam);
      setState(payload ? { kind: "shared", payload } : { kind: "empty" });
      return;
    }
    // 새 촬영 직후에는 주소의 결과 식별자와 저장된 결과가 일치할 때만 보여줍니다.
    // (라우터 캐시·저장 실패로 이전 사람 결과가 다시 뜨는 것을 막습니다.)
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = () => {
      const stored = loadLastResult();
      if (stored && (!resultParam || resultIdentity(stored) === resultParam)) {
        setState({ kind: "ready", result: stored });
        return;
      }
      if (resultParam && tries < 6) {
        tries += 1;
        timer = setTimeout(load, 300);
        return;
      }
      setState(stored && !resultParam ? { kind: "ready", result: stored } : { kind: "empty" });
    };
    load();
    return () => { if (timer) clearTimeout(timer); };
  }, [shareParam, resultParam]);

  if (state.kind === "loading") return <LoadingView />;
  if (state.kind === "shared") return <SharedView payload={state.payload} />;
  if (state.kind === "empty") return <EmptyView />;
  const shown = translated && resultIdentity(translated) === resultIdentity(state.result) ? translated : state.result;
  return <>{translating ? <div className="fixed bottom-24 left-1/2 z-[70] -translate-x-1/2 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white/85 backdrop-blur">{t("translating")}</div> : null}<ReportView result={shown} onResultUpdate={handleResultUpdate} /></>;
}

/* ------------------------------------------------------------------ */
/* 공통 레이아웃                                                        */
/* ------------------------------------------------------------------ */

function LoadingView() {
  const { t } = useLocale();
  return (
    <div className="app-shell">
      <SiteHeader />
      <div className="mt-24 flex flex-col items-center text-center">
        <div
          className="h-12 w-12 animate-spin-slow rounded-full border-2 border-white/10 border-t-gold"
          aria-hidden="true"
        />
        <p className="mt-4 text-[13px] font-semibold text-white/60">
          {t("loadingReport")}
        </p>
      </div>
      <SiteFooter />
    </div>
  );
}

function EmptyView() {
  const { t } = useLocale();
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
      <div className="glass-strong mt-14 p-6 text-center fade-up">
        <span className="text-[34px]" aria-hidden="true">
          🔮
        </span>
        <h1 className="section-title mt-3 text-[22px]">{t("noReport")}</h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/60">
          {t("noReportDesc")}
          {SITE_CONFIG.preopen.free3m ? (
            <>
              {" "}{t("preopenFree3m")}
            </>
          ) : null}
        </p>
        <Link href="/reading" className="btn-primary mt-5">
          {t("seeFree")}
        </Link>
        <Link href="/reading?demo=1" className="btn-ghost mt-2.5 w-full">
          {t("demoTry")}
        </Link>
      </div>
      <SiteFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 공유 링크로 열린 요약 화면                                            */
/* ------------------------------------------------------------------ */

function SharedView({ payload }: { payload: SharePayload }) {
  const { t } = useLocale();
  const callName = honorificName(payload.n);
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

      <div className="mt-8 fade-up">
        <span className="label-eyebrow">SHARED READING</span>
        <h1 className="section-title mt-2 text-[24px] leading-snug">
          {callName}{t("sharedArrived")}
        </h1>
      </div>

      <section className="glass-strong mt-5 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-gold-soft/90">{callName}{t("oneLineOf")}</p>
            <h2 className="section-title mt-1.5 text-[22px] leading-snug">{payload.t}</h2>
          </div>
          <ScoreRing score={payload.s} size={96} />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="chip">🐾 {t("animal")} · {payload.a}</span>
          <span className="chip">✦ {t("energy")} · {payload.e}</span>
        </div>

        <p className="mt-4 text-[12px] leading-relaxed text-white/55">
          {t("sharedNote")}
        </p>
      </section>

      <section className="glass mt-4 p-5 text-center">
        <h2 className="section-title text-[18px]">{t("curiousToo")}</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/65">
          {t("sharedCta")}{SITE_CONFIG.preopen.free3m ? ` ${t("preopenFree3m")}` : ""}
        </p>
        <Link href="/reading" className="btn-primary mt-4">
          {t("seeMineFree")}
        </Link>
        <Link href="/reading?demo=1" className="btn-ghost mt-2.5 w-full">
          {t("demoTry")}
        </Link>
      </section>

      <SiteFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 결과 화면 사진 스트립 썸네일 (선택한 프리셋으로 작게 보정)            */
/* ------------------------------------------------------------------ */

function BeautyThumb({
  photo,
  mode,
  onSrc,
}: {
  photo: string;
  mode: BeautyMode;
  onSrc?: (src: string) => void;
}) {
  const [src, setSrc] = useState(photo);
  const cacheRef = useRef<{ photo: string; outputs: Partial<Record<BeautyMode, string>> }>({
    photo: "",
    outputs: {},
  });

  useEffect(() => {
    onSrc?.(src);
  }, [src, onSrc]);

  useEffect(() => {
    if (cacheRef.current.photo !== photo) cacheRef.current = { photo, outputs: {} };
    if (mode === "original") {
      setSrc(photo);
      return;
    }
    const cached = cacheRef.current.outputs[mode];
    if (cached) {
      setSrc(cached);
      return;
    }
    let cancelled = false;
    renderBeautifiedPreview(photo, mode, { maxSide: 224 })
      .then((out) => {
        if (cacheRef.current.photo === photo) cacheRef.current.outputs[mode] = out;
        if (!cancelled) setSrc(out);
      })
      .catch(() => {
        if (!cancelled) setSrc(photo);
      });
    return () => {
      cancelled = true;
    };
  }, [photo, mode]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="selfie" className="h-full w-full object-cover" />
  );
}

/* ------------------------------------------------------------------ */
/* 전체 리포트                                                          */
/* ------------------------------------------------------------------ */

function ReportView({
  result,
  onResultUpdate,
}: {
  result: AnalysisResult;
  onResultUpdate: (result: AnalysisResult) => void;
}) {
  const { t, locale } = useLocale();
  const [toast, setToast] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [siteShareBusy, setSiteShareBusy] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 결과 화면 미리보기·공유 카드·사주 보완 재분석에 쓸 사진 (현재 탭에만 보관된 압축본)
  const [photo, setPhoto] = useState<string | null>(null);
  const [beautyMode, setBeautyMode] = useState<BeautyMode>("natural");
  const [selfieSaveBusy, setSelfieSaveBusy] = useState(false);
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomBusy, setZoomBusy] = useState(false);
  // 확대용 고해상도 필터본 캐시 — 결과창이 뜨면 미리 만들어 두고, 누르면 바로 연다
  const zoomCacheRef = useRef<{ photo: string; outputs: Partial<Record<BeautyMode, string>> }>({
    photo: "",
    outputs: {},
  });
  // 썸네일에 이미 적용된 필터본 (고해상도가 아직 없을 때 첫 화면용)
  const thumbSrcRef = useRef<string | null>(null);
  const beautyModeRef = useRef<BeautyMode>(beautyMode);
  beautyModeRef.current = beautyMode;
  const handleThumbSrc = useCallback((src: string) => {
    thumbSrcRef.current = src;
  }, []);
  const [sajuOpen, setSajuOpen] = useState(false);

  useEffect(() => {
    setPhoto(loadLastPhoto());
  }, [result.meta.generatedAt]);

  // 입력 폼에서 고른 프리셋(없으면 성별 기본값)을 그대로 이어받음
  useEffect(() => {
    const saved = loadLastBeautyMode();
    setBeautyMode(saved ?? defaultBeautyModeForGender(result.profile.gender));
  }, [result.profile.gender]);

  // 확대용 필터본을 백그라운드에서 미리 생성·디코드해 캐시 (클릭 시 원본이 먼저 뜨지 않게)
  useEffect(() => {
    if (!photo) return;
    if (zoomCacheRef.current.photo !== photo) zoomCacheRef.current = { photo, outputs: {} };
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        // 현재 필터 먼저, 나머지도 차례로 미리 만들어 확대 화면에서 눌러 즉시 바뀌게 한다.
        const modes = [beautyMode, ...BEAUTY_PRESETS.map((p) => p.id)].filter(
          (mode, index, arr): mode is Exclude<BeautyMode, "original"> =>
            mode !== "original" && arr.indexOf(mode) === index,
        );
        for (const mode of modes) {
          if (cancelled || zoomCacheRef.current.photo !== photo) return;
          if (zoomCacheRef.current.outputs[mode]) continue;
          try {
            const out = await renderBeautifiedPreview(photo, mode, { maxSide: 1200, quality: 0.92 });
            if (cancelled || zoomCacheRef.current.photo !== photo) return;
            zoomCacheRef.current.outputs[mode] = out;
            const img = new Image();
            img.src = out;
            // 확대 화면이 열려 있고 이 필터가 선택됐으면 바로 교체
            setZoomSrc((cur) => (cur && beautyModeRef.current === mode ? out : cur));
          } catch { /* 원본 유지 */ }
        }
      })();
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [photo, beautyMode]);

  function handleBeautyModeChange(mode: BeautyMode) {
    beautyModeRef.current = mode;
    setBeautyMode(mode);
    saveLastBeautyMode(mode);
    if (!zoomOpen || !photo) return;
    if (mode === "original") {
      setZoomBusy(false);
      setZoomSrc(photo);
      return;
    }
    const cached = zoomCacheRef.current.photo === photo ? zoomCacheRef.current.outputs[mode] : undefined;
    if (cached) {
      setZoomBusy(false);
      setZoomSrc(cached);
      return;
    }
    setZoomBusy(true);
    void renderBeautifiedPreview(photo, mode, { maxSide: 1200, quality: 0.92, delayMs: 0 })
      .then((out) => {
        if (zoomCacheRef.current.photo !== photo) zoomCacheRef.current = { photo, outputs: {} };
        zoomCacheRef.current.outputs[mode] = out;
        if (beautyModeRef.current === mode) setZoomSrc(out);
      })
      .catch(() => {})
      .finally(() => {
        if (beautyModeRef.current === mode) setZoomBusy(false);
      });
  }

  // 결과 화면에서도 현재 선택한 프리셋 보정본을 폰에 저장 (iOS 공유 시트 우선)
  async function handleSaveSelfie() {
    if (!photo || selfieSaveBusy) return;
    setSelfieSaveBusy(true);
    try {
      const out =
        beautyMode === "original"
          ? photo
          : await renderBeautifiedPreview(photo, beautyMode, { maxSide: 1200, quality: 0.92 });
      await saveImageToPhone(out, "gwansanglab-selfie");
      gaEvent("selfie_save_click", { mode: beautyMode, from: "result" });
    } catch {
      showToast(t("savePhoto"));
    } finally {
      setSelfieSaveBusy(false);
    }
  }

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const orderedFortunes = useMemo(() => {
    const focus = result.profile.focus;
    const rest = FORTUNE_ORDER.filter((key) => key !== focus);
    return [focus, ...rest];
  }, [result.profile.focus]);

  const saju = result.saju;

  // 이전 세션에 저장된 결과나 일부 필드가 비어 있어도 6개 구간 타임라인을 항상 보장
  const timeline = useMemo(
    () =>
      normalizeTimeline(result.timeline, {
        score: result.fortunes?.overall?.score ?? result.score,
        energy: result.energy,
      }),
    [result],
  );

  async function handleSaveCard() {
    if (cardBusy) return;
    setCardBusy(true);
    gaEvent("share_card_click", { mode: beautyMode });
    // iOS 카카오톡은 파일과 함께 보낸 url/text를 버리므로, 이미지 공유와 동시에
    // 추천 멘트 + 사이트 링크를 클립보드에 미리 복사해 둡니다. (실패 시 무시)
    const clipboardCopy = (() => {
      try {
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          return navigator.clipboard
            .writeText(SHARE_KAKAO_CLIPBOARD_TEXT)
            .then(() => true)
            .catch(() => false);
        }
      } catch {
        // 클립보드 API 미지원·권한 거부 시 무시
      }
      return Promise.resolve(false);
    })();
    try {
      const outcome = await saveOrShareCard(result, photo, beautyMode);
      if (outcome === "shared" || outcome === "downloaded") {
        const copied = await Promise.race([
          clipboardCopy,
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1200)),
        ]);
        showToast(
          copied
            ? t("toastCardCopied")
            : t("toastCard"),
        );
      } else if (outcome === "failed") {
        showToast(t("toastCardFail"));
      }
    } catch {
      showToast(t("toastCardFail"));
    } finally {
      setCardBusy(false);
    }
  }

  // 파일 없이 제목·문구·URL만 공유 → 카카오톡에 누르면 바로 사이트로 들어오는 OG 링크 카드가 전송됨
  async function handleShareSiteLink() {
    if (siteShareBusy) return;
    setSiteShareBusy(true);
    gaEvent("share_site_link_click", { channel: "kakao" });
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: `${SITE_CONFIG.brand.name} — AI 관상 · 사주 무료 체험`,
            text: SHARE_RECOMMEND_TEXT,
            url: SHARE_KAKAO_URL,
          });
          showToast(t("toastSent"));
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
          // 공유 시트 실패 시 클립보드 복사로 폴백
        }
      }
      const ok = await copyText(`${SHARE_RECOMMEND_TEXT}\n${SHARE_KAKAO_URL}`);
      showToast(
        ok
          ? t("toastCopied")
          : t("toastCopyFail"),
      );
    } finally {
      setSiteShareBusy(false);
    }
  }

  function handleQuickUpdated(next: AnalysisResult) {
    onResultUpdate(next);
    setSajuOpen(false);
    showToast(t("toastSajuDone"));
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function openSajuForm() {
    setSajuOpen(true);
    if (typeof window !== "undefined") {
      document
        .getElementById("saju-boost-banner")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const callName = honorificName(result.profile.name);
  const demo = result.meta.mode === "demo";
  const sajuMissing = saju === null;
  const canQuickReanalyze = Boolean(photo) || demo;

  const pillars: Array<{ key: string; label: string; value: string | null }> = saju
    ? [
        { key: "year", label: "yearP", value: saju.pillars.year },
        { key: "month", label: "monthP", value: saju.pillars.month },
        { key: "day", label: "dayP", value: saju.pillars.day },
        { key: "hour", label: "hourP", value: saju.pillars.hour },
      ]
    : [];

  return (
    <div className="app-shell">
      <SiteHeader
        right={
          <Link
            href="/reading?retake=1"
            className="shrink-0 whitespace-nowrap rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/75"
          >
            {t("retake")}
          </Link>
        }
      />

      {/* 사진만으로 본 경우 — 맨 위 강조 배너: 개인 사주 정보 입력 + 바로 재분석 */}
      {sajuMissing ? (
        <section
          id="saju-boost-banner"
          className="mt-4 scroll-mt-4 rounded-2xl border border-gold/60 bg-linear-to-br from-gold/20 via-violet-500/15 to-gold/10 p-4 shadow-[0_14px_44px_-20px_rgba(242,198,109,0.85)] fade-up"
        >
          <p className="text-[12.5px] font-extrabold leading-relaxed text-gold-soft">
            {t("sajuBoost")}
          </p>
          <button
            type="button"
            onClick={() => setSajuOpen((v) => !v)}
            aria-expanded={sajuOpen}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-linear-to-r from-gold-soft to-gold px-4 py-2.5 text-[12.5px] font-extrabold text-[#1a1025] shadow-[0_8px_24px_-10px_rgba(242,198,109,0.9)] transition active:scale-[0.98]"
          >
            {sajuOpen ? t("collapse") : t("addSaju")}
          </button>
          {sajuOpen ? (
            canQuickReanalyze ? (
              <SajuQuickForm result={result} photoDataUrl={photo} onUpdated={handleQuickUpdated} />
            ) : (
              <div className="mt-3 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 py-3 text-[11.5px] leading-relaxed text-white/70">
                {t("photoLost")}
                <Link href="/reading" className="btn-ghost mt-2.5 w-full text-[12.5px]">
                  {t("reupload")}
                </Link>
              </div>
            )
          ) : null}
        </section>
      ) : null}

      {demo ? (
        <div className="mt-4 rounded-2xl border border-gold/35 bg-gold/10 px-4 py-3 text-[11.5px] leading-relaxed text-gold-soft">
          <strong className="font-extrabold">{t("demoMode")}</strong> · {result.meta.notice ?? SITE_CONFIG.demo.notice}
        </div>
      ) : null}

      <Link href="/reading?retake=1" className="btn-ghost mt-4 w-full">{t("retake")}</Link>

      {/* HERO */}
      <section className="glass-strong relative mt-4 overflow-hidden p-5 fade-up">
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet-500/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          {photo ? (
            <div className="mb-4 rounded-2xl border border-white/10 bg-white/[0.05] p-2.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="사진 크게 보기"
                  onClick={() => {
                    if (!photo) return;
                    setZoomOpen(true);
                    if (beautyMode === "original") {
                      setZoomSrc(photo);
                      return;
                    }
                    const cached =
                      zoomCacheRef.current.photo === photo
                        ? zoomCacheRef.current.outputs[beautyMode]
                        : undefined;
                    // 캐시된 고해상도 필터본이 있으면 바로, 없으면 썸네일 필터본으로 먼저 열고 고해상도로 교체
                    setZoomSrc(cached ?? thumbSrcRef.current ?? photo);
                    if (!cached) {
                      void renderBeautifiedPreview(photo, beautyMode, { maxSide: 1200, quality: 0.92 })
                        .then((out) => {
                          if (zoomCacheRef.current.photo !== photo)
                            zoomCacheRef.current = { photo, outputs: {} };
                          zoomCacheRef.current.outputs[beautyMode] = out;
                          setZoomSrc((cur) => (cur ? out : cur));
                        })
                        .catch(() => {});
                    }
                  }}
                  className={`relative h-14 w-14 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl border border-gold/45 ${
                    beautyMode === "original"
                      ? ""
                      : `beauty-frame beauty-frame-${beautyMode} ${
                          beautyMode === "sharp" ? "beauty-glow-sharp" : "beauty-glow"
                        }`
                  }`}
                >
                  <BeautyThumb photo={photo} mode={beautyMode} onSrc={handleThumbSrc} />
                </button>
                {zoomOpen && zoomSrc ? (
                  <Lightbox
                    src={zoomSrc}
                    alt="selfie"
                    onClose={() => { setZoomOpen(false); setZoomSrc(null); setZoomBusy(false); }}
                    footer={(
                      <div className="rounded-2xl border border-white/15 bg-black/65 p-2 backdrop-blur">
                        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="beauty preset">
                          {BEAUTY_PRESETS.map((preset) => {
                            const active = beautyMode === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => handleBeautyModeChange(preset.id)}
                                className={`rounded-xl border px-1 py-2 text-[11px] font-extrabold transition active:scale-[0.97] ${
                                  active
                                    ? "border-gold/80 bg-gold/25 text-gold-soft"
                                    : "border-white/15 bg-white/10 text-white/75"
                                }`}
                              >
                                {beautyLabel(preset.id, locale).chip}
                              </button>
                            );
                          })}
                        </div>
                        {zoomBusy ? (
                          <p className="mt-1.5 text-center text-[10px] font-bold text-white/65">
                            {locale === "ko" ? "필터 적용 중…" : locale === "en" ? "Applying filter…" : locale === "ja" ? "フィルター適用中…" : "正在应用滤镜…"}
                          </p>
                        ) : null}
                      </div>
                    )}
                  />
                ) : null}
                <div className="min-w-0">
                  <p className="text-[11.5px] font-extrabold text-gold-soft">
                    {beautyLabel(beautyMode, locale).chip} {beautyLabel(beautyMode, locale).name} {t("filterApplied")}
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-white/50">
                    {t("filterNote")}
                  </p>
                </div>
              </div>
              <div
                className="mt-2 grid grid-cols-4 gap-1.5"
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
                      onClick={() => handleBeautyModeChange(preset.id)}
                      className={`rounded-xl border px-1 py-1.5 text-[11px] font-extrabold transition active:scale-[0.97] ${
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
              <button
                type="button"
                disabled={selfieSaveBusy}
                onClick={() => void handleSaveSelfie()}
                className="btn-ghost mt-2.5 w-full text-[12.5px] disabled:opacity-50"
              >
                {t("savePhoto")}
              </button>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <span className="label-eyebrow">{callName}{t("reportTitle")}</span>
            <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white/55">
              {t(focusKey(result.profile.focus))} {t("interest")}
            </span>
          </div>

          <h1 className="section-title mt-3 text-[25px] leading-[1.35] text-shadow-glow">
            {result.title}
          </h1>
          <p className="mt-3 text-[13px] font-semibold leading-relaxed text-white/80">
            {result.summary.split(/(?<=[.!?。])\s+/)[0]}
          </p>

          <div className="mt-5 flex items-center gap-4">
            <ScoreRing score={result.score} size={112} label={t("scoreLabel")} />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                <p className="text-[10px] font-bold tracking-wide text-white/45">{t("animal")}</p>
                <p className="mt-0.5 text-[17px] font-black leading-snug text-white">
                  <span aria-hidden="true">{result.animal.emoji} </span>
                  {localizedAnimalName(result.animal, locale)}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-white/65">
                  {result.animal.reason}
                </p>
                {result.animal.expression ? (
                  <p className="mt-1 text-[11px] leading-relaxed text-white/55">
                    {t("expression")}: {result.animal.expression}
                  </p>
                ) : null}
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                <p className="text-[10px] font-bold tracking-wide text-white/45">{t("energy")}</p>
                <p className="mt-0.5 text-[14px] font-extrabold text-lilac">{result.energy}</p>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {result.keywords.map((keyword) => (
              <span key={keyword} className="chip">
                ✦ {keyword}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 이목구비로 보는 내 관상 — 운 카드 위, 총평 타입 결론 먼저 */}
      <FaceReadingSection result={result} />

      {/* 강력 서머리 — 금전운 / 이성·인연운 + 인연 이미지 */}
      <PowerSummary result={result} photo={photo} beautyMode={beautyMode} />

      {/* 고민상담 — 인연 이미지 바로 밑, 유료 핵심 */}
      <CounselCard key={resultIdentity(result)} result={result} />

      {saju ? (
        <section className="mt-6">
          <div className="glass p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-extrabold text-white">{t("sajuPillars")}</h2>
              <span className="text-[11px] font-semibold text-white/50">
                {saju.zodiac}{t("zodiacSuffix")} · {t("dayMaster")} {saju.dayMaster}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {pillars.map((pillar) => (
                <div
                  key={pillar.key}
                  className={`rounded-2xl border p-2.5 text-center ${
                    pillar.key === "day"
                      ? "border-gold/45 bg-gold/10"
                      : "border-white/10 bg-white/5"
                  }`}
                >
                  <p className="text-[10px] font-bold text-white/45">{t(pillar.label as never)}</p>
                  {pillar.value ? (
                    <p className="mt-1 font-serif text-[19px] font-extrabold leading-none">
                      <span className="text-gold-soft">{pillar.value.charAt(0)}</span>
                      <span className="text-white">{pillar.value.charAt(1)}</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-[13px] font-bold leading-[19px] text-white/40">{t("unknown")}</p>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-white/75">{result.sajuInsight}</p>
          </div>
        </section>
      ) : (
        <section className="mt-6">
          <div className="rounded-2xl border border-lilac/25 bg-violet-500/10 p-3.5">
            <p className="text-[11px] font-extrabold tracking-wide text-lilac">{t("coreInsight")}</p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/78">{result.sajuInsight}</p>
          </div>
        </section>
      )}

      {/* 운세 풀이 */}
      <section className="mt-8">
        <div className="star-divider">FORTUNE</div>
        <h2 className="section-title mt-4 text-center text-[20px]">
          {saju ? t("fortuneReadingSaju") : t("fortuneReading")}
        </h2>

        <div className="mt-4 grid grid-cols-5 gap-1.5">
          {orderedFortunes.map((key) => (
            <div
              key={key}
              className={`rounded-xl border px-1 py-2 text-center ${
                result.profile.focus === key
                  ? "border-gold/50 bg-gold/12"
                  : "border-white/10 bg-white/5"
              }`}
            >
              <p className="text-[14px]" aria-hidden="true">{FORTUNE_META[key].emoji}</p>
              <p className="mt-0.5 text-[9.5px] font-bold text-white/55">{t(FORTUNE_META[key].label as never)}</p>
              <p className="text-[14px] font-extrabold text-gold-soft">{result.fortunes[key].score}</p>
            </div>
          ))}
        </div>
        <article className="gold-frame mt-2.5 p-4">
          <p className="text-[11px] font-extrabold text-gold-soft">
            {FORTUNE_META[result.profile.focus].emoji} {t(FORTUNE_META[result.profile.focus].label as never)} · {result.fortunes[result.profile.focus].score}/100
          </p>
          <h3 className="mt-1.5 text-[15px] font-extrabold text-white">
            {result.fortunes[result.profile.focus].headline}
          </h3>
          <p className="mt-1 text-[12.5px] leading-relaxed text-white/72">
            {result.fortunes[result.profile.focus].advice}
          </p>
        </article>

        {/* 행운 팁 */}
        <article className="gold-frame mt-3 p-4">
          <span className="label-eyebrow">LUCKY TIP</span>
          <p className="mt-2 text-[13px] font-semibold leading-relaxed text-gold-soft">
            🍀 {result.luckyTip}
          </p>
        </article>
      </section>

      {/* 앞으로의 운세 — 타임라인 전부 무료 공개 */}
      <FortuneTimeline items={timeline} />

      {/* 공유 */}
      <section className="mt-8">
        <div className="star-divider">SHARE</div>
        <h2 className="section-title mt-4 text-center text-[20px]">{t("shareTitle")}</h2>
        <div className="glass mt-4 space-y-2.5 p-4">
          <button
            type="button"
            onClick={handleSaveCard}
            disabled={cardBusy}
            className="btn-primary"
          >
            {cardBusy ? t("makingCard") : t("saveCard")}
          </button>
          <button
            type="button"
            onClick={handleShareSiteLink}
            disabled={siteShareBusy}
            className="btn-primary"
          >
            {siteShareBusy ? t("opening") : t("shareLink")}
          </button>
          <Link href="/reading" className="btn-ghost w-full">
            {t("seeOther")}
          </Link>
        </div>
      </section>

      <p className="mt-8 text-center text-[10.5px] leading-relaxed text-white/35">
        {t("disclaimer")}
      </p>

      <SiteFooter />

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-4 py-2.5 text-[12px] font-extrabold text-[#140b26] shadow-[0_10px_30px_-8px_rgba(0,0,0,0.6)] fade-up"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}

/** 결과 페이지에서 자주 쓰는 관심 분야 라벨을 재수출 (다른 컴포넌트 편의용) */
export { FOCUS_OPTIONS };
