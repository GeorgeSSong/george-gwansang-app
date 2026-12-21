"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FortuneTimeline } from "@/components/result/FortuneTimeline";
import { PremiumLockCard } from "@/components/result/PremiumLockCard";
import { SajuQuickForm } from "@/components/result/SajuQuickForm";
import { ScoreRing } from "@/components/result/ScoreRing";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { FOCUS_OPTIONS, SITE_CONFIG, focusLabel, honorificName } from "@/config/site";
import {
  BEAUTY_PRESETS,
  beautyChipLabel,
  beautyPreset,
  defaultBeautyModeForGender,
  renderBeautifiedPreview,
  type BeautyMode,
} from "@/lib/beautify";
import { ELEMENT_HANJA, ELEMENT_ORDER } from "@/lib/elements";
import { gaEvent } from "@/lib/ga";
import {
  SHARE_KAKAO_CLIPBOARD_TEXT,
  SHARE_KAKAO_URL,
  SHARE_RECOMMEND_TEXT,
  decodeSharePayload,
  encodeSharePayload,
  copyText,
  type SharePayload,
} from "@/lib/share";
import { saveOrShareCard } from "@/lib/share-card";
import {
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
  wealth: { label: "재물운", emoji: "💰" },
  love: { label: "연애운", emoji: "💘" },
  career: { label: "직장·사업운", emoji: "🚀" },
  yearly: { label: "올해 대운", emoji: "🌟" },
  overall: { label: "총운", emoji: "✨" },
};

const FORTUNE_ORDER: FortuneKey[] = ["wealth", "love", "career", "yearly", "overall"];

export function ResultClient({ shareParam }: { shareParam: string | null }) {
  const [state, setState] = useState<ViewState>({ kind: "loading" });

  const handleResultUpdate = useCallback((result: AnalysisResult) => {
    setState({ kind: "ready", result });
  }, []);

  useEffect(() => {
    if (shareParam) {
      const payload = decodeSharePayload(shareParam);
      setState(payload ? { kind: "shared", payload } : { kind: "empty" });
      return;
    }
    const stored = loadLastResult();
    setState(stored ? { kind: "ready", result: stored } : { kind: "empty" });
  }, [shareParam]);

  if (state.kind === "loading") return <LoadingView />;
  if (state.kind === "shared") return <SharedView payload={state.payload} />;
  if (state.kind === "empty") return <EmptyView />;
  return <ReportView result={state.result} onResultUpdate={handleResultUpdate} />;
}

/* ------------------------------------------------------------------ */
/* 공통 레이아웃                                                        */
/* ------------------------------------------------------------------ */

function LoadingView() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <div className="mt-24 flex flex-col items-center text-center">
        <div
          className="h-12 w-12 animate-spin-slow rounded-full border-2 border-white/10 border-t-gold"
          aria-hidden="true"
        />
        <p className="mt-4 text-[13px] font-semibold text-white/60">
          리포트를 불러오는 중이에요…
        </p>
      </div>
      <SiteFooter />
    </div>
  );
}

function EmptyView() {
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
      <div className="glass-strong mt-14 p-6 text-center fade-up">
        <span className="text-[34px]" aria-hidden="true">
          🔮
        </span>
        <h1 className="section-title mt-3 text-[22px]">아직 불러올 리포트가 없어요</h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/60">
          관상과 사주는 서버에 저장되지 않아요. 얼굴 사진 한 장만 올리면 바로 무료로 확인할 수
          있고, 생년월일을 넣으면 사주 결합 풀이까지 더해져요.
          {SITE_CONFIG.preopen.free3m ? (
            <>
              {" "}지금은 🌟 프리오픈 감사 이벤트로 3개월(990원) 집중 운세까지 전원 무료예요.
            </>
          ) : null}
        </p>
        <Link href="/reading" className="btn-primary mt-5">
          ✦ 내 관상 무료로 보기
        </Link>
        <Link href="/reading?demo=1" className="btn-ghost mt-2.5 w-full">
          사진 없이 데모로 체험하기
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
  const callName = honorificName(payload.n);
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

      <div className="mt-8 fade-up">
        <span className="label-eyebrow">SHARED READING</span>
        <h1 className="section-title mt-2 text-[24px] leading-snug">
          {callName}의 관상 요약이
          <br />
          도착했어요 ✦
        </h1>
      </div>

      <section className="glass-strong mt-5 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-gold-soft/90">{callName}의 한 줄 관상</p>
            <h2 className="section-title mt-1.5 text-[22px] leading-snug">{payload.t}</h2>
          </div>
          <ScoreRing score={payload.s} size={96} />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="chip">🐾 동물상 · {payload.a}</span>
          <span className="chip">✦ 기운 · {payload.e}</span>
        </div>

        <p className="mt-4 text-[12px] leading-relaxed text-white/55">
          이 링크에는 공유용 요약만 담겨 있어요. 얼굴 사진과 생년월일 등 개인 정보는 포함되지
          않습니다.
        </p>
      </section>

      <section className="glass mt-4 p-5 text-center">
        <h2 className="section-title text-[18px]">나도 궁금하지 않으세요?</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/65">
          얼굴 사진 한 장만으로 이목구비 3대 포인트와 관상 운세를, 생년월일을 넣으면 사주
          결합 풀이까지 무료로 확인해 보세요.
          {SITE_CONFIG.preopen.free3m
            ? " 지금은 프리오픈 감사 이벤트로 3개월(990원) 집중 운세까지 전원 무료!"
            : ""}
        </p>
        <Link href="/reading" className="btn-primary mt-4">
          ✦ 나도 내 관상 무료로 보기
        </Link>
        <Link href="/reading?demo=1" className="btn-ghost mt-2.5 w-full">
          사진 없이 데모로 체험하기
        </Link>
      </section>

      <SiteFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 결과 화면 사진 스트립 썸네일 (선택한 프리셋으로 작게 보정)            */
/* ------------------------------------------------------------------ */

function BeautyThumb({ photo, mode }: { photo: string; mode: BeautyMode }) {
  const [src, setSrc] = useState(photo);
  const cacheRef = useRef<{ photo: string; outputs: Partial<Record<BeautyMode, string>> }>({
    photo: "",
    outputs: {},
  });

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
    <img src={src} alt={`${beautyPreset(mode).name} 보정 셀카`} className="h-full w-full object-cover" />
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
  const [toast, setToast] = useState<string | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [siteShareBusy, setSiteShareBusy] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 결과 화면 미리보기·공유 카드·사주 보완 재분석에 쓸 사진 (현재 탭에만 보관된 압축본)
  const [photo, setPhoto] = useState<string | null>(null);
  const [beautyMode, setBeautyMode] = useState<BeautyMode>("natural");
  const [sajuOpen, setSajuOpen] = useState(false);

  useEffect(() => {
    setPhoto(loadLastPhoto());
  }, []);

  // 입력 폼에서 고른 프리셋(없으면 성별 기본값)을 그대로 이어받음
  useEffect(() => {
    const saved = loadLastBeautyMode();
    setBeautyMode(saved ?? defaultBeautyModeForGender(result.profile.gender));
  }, [result.profile.gender]);

  function handleBeautyModeChange(mode: BeautyMode) {
    setBeautyMode(mode);
    saveLastBeautyMode(mode);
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

  const elementMax = useMemo(
    () => Math.max(1, ...ELEMENT_ORDER.map((k) => saju?.elements[k] ?? 0)),
    [saju],
  );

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
            ? "결과 카드 공유 준비 완료! 사이트 링크도 복사해 뒀어요"
            : "결과 카드 공유 준비 완료!",
        );
      } else if (outcome === "failed") {
        showToast("이미지를 만들지 못했어요. 다시 시도해 주세요");
      }
    } catch {
      showToast("이미지를 만들지 못했어요. 다시 시도해 주세요");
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
          showToast("카톡·친구에게 사이트 링크를 보냈어요");
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
          // 공유 시트 실패 시 클립보드 복사로 폴백
        }
      }
      const ok = await copyText(`${SHARE_RECOMMEND_TEXT}\n${SHARE_KAKAO_URL}`);
      showToast(
        ok
          ? "사이트 링크를 복사했어요! 카톡에 붙여넣어 보내보세요"
          : "복사에 실패했어요. 잠시 후 다시 시도해 주세요",
      );
    } finally {
      setSiteShareBusy(false);
    }
  }

  async function handleCopyLink() {
    if (linkBusy) return;
    setLinkBusy(true);
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : SITE_CONFIG.url;
      const url = `${origin}/result?d=${encodeSharePayload(result)}`;
      const ok = await copyText(url);
      if (ok) showToast("공유 링크를 복사했어요");
      else showToast("복사에 실패했어요. 잠시 후 다시 시도해 주세요");
    } finally {
      setLinkBusy(false);
    }
  }

  function handleQuickUpdated(next: AnalysisResult) {
    onResultUpdate(next);
    setSajuOpen(false);
    showToast("사주 결합 풀이로 리포트를 새로 만들었어요 ✨");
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

  const pillars: Array<{ key: string; label: string; value: string | null; sub: string }> = saju
    ? [
        { key: "year", label: "년주", value: saju.pillars.year, sub: "타고난 뿌리" },
        { key: "month", label: "월주", value: saju.pillars.month, sub: "성장의 환경" },
        { key: "day", label: "일주", value: saju.pillars.day, sub: "나 자신 · 배우자" },
        { key: "hour", label: "시주", value: saju.pillars.hour, sub: "후반 운 · 자식" },
      ]
    : [];

  const calendarText =
    result.profile.calendarType === "lunar" ? "음력 입력" : "양력 입력";

  return (
    <div className="app-shell">
      <SiteHeader
        right={
          <Link
            href="/reading"
            className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/75"
          >
            다시 보기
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
            ✨ 이름·생년월일 등 개인 사주 정보를 입력하시면 훨씬 더 정확한 맞춤 풀이를 받아보실
            수 있어요
          </p>
          <button
            type="button"
            onClick={() => setSajuOpen((v) => !v)}
            aria-expanded={sajuOpen}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-linear-to-r from-gold-soft to-gold px-4 py-2.5 text-[12.5px] font-extrabold text-[#1a1025] shadow-[0_8px_24px_-10px_rgba(242,198,109,0.9)] transition active:scale-[0.98]"
          >
            {sajuOpen ? "접기 ▲" : "🪐 사주 정보 바로 입력하기"}
          </button>
          {sajuOpen ? (
            canQuickReanalyze ? (
              <SajuQuickForm result={result} photoDataUrl={photo} onUpdated={handleQuickUpdated} />
            ) : (
              <div className="mt-3 rounded-xl border border-white/12 bg-white/[0.05] px-3.5 py-3 text-[11.5px] leading-relaxed text-white/70">
                업로드한 사진 정보가 유실되어 바로 재분석할 수 없어요. 번거롭지만 사진을 다시
                올려 주세요.
                <Link href="/reading" className="btn-ghost mt-2.5 w-full text-[12.5px]">
                  📷 사진 다시 올리고 분석하기
                </Link>
              </div>
            )
          ) : null}
        </section>
      ) : null}

      {demo ? (
        <div className="mt-4 rounded-2xl border border-gold/35 bg-gold/10 px-4 py-3 text-[11.5px] leading-relaxed text-gold-soft">
          <strong className="font-extrabold">데모 모드</strong> · {result.meta.notice ?? SITE_CONFIG.demo.notice}
        </div>
      ) : null}

      {/* 🌟 프리오픈 감사 이벤트 — 결제 오픈 전까지 3개월(990원) 운세 전원 무료 */}
      {SITE_CONFIG.preopen.free3m ? (
        <div className="mt-4 rounded-2xl border border-gold/45 bg-linear-to-r from-gold/15 via-violet-500/10 to-gold/10 px-4 py-3 fade-up">
          <p className="text-[12px] font-extrabold leading-relaxed text-gold-soft">
            {SITE_CONFIG.preopen.banner}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-white/65">
            {SITE_CONFIG.preopen.notice}
          </p>
        </div>
      ) : null}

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
                <div
                  className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-gold/45 ${
                    beautyMode === "original"
                      ? ""
                      : `beauty-frame beauty-frame-${beautyMode} ${
                          beautyMode === "sharp" ? "beauty-glow-sharp" : "beauty-glow"
                        }`
                  }`}
                >
                  <BeautyThumb photo={photo} mode={beautyMode} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11.5px] font-extrabold text-gold-soft">
                    {beautyChipLabel(beautyMode)} {beautyPreset(beautyMode).name} 필터 적용
                  </p>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-white/50">
                    화면과 결과 카드에서만 보정했어요. AI 분석에는 보정 전 원본(압축본)이 쓰이고,
                    사진은 서버에 저장되지 않아요.
                  </p>
                </div>
              </div>
              <div
                className="mt-2 grid grid-cols-4 gap-1.5"
                role="group"
                aria-label="결과 사진 뷰티 프리셋 선택"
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
                      {preset.chip}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <span className="label-eyebrow">{callName}의 관상 리포트</span>
            <span className="rounded-full border border-white/12 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-white/55">
              {focusLabel(result.profile.focus)} 관심
            </span>
          </div>

          <h1 className="section-title mt-3 text-[25px] leading-[1.35] text-shadow-glow">
            {result.title}
          </h1>
          <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-white/75">
            {result.summary}
          </p>

          <div className="mt-5 flex items-center gap-4">
            <ScoreRing score={result.score} size={112} label="관상 조화 지수" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                <p className="text-[10px] font-bold tracking-wide text-white/45">동물상</p>
                <p className="mt-0.5 text-[14px] font-extrabold text-white">
                  <span aria-hidden="true">{result.animal.emoji} </span>
                  {result.animal.name}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                <p className="text-[10px] font-bold tracking-wide text-white/45">타고난 기운</p>
                <p className="mt-0.5 text-[14px] font-extrabold text-lilac">{result.energy}</p>
              </div>
            </div>
          </div>
          <p className="mt-4 text-[11.5px] leading-relaxed text-white/50">
            {result.animal.reason}
          </p>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {result.keywords.map((keyword) => (
              <span key={keyword} className="chip">
                ✦ {keyword}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 이목구비 3대 포인트 */}
      <section className="mt-8">
        <div className="star-divider">FACE READING</div>
        <h2 className="section-title mt-4 text-center text-[20px]">
          이목구비 3대 포인트
        </h2>
        <div className="mt-4 space-y-2.5">
          {result.features.map((feature, index) => (
            <article key={feature.part} className="glass p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-lilac/20 text-[11px] font-extrabold text-lilac">
                  {index + 1}
                </span>
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10.5px] font-bold text-white/65">
                  {feature.label}
                </span>
              </div>
              <h3 className="mt-2.5 text-[15px] font-extrabold text-white">
                {feature.headline}
              </h3>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/68">
                {feature.description}
              </p>
            </article>
          ))}
        </div>

        {/* 삼정 균형 */}
        <article className="glass mt-3 p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-extrabold text-white">삼정(三停) 균형</h3>
            <span className="text-[10px] text-white/40">상정 · 중정 · 하정</span>
          </div>
          <div className="mt-3 space-y-2.5">
            {(
              [
                { key: "upper", label: "상정", desc: "이마 ~ 눈썹 · 초년운", value: result.threeZones.upper },
                { key: "middle", label: "중정", desc: "눈 ~ 코끝 · 중년운", value: result.threeZones.middle },
                { key: "lower", label: "하정", desc: "코끝 ~ 턱 · 말년운", value: result.threeZones.lower },
              ] as const
            ).map((zone) => (
              <div key={zone.key}>
                <div className="flex items-baseline justify-between text-[11.5px]">
                  <span className="font-bold text-white/80">
                    {zone.label}{" "}
                    <span className="font-medium text-white/40">{zone.desc}</span>
                  </span>
                  <span className="font-extrabold text-gold-soft">{zone.value}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-linear-to-r from-lilac to-gold"
                    style={{ width: `${Math.max(0, Math.min(100, zone.value))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-white/60">
            {result.threeZones.comment}
          </p>
        </article>
      </section>

      {/* 사주 요약 — 생년월일을 입력한 경우 / 사진만으로 본 경우 안내로 대체 */}
      {saju ? (
        <section className="mt-8">
          <div className="star-divider">SAJU</div>
          <h2 className="section-title mt-4 text-center text-[20px]">
            사주 팔자 한눈에 보기
          </h2>

          <div className="glass-strong mt-4 p-4">
            <div className="grid grid-cols-4 gap-2">
              {pillars.map((pillar) => (
                <div
                  key={pillar.key}
                  className={`rounded-2xl border p-2.5 text-center ${
                    pillar.key === "day"
                      ? "border-gold/45 bg-gold/10"
                      : "border-white/10 bg-white/5"
                  }`}
                >
                  <p className="text-[10px] font-bold tracking-wide text-white/45">{pillar.label}</p>
                  {pillar.value ? (
                    <p className="mt-1 font-serif text-[19px] font-extrabold leading-none tracking-tight">
                      <span className="text-gold-soft">{pillar.value.charAt(0)}</span>
                      <span className="text-white">{pillar.value.charAt(1)}</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-[13px] font-bold leading-[19px] text-white/40">모름</p>
                  )}
                  <p className="mt-1.5 text-[9px] leading-tight text-white/35">{pillar.sub}</p>
                </div>
              ))}
            </div>

            <dl className="mt-4 space-y-1.5 rounded-2xl border border-white/8 bg-white/[0.03] p-3 text-[11.5px]">
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-white/45">일간(나의 중심)</dt>
                <dd className="text-right font-bold text-white">{saju.dayMaster}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-white/45">생년월일</dt>
                <dd className="text-right font-semibold text-white/80">
                  {calendarText} {result.profile.birthDate} → 양력 {saju.solarDate}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-white/45">음력 환산</dt>
                <dd className="text-right font-semibold text-white/80">{saju.lunarDate}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-white/45">띠 · 나이</dt>
                <dd className="text-right font-semibold text-white/80">
                  {saju.zodiac}띠 · 만 {saju.age}세
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-white/45">올해</dt>
                <dd className="text-right font-semibold text-white/80">
                  {saju.thisYear.label}
                </dd>
              </div>
            </dl>

            {/* 오행 분포 */}
            <div className="mt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-extrabold text-white">오행 분포</h3>
                <span className="text-[10px] text-white/40">사진이 아닌 사주 기준</span>
              </div>
              <div className="mt-2.5 grid grid-cols-5 gap-1.5">
                {ELEMENT_ORDER.map((key) => {
                  const count = saju.elements[key];
                  const heightPct = Math.round((count / elementMax) * 100);
                  return (
                    <div key={key} className="flex flex-col items-center gap-1">
                      <span className="text-[11px] font-extrabold text-white/80">{count}</span>
                      <div className="flex h-14 w-full items-end overflow-hidden rounded-lg bg-white/5">
                        <div
                          className="w-full rounded-lg bg-linear-to-t from-violet-500/70 to-gold/90"
                          style={{ height: `${count === 0 ? 4 : Math.max(12, heightPct)}%` }}
                        />
                      </div>
                      <span className="text-[10.5px] font-bold text-white/55">
                        {ELEMENT_HANJA[key]}
                        <span className="ml-0.5 text-white/35">{["목", "화", "토", "금", "수"][ELEMENT_ORDER.indexOf(key)]}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-white/50">
                가장 강한 기운은 <strong className="text-gold-soft">{saju.dominantElement}</strong>
                {saju.lackingElements.length > 0
                  ? `, 상대적으로 옅은 기운은 ${saju.lackingElements.join("·")}이에요.`
                  : " — 다섯 기운이 고르게 자리했어요."}
              </p>
            </div>

            <div className="mt-4 rounded-2xl border border-lilac/25 bg-violet-500/10 p-3.5">
              <p className="text-[11px] font-extrabold tracking-wide text-lilac">사주 × 관상 인사이트</p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/78">
                {result.sajuInsight}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className="mt-8">
          <div className="star-divider">SAJU</div>
          <h2 className="section-title mt-4 text-center text-[20px]">사주 결합 풀이</h2>
          <div className="glass-strong mt-4 p-4 text-center">
            <span className="text-[26px]" aria-hidden="true">
              🪐
            </span>
            <p className="mt-2 text-[13.5px] font-extrabold text-gold-soft">
              생년월일을 입력하면 사주 결합 풀이가 추가돼요
            </p>
            <p className="mt-1.5 text-[12px] leading-relaxed text-white/60">
              지금 보신 관상 풀이에 사주 팔자·오행 분포·올해 대운까지 엮어 한층 더 정밀한
              리포트를 받아보세요. 방금 올린 사진 그대로 바로 다시 풀 수 있어요.
            </p>
            <button type="button" className="btn-ghost mt-3 w-full" onClick={openSajuForm}>
              🪐 사주 정보 바로 입력하기
            </button>
          </div>
          <div className="mt-3 rounded-2xl border border-lilac/25 bg-violet-500/10 p-3.5">
            <p className="text-[11px] font-extrabold tracking-wide text-lilac">관상 핵심 인사이트</p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/78">
              {result.sajuInsight}
            </p>
          </div>
        </section>
      )}

      {/* 운세 풀이 */}
      <section className="mt-8">
        <div className="star-divider">FORTUNE</div>
        <h2 className="section-title mt-4 text-center text-[20px]">
          {saju ? "관상 × 사주 운세 풀이" : "관상 운세 풀이"}
        </h2>

        <div className="mt-4 space-y-2.5">
          {orderedFortunes.map((key) => {
            const item = result.fortunes[key];
            const meta = FORTUNE_META[key];
            const isFocus = result.profile.focus === key;
            return (
              <article
                key={key}
                className={isFocus ? "gold-frame p-4" : "glass p-4"}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[15px]" aria-hidden="true">
                      {meta.emoji}
                    </span>
                    <h3 className="text-[13.5px] font-extrabold text-white">
                      {meta.label}
                      {key === "yearly" ? ` · ${saju ? saju.thisYear.label : "올해"}` : ""}
                    </h3>
                    {isFocus ? (
                      <span className="rounded-full border border-gold/50 bg-gold/15 px-2 py-0.5 text-[9.5px] font-extrabold text-gold-soft">
                        관심 분야
                      </span>
                    ) : null}
                  </div>
                  <span className="text-[20px] font-extrabold leading-none text-gold-soft">
                    {item.score}
                    <span className="text-[10px] font-bold text-white/40"> /100</span>
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-linear-to-r from-lilac to-gold"
                    style={{ width: `${Math.max(0, Math.min(100, item.score))}%` }}
                  />
                </div>
                <p className="mt-2.5 text-[13.5px] font-extrabold text-white">{item.headline}</p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-white/68">{item.advice}</p>
              </article>
            );
          })}
        </div>

        {/* 행운 팁 */}
        <article className="gold-frame mt-3 p-4">
          <span className="label-eyebrow">LUCKY TIP</span>
          <p className="mt-2 text-[13px] font-semibold leading-relaxed text-gold-soft">
            🍀 {result.luckyTip}
          </p>
        </article>
      </section>

      {/* 앞으로의 운세 타임라인 (1개월 무료 · 🌟 프리오픈 감사 이벤트 3개월 무료 · 6개월/1년/3·5년 유료 잠금) */}
      <FortuneTimeline items={timeline} />

      {/* 유료 리포트 안내 카드 */}
      <div className="mt-8">
        <PremiumLockCard />
      </div>

      {/* 공유 */}
      <section className="mt-8">
        <div className="star-divider">SHARE</div>
        <h2 className="section-title mt-4 text-center text-[20px]">친구에게 공유하기</h2>
        <div className="glass mt-4 space-y-2.5 p-4">
          <button
            type="button"
            onClick={handleSaveCard}
            disabled={cardBusy}
            className="btn-primary"
          >
            {cardBusy ? "카드 만드는 중…" : "📸 결과 카드 저장 · 공유"}
          </button>
          <button
            type="button"
            onClick={handleShareSiteLink}
            disabled={siteShareBusy}
            className="btn-primary"
          >
            {siteShareBusy ? "여는 중…" : "🔗 카톡·친구에게 사이트 링크 보내기"}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleCopyLink}
              disabled={linkBusy}
              className="btn-ghost"
            >
              🔗 링크 복사
            </button>
            {SITE_CONFIG.contact.kakaoChannelUrl ? (
              <a
                href={SITE_CONFIG.contact.kakaoChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost"
              >
                💬 카카오톡 1:1 문의
              </a>
            ) : (
              <span
                className="btn-ghost cursor-default opacity-50"
                aria-disabled="true"
                title="카카오톡 채널 준비 중"
              >
                💬 채널 준비 중
              </span>
            )}
          </div>
          <Link href="/reading" className="btn-ghost w-full">
            🔮 다른 사람 관상도 보기
          </Link>
          <p className="pt-1 text-center text-[10.5px] leading-relaxed text-white/40">
            링크에는 한 줄 관상·점수·동물상·기운 요약만 담기며, 사진과 생년월일은 포함되지
            않아요. 결과 카드는 선택한 뷰티 필터({beautyChipLabel(beautyMode)})가 적용된 사진과
            하단 QR코드가 함께 들어가고, 사이트 링크도 클립보드에 복사돼요.
          </p>
        </div>
      </section>

      <p className="mt-8 text-center text-[10.5px] leading-relaxed text-white/35">
        {SITE_CONFIG.legal.disclaimer}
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
