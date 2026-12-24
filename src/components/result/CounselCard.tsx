"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { SITE_CONFIG } from "@/config/site";
import {
  COUNSEL_EVENT,
  COUNSEL_PACKS,
  counselPackById,
  consumeCounselCredit,
  counselCreditsLeft,
  grantExtraCounselCredit,
  type CounselPackId,
  type CounselReply,
} from "@/lib/counsel";
import { gaEvent } from "@/lib/ga";
import {
  PURCHASE_EVENT,
  PAYMENT_METHOD_LABELS,
  availablePaymentMethods,
  buildCounselRedirectUrl,
  getPortOneClientConfig,
  requestGenericPayment,
  type PaymentMethodId,
} from "@/lib/payment";
import { storedLocale, useLocale } from "@/lib/i18n";
import type { AnalysisResult } from "@/lib/types";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives?: number;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult:
    | ((event: {
        resultIndex?: number;
        results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
      }) => void)
    | null;
  onend: (() => void) | null;
  onerror: ((event?: { error?: string }) => void) | null;
  onstart: (() => void) | null;
}


function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === "function" ? (ctor as new () => SpeechRecognitionLike) : null;
}

/**
 * 고민 털어놓기 상담 — 결과 화면 Paywall 아래.
 * 1년 결제 1회 / 3년 결제 3회 포함, 추가는 1회 2,900원 / 3회권 5,900원.
 * 입력은 텍스트·음성(마이크), 답변은 텍스트 기본 + 음성으로 듣기(TTS).
 */
export function CounselCard({ result }: { result: AnalysisResult }) {
  const { t, locale } = useLocale();
  const [credits, setCredits] = useState(0);
  const [worry, setWorry] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<CounselReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceTimersRef = useRef<number[]>([]);
  const voiceSessionRef = useRef(0);
  const voiceBaseRef = useRef("");
  /** 사용자가 멈추기를 누르기 전까지는 iOS가 인식을 끊어도 자동 재시작한다. */
  const voiceWantRef = useRef(false);
  const voiceSupported = useMemo(() => speechRecognitionCtor() !== null, []);
  const ttsSupported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    const sync = () => setCredits(counselCreditsLeft());
    sync();
    window.addEventListener(COUNSEL_EVENT, sync);
    window.addEventListener(PURCHASE_EVENT, sync);
    window.addEventListener("storage", sync);
    const onHidden = () => {
      if (document.visibilityState === "hidden") stopListening();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onHidden);
    return () => {
      window.removeEventListener(COUNSEL_EVENT, sync);
      window.removeEventListener(PURCHASE_EVENT, sync);
      window.removeEventListener("storage", sync);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onHidden);
      stopListening();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * 음성 인식 강제 정리. UI 상태 초기화가 항상 먼저다 —
   * iOS에서 stop()/abort()가 걸리거나 던져도 화면이 "듣는 중"에 고착되면 안 된다.
   */
  function stopListening() {
    voiceWantRef.current = false;
    voiceSessionRef.current += 1;
    voiceTimersRef.current.forEach((id) => window.clearTimeout(id));
    voiceTimersRef.current = [];
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    setListening(false);
    if (!rec) return;
    rec.onresult = null;
    rec.onend = null;
    rec.onerror = null;
    rec.onstart = null;
    try {
      if (rec.abort) rec.abort();
      else rec.stop();
    } catch {
      // 이미 종료된 객체 — 무시
    }
  }

  function toggleListening() {
    if (listening || recognitionRef.current || voiceWantRef.current) {
      stopListening();
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) {
      setError(t("voiceUnsupported"));
      return;
    }
    const session = ++voiceSessionRef.current;
    const isCurrent = () => voiceSessionRef.current === session && voiceWantRef.current;
    voiceWantRef.current = true;
    voiceBaseRef.current = worry.trim();
    setError(null);
    setListening(true);

    // 자동 종료 없음: 사용자가 멈추기를 누를 때만 종료한다.
    const startRecognition = () => {
      if (!isCurrent()) return;
      const rec = new Ctor();
      rec.lang = locale === "en" ? "en-US" : locale === "ja" ? "ja-JP" : locale === "zh" ? "zh-CN" : "ko-KR";
      rec.interimResults = true;
      // iOS는 continuous를 무시하고 문장 단위로 끊는 경우가 많아, 아래 onend 자동 재시작이 본체다.
      rec.continuous = true;
      if ("maxAlternatives" in rec) rec.maxAlternatives = 1;
      let processedFinals = 0;
      rec.onresult = (event) => {
        if (!isCurrent()) return;
        let finalText = "";
        let interimText = "";
        let finalCount = 0;
        for (let i = 0; i < event.results.length; i += 1) {
          const alt = event.results[i]?.[0]?.transcript ?? "";
          if (event.results[i]?.isFinal) {
            if (finalCount >= processedFinals) finalText += alt;
            finalCount += 1;
          } else interimText += alt;
        }
        processedFinals = finalCount;
        // 최종 결과는 확정 텍스트에 누적하고, 인식은 계속 이어간다 (여기서 멈추면 말하는 중에 꺼진다).
        if (finalText.trim()) {
          const base = voiceBaseRef.current;
          voiceBaseRef.current = (base ? `${base} ${finalText.trim()}` : finalText.trim()).slice(0, 500);
        }
        const shown = [voiceBaseRef.current, interimText.trim()].filter(Boolean).join(" ").slice(0, 500);
        if (shown) setWorry(shown);
      };
      const restart = () => {
        if (!isCurrent()) return;
        if (recognitionRef.current === rec) recognitionRef.current = null;
        rec.onresult = null;
        rec.onend = null;
        rec.onerror = null;
        rec.onstart = null;
        voiceTimersRef.current[2] = window.setTimeout(startRecognition, 300);
      };
      rec.onend = restart;
      rec.onerror = (event) => {
        if (!isCurrent()) return;
        const code = event?.error ?? "";
        // 무음/일시 중단은 오류가 아니다 — 사용자가 멈추기 전까지 다시 듣는다.
        if (code === "no-speech" || code === "aborted") {
          restart();
          return;
        }
        stopListening();
        setError(t("errVoice"));
      };
      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        // 이미 시작된 객체 등 — 잠시 뒤 새 객체로 재시도
        restart();
      }
    };
    startRecognition();
  }

  function toggleSpeak() {
    if (!reply || !ttsSupported) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = `${reply.empathy} ${reply.basis} ${reply.caution} ${reply.hope}`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale === "en" ? "en-US" : locale === "ja" ? "ja-JP" : locale === "zh" ? "zh-CN" : "ko-KR";
    utterance.rate = 1;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
    gaEvent("counsel_tts_play", {});
  }

  async function submit() {
    const text = worry.trim();
    if (busy) return;
    if (text.length < 2) {
      setError(t("errWorry"));
      return;
    }
    if (credits <= 0) {
      setPayOpen(true);
      return;
    }
    setBusy(true);
    setError(null);
    gaEvent("counsel_submit", {});
    try {
      const res = await fetch("/api/counsel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worry: text,
          locale: storedLocale(),
          context: {
            name: result.profile.name,
            animal: result.animal.displayName ?? result.animal.name,
            energy: result.energy,
            keywords: result.keywords,
            fortunes: Object.fromEntries(
              Object.entries(result.fortunes).map(([k, v]) => [
                k,
                { score: v.score, headline: v.headline },
              ]),
            ),
            sajuInsight: result.sajuInsight,
            luckyTip: result.luckyTip,
            saju: result.saju
              ? {
                  zodiac: result.saju.zodiac,
                  dayMaster: result.saju.dayMaster,
                  dominantElement: result.saju.dominantElement,
                  lackingElements: result.saju.lackingElements,
                  thisYearLabel: result.saju.thisYear.label,
                }
              : null,
            demo: result.meta.mode === "demo",
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reply?: CounselReply;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        setError(data.error ?? t("errCounsel"));
        return;
      }
      setReply(data.reply);
      setCredits(consumeCounselCredit());
      setWorry("");
    } catch {
      setError(t("errCounsel"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="glass mt-3 p-5" aria-label={t("counselPayTitle")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="label-eyebrow">COUNSEL</span>
          <h2 className="section-title mt-1.5 text-[19px] leading-snug">
            {t("counselTitle")}
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-white/60">
            {t("counselDesc")}
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-gold/45 bg-gold/12 px-2.5 py-1 text-[11px] font-extrabold text-gold-soft">
          {t("counselCredits")}{credits}{t("times")}
        </span>
      </div>

      {reply ? (
        <div className="mt-4 space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <p className="text-[13px] font-semibold leading-relaxed text-white/90">{reply.empathy}</p>
          <p className="text-[12.5px] leading-relaxed text-white/75">{reply.basis}</p>
          <p className="text-[12.5px] leading-relaxed text-gold-soft">⚠️ {reply.caution}</p>
          <p className="text-[12.5px] font-semibold leading-relaxed text-mint">{reply.hope}</p>
          {ttsSupported ? (
            <button type="button" onClick={toggleSpeak} className="btn-ghost w-full text-[12.5px]">
              {speaking ? t("stopVoice") : t("listenVoice")}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4">
        <label htmlFor="counsel-worry" className="sr-only">고민 입력</label>
        <textarea
          id="counsel-worry"
          value={worry}
          onChange={(e) => setWorry(e.target.value.slice(0, 500))}
          rows={2}
          placeholder={t("worryPlaceholder")}
          className="w-full resize-none rounded-2xl border border-white/12 bg-white/[0.05] px-3.5 py-3 text-[13px] leading-relaxed text-white placeholder:text-white/35 focus:border-gold/60 focus:outline-none"
        />
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={toggleListening}
            aria-pressed={listening}
            className={`flex-1 rounded-2xl border px-3 py-3 text-[12.5px] font-extrabold transition active:scale-[0.98] ${
              listening
                ? "border-rose-400/60 bg-rose-500/15 text-rose-100"
                : "border-white/12 bg-white/5 text-white/75"
            }`}
          >
            {listening ? t("listening") : t("speakVoice")}
          </button>
          {credits > 0 ? (
            <button type="button" onClick={submit} disabled={busy} className="btn-primary flex-[1.4]">
              {busy ? t("reading") : t("getCounsel")}
            </button>
          ) : (
            <button type="button" onClick={() => setPayOpen(true)} className="btn-primary flex-[1.4]">
              {t("addCounsel")}
            </button>
          )}
        </div>
        {!voiceSupported ? (
          <p className="mt-1.5 text-[10.5px] text-white/40">
            {t("voiceUnsupported")}
          </p>
        ) : null}
        {credits <= 0 ? (
          <p className="mt-2 text-center text-[11px] leading-relaxed text-white/50">
            {t("counselNote")}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-[11.5px] text-rose-100">
            {error}
          </p>
        ) : null}
        <p className="mt-3 text-[10px] leading-relaxed text-white/35">
          {t("counselDisclaimer")}
        </p>
      </div>

      {payOpen ? (
        <CounselPayModal
          onClose={() => setPayOpen(false)}
          onPaid={() => {
            setPayOpen(false);
            setCredits(counselCreditsLeft());
          }}
        />
      ) : null}
    </section>
  );
}

function CounselPayModal({ onClose, onPaid }: { onClose: () => void; onPaid: () => void }) {
  const { t, locale } = useLocale();
  const config = useMemo(() => getPortOneClientConfig(), []);
  const methods = useMemo(() => availablePaymentMethods(config), [config]);
  const [busyMethod, setBusyMethod] = useState<PaymentMethodId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [packId, setPackId] = useState<CounselPackId>("triple");
  const pack = counselPackById(packId);

  async function handlePay(method: PaymentMethodId) {
    if (busyMethod) return;
    setBusyMethod(method);
    setError(null);
    gaEvent("counsel_payment_request", { method, pack: pack.id, amount: pack.price });
    const result = await requestGenericPayment({
      productKey: `counsel-${pack.id}`,
      orderName: pack.orderName,
      amount: pack.price,
      method,
      redirectUrl: buildCounselRedirectUrl(window.location.origin, method, pack.id),
    });
    if (!result.success) {
      setError(result.message ?? t("payCancelled"));
      setBusyMethod(null);
      return;
    }
    if (result.redirected) return; // 모바일: /payment/redirect 에서 적립
    grantExtraCounselCredit(result.paymentId ?? "", pack.credits);
    gaEvent("counsel_purchase", { method, pack: pack.id, amount: pack.price, currency: "KRW" });
    onPaid();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 px-4 pb-4 backdrop-blur-sm sm:items-center sm:pb-0"
      role="dialog"
      aria-modal="true"
      aria-label={t("counselPayTitle")}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-strong w-full max-w-md p-5 fade-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="label-eyebrow">COUNSEL</span>
            <h3 className="section-title mt-1.5 text-[19px]">{t("counselPayTitle")}</h3>
            <p className="mt-1 text-[11px] font-bold text-gold-soft/90">
              {t("counselPayDesc")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70"
          >
            ✕
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="counsel pack">
          {COUNSEL_PACKS.map((option) => {
            const active = packId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPackId(option.id)}
                className={`rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                  active ? "border-gold/70 bg-gold/15" : "border-white/12 bg-white/5"
                }`}
              >
                <p className="text-[12px] font-extrabold text-white">
                  {option.id === "single" ? (locale==="en"?"1 session":locale==="ja"?"相談1回":locale==="zh"?"咨询1次":"상담 1회") : (locale==="en"?"3-session pass":locale==="ja"?"相談3回券":locale==="zh"?"咨询3次券":"상담 3회권")}
                  {option.id === "triple" ? (
                    <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[9px] font-extrabold text-[#1a1025]">
                      {t("recommended")}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-[16px] font-extrabold text-gold-soft">{option.priceLabel}</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/50">{option.id === "single" ? (locale==="en"?"A deep read of one worry":locale==="ja"?"悩み一つを深く読みます":locale==="zh"?"深入解读一个烦恼":"고민 하나를 깊게 읽어드려요") : (locale==="en"?"About 1,967 KRW each · whenever worries come":locale==="ja"?"1回約1,967ウォン・悩みのたびに":locale==="zh"?"每次约1,967韩元·有烦恼时随时用":"1회당 약 1,967원 · 고민이 생길 때마다")}</p>
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-white/60">
          {t("counselPayBody")}
          {config?.testMode ? t("testModeNote") : ""}
        </p>
        {error ? (
          <p role="alert" className="mt-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-3.5 py-3 text-[11.5px] text-rose-100">
            {error}
          </p>
        ) : null}
        <div className="mt-4 space-y-2">
          {methods.includes("kakaopay") ? (
            <button
              type="button"
              onClick={() => handlePay("kakaopay")}
              disabled={busyMethod !== null}
              className="flex w-full items-center justify-center rounded-2xl bg-[#FEE500] px-4 py-3.5 text-[13.5px] font-extrabold text-[#191600] transition active:scale-[0.98] disabled:opacity-60"
            >
              {busyMethod === "kakaopay" ? t("openingKakao") : `💛 ${PAYMENT_METHOD_LABELS.kakaopay} ${t("payWith")} · ${pack.priceLabel}`}
            </button>
          ) : null}
          {methods.includes("tosspay") ? (
            <button
              type="button"
              onClick={() => handlePay("tosspay")}
              disabled={busyMethod !== null}
              className="flex w-full items-center justify-center rounded-2xl bg-[#3182F6] px-4 py-3.5 text-[13.5px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-60"
            >
              {busyMethod === "tosspay" ? t("openingToss") : `💙 ${PAYMENT_METHOD_LABELS.tosspay} ${t("payWith")} · ${pack.priceLabel}`}
            </button>
          ) : null}
          {methods.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-[12px] text-white/60">
              {t("errPayMethod")}
            </p>
          ) : null}
        </div>
        <p className="mt-3 text-center text-[10.5px] leading-relaxed text-white/45">
          {t("agreePrefix")}
          <Link href={SITE_CONFIG.links.terms} className="underline decoration-white/30 underline-offset-2">
            {t("terms")}
          </Link>{" "}
          {t("andWord")}
          <Link href={SITE_CONFIG.links.refund} className="underline decoration-white/30 underline-offset-2">
            {t("refundFull")}
          </Link>
          {t("agreeSuffix")}
        </p>
        <button type="button" onClick={onClose} className="btn-ghost mt-3 w-full">{t("close")}</button>
      </div>
    </div>
  );
}
