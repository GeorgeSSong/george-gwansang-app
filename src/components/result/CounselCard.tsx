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
import { storedLocale } from "@/lib/i18n";
import type { AnalysisResult } from "@/lib/types";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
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
  const [credits, setCredits] = useState(0);
  const [worry, setWorry] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<CounselReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceSupported = useMemo(() => speechRecognitionCtor() !== null, []);
  const ttsSupported = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    const sync = () => setCredits(counselCreditsLeft());
    sync();
    window.addEventListener(COUNSEL_EVENT, sync);
    window.addEventListener(PURCHASE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(COUNSEL_EVENT, sync);
      window.removeEventListener(PURCHASE_EVENT, sync);
      window.removeEventListener("storage", sync);
      recognitionRef.current?.stop();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  function toggleListening() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) {
      setError("이 브라우저는 음성 입력을 지원하지 않아요. 텍스트로 적어 주세요.");
      return;
    }
    const rec = new Ctor();
    rec.lang = "ko-KR";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript?.trim();
      if (text) setWorry((prev) => (prev ? `${prev} ${text}` : text).slice(0, 500));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setError("음성을 듣지 못했어요. 다시 눌러 말하거나 텍스트로 적어 주세요.");
    };
    recognitionRef.current = rec;
    setError(null);
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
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
    utterance.lang = "ko-KR";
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
      setError("고민을 한 줄만 적어 주세요.");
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
        setError(data.error ?? "상담에 실패했어요. 잠시 후 다시 시도해 주세요.");
        return;
      }
      setReply(data.reply);
      setCredits(consumeCounselCredit());
      setWorry("");
    } catch {
      setError("상담에 실패했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="glass mt-3 p-5" aria-label="고민 털어놓기 상담">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="label-eyebrow">COUNSEL</span>
          <h2 className="section-title mt-1.5 text-[19px] leading-snug">
            고민, 한 줄만 털어놓아 보세요 💬
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-white/60">
            사주 흐름으로 읽어드려요. 1년 리포트 1회 · 3년 리포트 3회 포함
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-gold/45 bg-gold/12 px-2.5 py-1 text-[11px] font-extrabold text-gold-soft">
          상담권 {credits}회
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
              {speaking ? "⏹ 음성 멈추기" : "🔊 음성으로 듣기"}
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
          placeholder="예: 빚이 많고 어떻게 다 갚을지 막막해요"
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
            {listening ? "🔴 듣는 중… 눌러서 멈추기" : "🎙 음성으로 말하기"}
          </button>
          {credits > 0 ? (
            <button type="button" onClick={submit} disabled={busy} className="btn-primary flex-[1.4]">
              {busy ? "읽는 중…" : "상담 받기"}
            </button>
          ) : (
            <button type="button" onClick={() => setPayOpen(true)} className="btn-primary flex-[1.4]">
              상담 추가하기 · 2,900원부터
            </button>
          )}
        </div>
        {!voiceSupported ? (
          <p className="mt-1.5 text-[10.5px] text-white/40">
            이 브라우저는 음성 입력을 지원하지 않아요. 텍스트로 적어 주세요.
          </p>
        ) : null}
        {credits <= 0 ? (
          <p className="mt-2 text-center text-[11px] leading-relaxed text-white/50">
            1년·3년 리포트를 결제하면 상담권이 함께 들어 있어요. 상담만 따로도 1회 2,900원 · 3회권 5,900원에 받을 수 있어요.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-[11.5px] text-rose-100">
            {error}
          </p>
        ) : null}
        <p className="mt-3 text-[10px] leading-relaxed text-white/35">
          상담 내용은 자기 이해를 위한 참고·오락용이며, 의료·법률·투자 등 전문 판단을 대신하지
          않아요.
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
      setError(result.message ?? "결제가 취소되었습니다.");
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
      aria-label="고민 상담 결제"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-strong w-full max-w-md p-5 fade-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="label-eyebrow">COUNSEL</span>
            <h3 className="section-title mt-1.5 text-[19px]">고민 털어놓기 상담</h3>
            <p className="mt-1 text-[11px] font-bold text-gold-soft/90">
              결제 즉시 상담권 제공 · 디지털 콘텐츠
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
        <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label="상담권 선택">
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
                  {option.name}
                  {option.id === "triple" ? (
                    <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[9px] font-extrabold text-[#1a1025]">
                      추천
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-[16px] font-extrabold text-gold-soft">{option.priceLabel}</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/50">{option.note}</p>
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-white/60">
          고민 하나를 사주 흐름으로 읽어 공감·근거·조심할 점·희망 메시지로 답해드려요.
          {config?.testMode ? " 테스트 결제 모드라 실제 금액은 청구되지 않아요." : ""}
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
              {busyMethod === "kakaopay" ? "카카오페이 결제창 여는 중…" : `💛 ${PAYMENT_METHOD_LABELS.kakaopay}로 결제하기 · ${pack.priceLabel}`}
            </button>
          ) : null}
          {methods.includes("tosspay") ? (
            <button
              type="button"
              onClick={() => handlePay("tosspay")}
              disabled={busyMethod !== null}
              className="flex w-full items-center justify-center rounded-2xl bg-[#3182F6] px-4 py-3.5 text-[13.5px] font-extrabold text-white transition active:scale-[0.98] disabled:opacity-60"
            >
              {busyMethod === "tosspay" ? "토스페이 결제창 여는 중…" : `💙 ${PAYMENT_METHOD_LABELS.tosspay}로 결제하기 · ${pack.priceLabel}`}
            </button>
          ) : null}
          {methods.length === 0 ? (
            <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-[12px] text-white/60">
              결제 수단을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.
            </p>
          ) : null}
        </div>
        <p className="mt-3 text-center text-[10.5px] leading-relaxed text-white/45">
          결제하기를 누르면{" "}
          <Link href={SITE_CONFIG.links.terms} className="underline decoration-white/30 underline-offset-2">
            이용약관
          </Link>{" "}
          및{" "}
          <Link href={SITE_CONFIG.links.refund} className="underline decoration-white/30 underline-offset-2">
            환불·청약철회 규정
          </Link>
          에 동의한 것으로 봅니다.
        </p>
        <button type="button" onClick={onClose} className="btn-ghost mt-3 w-full">닫기</button>
      </div>
    </div>
  );
}
