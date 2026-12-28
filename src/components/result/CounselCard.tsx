"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SITE_CONFIG } from "@/config/site";
import {
  COUNSEL_DRAFT_KEY,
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
import { renderCounselCardImages } from "@/lib/counsel-card-image";
import { saveImageBlobsToPhone } from "@/lib/save-image";
import { resultIdentity } from "@/lib/storage";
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


/** TTS를 문장 단위로 쪼갠다 — 첫 조각이 짧아야 누르자마자 소리가 난다. */
function splitTtsChunks(text: string): string[] {
  const sentences = text.split(/(?<=[.!?…。！？])\s+/).map((x) => x.trim()).filter(Boolean);
  const chunks: string[] = [];
  const capFor = () => (chunks.length === 0 ? 28 : chunks.length === 1 ? 90 : 180);
  for (const sentence of sentences.length ? sentences : [text]) {
    let rest = sentence;
    while (rest) {
      const cap = capFor();
      const last = chunks[chunks.length - 1];
      if (last && chunks.length > 1 && last.length + rest.length + 1 <= cap) {
        chunks[chunks.length - 1] = `${last} ${rest}`;
        rest = "";
      } else if (rest.length <= cap) {
        chunks.push(rest);
        rest = "";
      } else {
        let cut = Math.max(rest.lastIndexOf(",", cap), rest.lastIndexOf(" ", cap));
        if (cut < cap * 0.5) cut = cap;
        chunks.push(rest.slice(0, cut + (rest[cut] === "," ? 1 : 0)).trim());
        rest = rest.slice(cut + 1).trim();
      }
    }
  }
  return chunks.filter(Boolean);
}

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === "function" ? (ctor as new () => SpeechRecognitionLike) : null;
}

export const COUNSEL_MAX_TURNS = 10;
interface ChatMsg { id: string; role: "user"|"assistant"; text: string; reply?: CounselReply }

interface CounselDraft {
  /** 이 상담이 속한 결과 식별자 — 다른 사람 결과에서는 복원하지 않음 */
  resultKey: string;
  worry: string;
  reply: CounselReply | null;
  messages: ChatMsg[];
  turns: number;
  /** 상담받기를 눌렀는데 상담권이 없어 결제로 넘어간 상태 — 복귀 시 자동 제출 */
  pendingSubmit: boolean;
  savedAt: number;
}

function saveCounselDraft(draft: Omit<CounselDraft, "savedAt">) {
  try {
    window.localStorage.setItem(
      COUNSEL_DRAFT_KEY,
      JSON.stringify({ ...draft, savedAt: Date.now() }),
    );
  } catch {
    // 저장 불가 환경 무시
  }
}

function loadCounselDraft(resultKey: string): CounselDraft | null {
  try {
    const raw = window.localStorage.getItem(COUNSEL_DRAFT_KEY) ?? window.sessionStorage.getItem(COUNSEL_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CounselDraft>;
    // 같은 브라우저에서 나중에 다시 와도 대화·남은 턴이 이어지게 90일 보관한다.
    if (!parsed.savedAt || Date.now() - parsed.savedAt > 90 * 24 * 60 * 60 * 1000) return null;
    // 다른 결과(다른 사람 촬영 등)의 상담이면 복원하지 않고 지웁니다.
    if (parsed.resultKey !== resultKey) {
      try { window.localStorage.removeItem(COUNSEL_DRAFT_KEY); window.sessionStorage.removeItem(COUNSEL_DRAFT_KEY); } catch {}
      return null;
    }
    return {
      resultKey,
      worry: typeof parsed.worry === "string" ? parsed.worry.slice(0, 500) : "",
      reply:
        parsed.reply &&
        typeof parsed.reply.empathy === "string" &&
        typeof parsed.reply.basis === "string" &&
        typeof parsed.reply.caution === "string" &&
        typeof parsed.reply.hope === "string"
          ? parsed.reply
          : null,
      pendingSubmit: parsed.pendingSubmit === true,
      messages: Array.isArray((parsed as any).messages) ? (parsed as any).messages.filter((m:any)=>m&&(m.role==="user"||m.role==="assistant")&&typeof m.text==="string").slice(-40) : [],
      turns: Math.min(COUNSEL_MAX_TURNS, Math.max(0, Math.floor(Number((parsed as any).turns)||0))),
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

/**
 * 고민상담 — 유료 핵심. 고민 1개, 10번 주고받기 5,900원 / 고민 3개 14,900원.
 * 10턴을 다 쓰면 같은 고민 이어서 10번 더 주고받기(연장 결제) 가능.
 * 입력은 텍스트·음성(마이크), 답변은 텍스트 기본 + 음성으로 듣기(TTS).
 */
export function CounselCard({ result }: { result: AnalysisResult }) {
  const { t, locale } = useLocale();
  const [credits, setCredits] = useState(0);
  const [worry, setWorry] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<CounselReply | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [turns, setTurns] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatFull, setChatFull] = useState(false);
  const [chatZoom, setChatZoom] = useState(1);
  const pinchRef = useRef<{dist:number; zoom:number}|null>(null);
  const [speakingId, setSpeakingId] = useState<string|null>(null);
  const scrollRef = useRef<HTMLDivElement|null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [payMode, setPayMode] = useState<"new" | "extend" | null>(null);
  const [savingImage, setSavingImage] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voiceTimersRef = useRef<number[]>([]);
  const voiceSessionRef = useRef(0);
  const voiceBaseRef = useRef("");
  /** 사용자가 멈추기를 누르기 전까지는 iOS가 인식을 끊어도 자동 재시작한다. */
  const voiceWantRef = useRef(false);
  /** 재생 중인 발화 객체를 붙잡아 둔다 — 참조가 끊기면 iOS가 발화를 버리는 경우가 있다. */
  const utterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const pendingSubmitRef = useRef(false);
  const [restored, setRestored] = useState(false);
  const speakSessionRef = useRef(0);
  /** 답변 도착 시 미리 생성해 둔 TTS 조각 캐시 (조각 텍스트 → mp3 blob) */
  const ttsCacheRef = useRef(new Map<string, Promise<Blob>>());
  const prefetchTokenRef = useRef(0);
  const voiceSupported = useMemo(() => speechRecognitionCtor() !== null, []);
  const ttsSupported = true; // 서버 TTS 우선, 실패 시 speechSynthesis 폴백

  useEffect(() => {
    const sync = () => setCredits(counselCreditsLeft());
    sync();
    // 결제 리다이렉트로 페이지를 떠났다 돌아와도 고민 입력/상담 결과가 남게 복원한다.
    const draft = loadCounselDraft(resultIdentity(result));
    if (draft) {
      if (draft.worry) setWorry(draft.worry);
      if (draft.reply) setReply(draft.reply);
      if (draft.messages.length) { setMessages(draft.messages); setChatOpen(true); }
      else if (draft.reply) { setMessages([{id:"legacy",role:"assistant",text:`${draft.reply.empathy} ${draft.reply.basis} ${draft.reply.caution} ${draft.reply.hope}`,reply:draft.reply}]); setChatOpen(true); }
      setTurns(draft.turns || (draft.reply?1:0));
      pendingSubmitRef.current = draft.pendingSubmit;
    }
    setRestored(true);
    window.addEventListener(COUNSEL_EVENT, sync);
    window.addEventListener(PURCHASE_EVENT, sync);
    window.addEventListener("storage", sync);
    const onHidden = () => {
      if (document.visibilityState === "hidden") stopListening();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onHidden);
    // TTS 음성 목록을 미리 데워 둔다 — iOS는 첫 호출 때 목록이 비어 있어
    // 언어가 맞는 음성을 못 찾으면 아무 소리 없이 끝나는 경우가 있다.
    if ("speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.("voiceschanged", () => {
        window.speechSynthesis.getVoices();
      });
    }
    return () => {
      window.removeEventListener(COUNSEL_EVENT, sync);
      window.removeEventListener(PURCHASE_EVENT, sync);
      window.removeEventListener("storage", sync);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onHidden);
      stopListening();
      stopSpeaking();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 입력/결과가 바뀔 때마다 저장 — 결제창으로 넘어가도 그대로 돌아온다.
  useEffect(() => {
    if (!restored) return;
    saveCounselDraft({ resultKey: resultIdentity(result), worry, reply, messages, turns, pendingSubmit: pendingSubmitRef.current });
  }, [worry, reply, messages, turns, restored]);

  useEffect(()=>{ const el=scrollRef.current; if(el) el.scrollTop=el.scrollHeight; },[messages,busy,chatOpen,chatFull]);

  function fetchTtsChunk(chunk: string): Promise<Blob> {
    // 목소리 버전 포함 — 목소리를 바꿔도 이전 음성이 캐시에서 재생되지 않게.
    const key = `v3-marin:${chunk}`;
    const cached = ttsCacheRef.current.get(key);
    if (cached) return cached;
    const promise = (async () => {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: chunk }),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`tts ${res.status}`);
      const blob = await res.blob();
      if (blob.size === 0) throw new Error("tts empty");
      return blob;
    })();
    ttsCacheRef.current.set(key, promise);
    promise.catch(() => ttsCacheRef.current.delete(key));
    return promise;
  }

  // 답변이 도착하면 음성듣기를 누르기 전에 TTS를 미리 생성해 캐시한다.
  // 첫 조각을 먼저, 나머지는 순서대로 — 누르는 순간 첫 소리가 바로 나게.
  function prefetchTts(text: string) {
    // 병렬로 다 만들면 첫 조각이 뒤 조각들과 경쟁해 오히려 늦어진다.
    // 첫 조각을 최우선으로 만들고, 나머지는 한 번에 하나씩 뒤에서 만든다.
    const token = ++prefetchTokenRef.current;
    const chunks = splitTtsChunks(text.replace(/\s+/g, " ").trim().slice(0, 1500));
    void (async () => {
      for (const chunk of chunks) {
        if (prefetchTokenRef.current !== token) return;
        try { await fetchTtsChunk(chunk); } catch { return; }
      }
    })();
  }
  useEffect(() => {
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (last) prefetchTts(last.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);
  // 결제 후 복귀: 상담받기를 눌러둔 고민이 있고 상담권이 생겼으면 자동으로 제출한다.
  useEffect(() => {
    if (!restored || busy) return;
    if (pendingSubmitRef.current && (credits > 0 || (turns>0&&turns<COUNSEL_MAX_TURNS)) && worry.trim().length >= 2) {
      pendingSubmitRef.current = false;
      saveCounselDraft({ resultKey: resultIdentity(result), worry, reply, messages, turns, pendingSubmit: false });
      void submit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credits, worry, restored]);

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
      const text = worry.trim().slice(0, 500);
      stopListening();
      // 토글을 끄면 보내기 버튼 없이 바로 전송한다.
      if (text.length >= 2) void submit(text);
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) {
      setError(t("voiceUnsupported"));
      return;
    }
    // 말하기를 누르면 음성듣기 재생을 즉시 멈춘다 — 말 자르고 말할 수 있게.
    stopSpeaking();
    setSpeakingId(null);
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

  function stopSpeaking() {
    speakSessionRef.current += 1;
    utterancesRef.current = [];
    setSpeaking(false);
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      try { audio.pause(); } catch { /* 무시 */ }
      audio.removeAttribute("src");
      try { audio.load(); } catch { /* 무시 */ }
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  /** 서버 TTS 실패 시 폴백 — iOS 인앱 브라우저에서는 무음일 수 있다. */
  function speakWithSynth(text: string, lang: string, session: number) {
    if (!("speechSynthesis" in window)) {
      if (speakSessionRef.current === session) { setSpeaking(false); setError(t("errTts")); }
      return;
    }
    const synth = window.speechSynthesis;
    const chunks: string[] = [];
    for (const sentence of text.split(/(?<=[.!?…。！？])\s+/)) {
      const s = sentence.trim();
      if (!s) continue;
      if (s.length <= 140) chunks.push(s);
      else for (let i = 0; i < s.length; i += 140) chunks.push(s.slice(i, i + 140));
    }
    if (chunks.length === 0) { setSpeaking(false); return; }
    const voices = synth.getVoices();
    const voice =
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    const utterances = chunks.map((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = lang;
      if (voice) utterance.voice = voice;
      utterance.onend = () => {
        if (speakSessionRef.current !== session) return;
        if (index === chunks.length - 1) { utterancesRef.current = []; setSpeaking(false); }
      };
      utterance.onerror = (event) => {
        if (speakSessionRef.current !== session) return;
        if (event.error === "canceled" || event.error === "interrupted") return;
        utterancesRef.current = []; setSpeaking(false); setError(t("errTts"));
      };
      return utterance;
    });
    utterancesRef.current = utterances;
    if (synth.speaking || synth.pending) synth.cancel();
    synth.resume();
    for (const utterance of utterances) synth.speak(utterance);
  }

  function toggleSpeak(msg?: ChatMsg) {
    const target = msg?.reply ?? reply;
    if (!target && !msg) return;
    const id = msg?.id ?? "legacy";
    if (speaking && speakingId === id) { stopSpeaking(); setSpeakingId(null); return; }
    // 다른 답변 재생 중이면 기존 재생(오디오+합성음성)을 먼저 완전히 끊는다 — 겹침 방지.
    stopSpeaking();
    setSpeakingId(id);
    stopListening();
    const lang = locale === "en" ? "en-US" : locale === "ja" ? "ja-JP" : locale === "zh" ? "zh-CN" : "ko-KR";
    const text = (msg?.text ?? `${target!.empathy} ${target!.basis} ${target!.caution} ${target!.hope}`)
      .replace(/\s+/g, " ").trim().slice(0, 1500);
    if (!text) return;
    const session = ++speakSessionRef.current;
    setSpeaking(true);
    setError(null);
    gaEvent("counsel_tts_play", {});
    const audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;
    audio.src =
      "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
    void audio.play().catch(() => { /* 잠금 해제 실패해도 본 재생을 시도한다 */ });
    let started = false; // 한 조각이라도 소리가 났으면 합성음성 폴백 금지 (더블 보이스 방지)
    void (async () => {
      const chunks = splitTtsChunks(text);
      try {
        for (let i = 0; i < chunks.length; i += 1) {
          if (speakSessionRef.current !== session) return;
          const blob = await fetchTtsChunk(chunks[i]);
          if (speakSessionRef.current !== session) return;
          const url = URL.createObjectURL(blob);
          if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
          audioUrlRef.current = url;
          await new Promise<void>((resolve, reject) => {
            audio.onended = () => resolve();
            audio.onerror = () => reject(new Error("audio error"));
            audio.onplaying = () => { started = true; };
            try { audio.pause(); } catch { /* 무시 */ }
            audio.src = url;
            audio.play().then(() => { started = true; }).catch((e) => {
              // iOS는 실제로 재생 중인데도 play()를 거부하는 경우가 있다 — 그때 폴백하면 겹친다.
              if (!audio.paused) { started = true; return; }
              reject(e);
            });
          });
          audio.onplaying = null;
        }
        if (speakSessionRef.current === session) { stopSpeaking(); setSpeakingId(null); }
      } catch {
        if (speakSessionRef.current !== session) return;
        if (started) { stopSpeaking(); setSpeakingId(null); return; }
        speakWithSynth(text, lang, session);
      }
    })();
  }

  async function submit(textOverride?: string) {
    const text = (textOverride ?? worry).trim();
    if (busy) return;
    if (text.length < 2) {
      setError(t("errWorry"));
      return;
    }
    const sessionActive = turns > 0 && turns < COUNSEL_MAX_TURNS;
    if (turns >= COUNSEL_MAX_TURNS) { setError(locale==="en"?"You used all 10 exchanges. Continue this worry or start a new one.":locale==="ja"?"10回を使い切りました。続けるか、新しい悩みを始めてください。":locale==="zh"?"已用完10次。可以继续这个烦恼，或开始新的。":"10번 주고받기를 다 썼어요. 이어서 하거나 새 고민을 시작해 주세요."); return; }
    if (!sessionActive && credits <= 0) {
      pendingSubmitRef.current = true;
      saveCounselDraft({ resultKey: resultIdentity(result), worry: text, reply, messages, turns, pendingSubmit: true });
      setPayMode(turns >= COUNSEL_MAX_TURNS ? "extend" : "new");
      return;
    }
    stopListening();
    setChatOpen(true);
    const userMsg: ChatMsg = { id: `u${Date.now()}`, role:"user", text };
    const history = [...messages, userMsg].slice(-20).map(m=>({role:m.role, content:m.text.slice(0,800)}));
    setMessages(prev=>[...prev,userMsg]);
    setWorry("");
    setBusy(true);
    setError(null);
    gaEvent("counsel_submit", { turn: turns+1 });
    try {
      const res = await fetch("/api/counsel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          worry: text,
          history,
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
            faceReading: result.faceReading ?? null,
            features: result.features?.slice(0, 6) ?? [],
            threeZones: result.threeZones ?? null,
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
        setMessages(prev=>prev.filter(m=>m.id!==userMsg.id));
        setWorry(text);
        setError(data.error ?? t("errCounsel"));
        return;
      }
      setReply(data.reply);
      const aText = `${data.reply.empathy} ${data.reply.basis} ${data.reply.caution} ${data.reply.hope}`;
      prefetchTts(aText);
      setMessages(prev=>[...prev,{id:`a${Date.now()}`,role:"assistant",text:aText,reply:data.reply}]);
      setTurns(prev=>Math.min(COUNSEL_MAX_TURNS, prev+1));
      if (!sessionActive) setCredits(consumeCounselCredit());
    } catch {
      setMessages(prev=>prev.filter(m=>m.id!==userMsg.id));
      setWorry(text);
      setError(t("errCounsel"));
    } finally {
      setBusy(false);
    }
  }

  const chatPanel = (full: boolean) => (
      <div className={full ? "flex min-h-0 flex-1 flex-col" : "mt-3"}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[12px] font-extrabold text-white/70">{t("counselTitle")}{full ? ` · ${Math.round(chatZoom*100)}%` : ""}</span>
          <button type="button" onClick={()=>setChatFull(v=>!v)} className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/80">{full ? (locale==="en"?"✕ Close":locale==="ja"?"✕ 閉じる":locale==="zh"?"✕ 关闭":"✕ 닫기") : (locale==="en"?"⛶ Full screen":locale==="ja"?"⛶ 全画面":locale==="zh"?"⛶ 全屏":"⛶ 크게 보기")}</button>
        </div>
        <div ref={scrollRef}
          onTouchStart={(e)=>{ if(e.touches.length===2){ pinchRef.current={dist:Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)||1, zoom:chatZoom}; } }}
          onTouchMove={(e)=>{ if(e.touches.length===2 && pinchRef.current){ e.preventDefault(); const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY); setChatZoom(Math.min(2.5,Math.max(1,pinchRef.current.zoom*d/pinchRef.current.dist))); } }}
          onTouchEnd={(e)=>{ if(e.touches.length<2) pinchRef.current=null; }}
          style={{touchAction:"pan-y"}}
          className={full ? "min-h-0 flex-1 space-y-2.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/25 p-3.5" : "h-[420px] max-h-[65vh] space-y-2.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/25 p-3.5"}>
          <div style={{zoom:chatZoom} as React.CSSProperties} className="space-y-2.5">
          {messages.length===0 ? <p className="pt-16 text-center text-[12px] leading-relaxed text-white/45">{locale==="en"?"One worry, 10 exchanges.\nShare your worry to start.":locale==="ja"?"悩み1つ、10回やり取り。\n悩みを話して始めてください。":locale==="zh"?"一个烦恼，交流10次。\n说说你的烦恼开始吧。":"고민 1개, 10번 주고받기예요.\n고민을 털어놓으면 시작돼요."}</p> : null}
          {messages.map(m=> m.role==="user" ? (
            <div key={m.id} className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md bg-gold/85 px-3.5 py-2.5 text-[13px] font-semibold leading-relaxed text-[#1a1025]">{m.text}</div></div>
          ) : (
            <div key={m.id} className="flex justify-start"><div className="max-w-[88%] space-y-2 rounded-2xl rounded-bl-md border border-white/10 bg-white/[0.06] px-3.5 py-3">
              {m.reply ? (<><p className="text-[13px] font-semibold leading-relaxed text-white/90">{m.reply.empathy}</p><p className="text-[12.5px] leading-relaxed text-white/75">{m.reply.basis}</p><p className="text-[12.5px] leading-relaxed text-gold-soft">⚠️ {m.reply.caution}</p><p className="text-[12.5px] font-semibold leading-relaxed text-mint">{m.reply.hope}</p></>) : <p className="text-[13px] leading-relaxed text-white/85">{m.text}</p>}
              <button type="button" onClick={()=>toggleSpeak(m)} className="text-[11.5px] font-bold text-gold-soft">{speaking&&speakingId===m.id?t("stopVoice"):t("listenVoice")}</button>
            </div></div>
          ))}
          {busy ? <div className="flex justify-start"><div className="rounded-2xl rounded-bl-md bg-white/[0.06] px-3.5 py-2.5 text-[12.5px] text-white/60">{t("reading")}…</div></div> : null}
          </div>
        </div>
        {messages.length>0 ? (
          <button type="button" disabled={savingImage} onClick={async()=>{ if(savingImage) return; setSavingImage(true); try{ const blobs=await renderCounselCardImages(messages); await saveImageBlobsToPhone(blobs,"gwansang-counsel"); gaEvent("counsel_image_save",{pages:blobs.length}); }catch{ setError(locale==="en"?"Could not create the image.":locale==="ja"?"画像を作成できませんでした。":locale==="zh"?"无法生成图片。":"이미지를 만들지 못했어요."); } finally{ setSavingImage(false); } }} className="btn-ghost mt-2 w-full text-[12.5px] disabled:opacity-60">
            {savingImage?(locale==="en"?"Creating image…":locale==="ja"?"画像を作成中…":locale==="zh"?"正在生成图片…":"이미지 만드는 중…"):(locale==="en"?"📥 Save chat as image":locale==="ja"?"📥 相談を画像で保存":locale==="zh"?"📥 将咨询保存为图片":"📥 상담 내용 이미지로 저장")}
          </button>
        ) : null}
        <p className="mt-2 text-center text-[11px] text-white/50">{turns>0?`${turns}/${COUNSEL_MAX_TURNS}턴 · ${Math.max(0,COUNSEL_MAX_TURNS-turns)}턴 남음`:(locale==="en"?"First message starts your 10 exchanges":locale==="ja"?"最初のメッセージで10回のやり取りが始まります":locale==="zh"?"第一条消息开始10次交流":"첫 질문부터 10번 주고받기가 시작돼요")}</p>
        {turns>=COUNSEL_MAX_TURNS ? (
          <div className="mt-2 space-y-2">
            <button type="button" className="btn-primary w-full" onClick={()=>{ if(credits>0){setTurns(0);} else setPayMode("extend"); }}>
              {locale==="en"?"Continue this worry — 10 more exchanges":locale==="ja"?"この悩みを続けて、もう10回やり取り":locale==="zh"?"继续这个烦恼，再交流10次":"이 고민 이어서 10번 더 주고받기"}{credits>0?"":` · 5,900${locale==="ko"?"원":" KRW"}`}
            </button>
            <button type="button" className="btn-ghost w-full" onClick={()=>{ if(credits>0){setMessages([]);setTurns(0);setReply(null);} else setPayMode("new"); }}>
              {locale==="en"?"Start a new worry":locale==="ja"?"新しい悩みを始める":locale==="zh"?"开始新的烦恼":"새 고민 시작하기"}
            </button>
          </div>
        ) : (<>
        <label htmlFor="counsel-worry" className="sr-only">고민 입력</label>
        <textarea id="counsel-worry" value={worry} onChange={(e)=>setWorry(e.target.value.slice(0,500))} rows={2}
          onKeyDown={(e)=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void submit();}}}
          placeholder={turns>0?(locale==="en"?"Ask a follow-up…":locale==="ja"?"続けて聞いてみてください…":locale==="zh"?"继续问吧…":"이어서 물어보세요…"):t("worryPlaceholder")}
          className="mt-2 w-full resize-none rounded-2xl border border-white/12 bg-white/[0.05] px-3.5 py-3 text-[13px] leading-relaxed text-white placeholder:text-white/35 focus:border-gold/60 focus:outline-none" />
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={toggleListening} aria-pressed={listening} className={`flex-1 rounded-2xl border px-3 py-3 text-[12.5px] font-extrabold transition active:scale-[0.98] ${listening?"border-rose-400/60 bg-rose-500/15 text-rose-100":"border-white/12 bg-white/5 text-white/75"}`}>{listening?t("listening"):t("speakVoice")}</button>
          {(credits>0||turns>0) ? <button type="button" onClick={()=>void submit()} disabled={busy} className="btn-primary flex-[1.4]">{busy?t("reading"):(turns>0?(locale==="en"?"Send":locale==="ja"?"送信":locale==="zh"?"发送":"보내기"):t("getCounsel"))}</button>
          : <button type="button" onClick={()=>{if(worry.trim().length>=2){pendingSubmitRef.current=true;saveCounselDraft({resultKey:resultIdentity(result),worry,reply,messages,turns,pendingSubmit:true});}setPayMode(turns >= COUNSEL_MAX_TURNS ? "extend" : "new");}} className="btn-primary flex-[1.4]">{t("addCounsel")}</button>}
        </div>
        </>)}
        {!voiceSupported ? <p className="mt-1.5 text-[10.5px] text-white/40">{t("voiceUnsupported")}</p> : null}
        {credits<=0&&turns===0 ? <p className="mt-2 text-center text-[11px] leading-relaxed text-white/50">{t("counselNote")}</p> : null}
        {error ? <p role="alert" className="mt-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-[11.5px] text-rose-100">{error}</p> : null}
        <p className="mt-3 text-[10px] leading-relaxed text-white/35">{t("counselDisclaimer")}</p>
      </div>);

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

      <button type="button" onClick={()=>setChatOpen(v=>!v)} className="btn-ghost mt-4 w-full text-[12.5px]">
        {chatOpen ? (locale==="en"?"Close chat":locale==="ja"?"チャットを閉じる":locale==="zh"?"关闭聊天":"채팅창 닫기") : (locale==="en"?"Open counseling chat 💬":locale==="ja"?"相談チャットを開く 💬":locale==="zh"?"打开咨询聊天 💬":"상담 채팅창 열기 💬")}
        {turns>0 ? ` · ${Math.max(0,COUNSEL_MAX_TURNS-turns)}${locale==="en"?" turns left":locale==="ja"?"ターン残り":locale==="zh"?"轮剩余":"턴 남음"}` : ""}
      </button>
      {chatOpen && !chatFull ? chatPanel(false) : null}
      {chatOpen && chatFull ? createPortal(
        <div className="fixed inset-0 z-[70] flex flex-col bg-[#120b1e] p-4" style={{height:"100dvh"}} role="dialog" aria-modal="true" aria-label={t("counselTitle")}>
          {chatPanel(true)}
        </div>, document.body) : null}

      {payMode ? (
        <CounselPayModal
          mode={payMode}
          onClose={() => setPayMode(null)}
          onPaid={() => {
            const wasExtend = payMode === "extend";
            setPayMode(null);
            setCredits(counselCreditsLeft());
            // 연장 결제 후에는 같은 고민 대화를 유지한 채 턴만 다시 연다.
            if (wasExtend) setTurns(0);
          }}
        />
      ) : null}
    </section>
  );
}

function CounselPayModal({ mode, onClose, onPaid }: { mode: "new" | "extend"; onClose: () => void; onPaid: () => void }) {
  const { t, locale } = useLocale();
  const config = useMemo(() => getPortOneClientConfig(), []);
  const methods = useMemo(() => availablePaymentMethods(config), [config]);
  const [busyMethod, setBusyMethod] = useState<PaymentMethodId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [packId, setPackId] = useState<CounselPackId>(mode === "extend" ? "extend" : "triple");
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
        <div className={`mt-4 grid gap-2 ${mode === "extend" ? "grid-cols-1" : "grid-cols-2"}`} role="group" aria-label="counsel pack">
          {COUNSEL_PACKS.filter((o) => mode === "extend" ? o.id === "extend" : o.id !== "extend").map((option) => {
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
                  {option.id === "single" ? (locale==="en"?"1 worry, 10 exchanges":locale==="ja"?"悩み1つ、10回やり取り":locale==="zh"?"1个烦恼，交流10次":"고민 1개, 10번 주고받기") : option.id === "extend" ? (locale==="en"?"Continue — 10 more exchanges":locale==="ja"?"続けて、もう10回やり取り":locale==="zh"?"继续，再交流10次":"이 고민 이어서 10번 더 주고받기") : (locale==="en"?"3 worries, 10 exchanges each":locale==="ja"?"悩み3つ、各10回やり取り":locale==="zh"?"3个烦恼，各交流10次":"고민 3개, 각 10번 주고받기")}
                  {option.id === "triple" ? (
                    <span className="ml-1.5 rounded-full bg-gold px-1.5 py-0.5 text-[9px] font-extrabold text-[#1a1025]">
                      {t("recommended")}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-[16px] font-extrabold text-gold-soft">{option.priceLabel}</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/50">{option.id === "single" ? (locale==="en"?"One worry, read deeply over 10 exchanges":locale==="ja"?"悩み一つを10回のやり取りで深く読みます":locale==="zh"?"用10次交流深入解读一个烦恼":"고민 하나를 10번 주고받으며 깊게 읽어드려요") : option.id === "extend" ? (locale==="en"?"Keep the same conversation going, 10 more exchanges":locale==="ja"?"同じ会話のまま、もう10回やり取り":locale==="zh"?"保持同一对话，再交流10次":"지금 대화를 그대로 이어서 10번 더 주고받아요") : (locale==="en"?"About 4,967 KRW per worry · whenever worries come":locale==="ja"?"悩み1つ約4,967ウォン・悩みのたびに":locale==="zh"?"每个烦恼约4,967韩元·有烦恼时随时用":"고민 1개당 약 4,967원 · 고민이 생길 때마다")}</p>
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
