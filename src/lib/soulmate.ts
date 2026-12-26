"use client";

/** 인연 얼굴 유료 그리기 권리 — 이 브라우저(localStorage). 실결제 오픈 시 서버 검증 필요. */
const KEY = "gwansang:soulmate:v1";
export const SOULMATE_EVENT = "gwansang:soulmate-updated";
interface State { credits: number; used: number; paymentIds: string[] }
function load(): State {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { credits: 0, used: 0, paymentIds: [] };
    const p = JSON.parse(raw) as Partial<State>;
    return { credits: Math.max(0, Math.floor(p.credits ?? 0)), used: Math.max(0, Math.floor(p.used ?? 0)),
      paymentIds: Array.isArray(p.paymentIds) ? p.paymentIds.filter((v): v is string => typeof v === "string") : [] };
  } catch { return { credits: 0, used: 0, paymentIds: [] }; }
}
function save(s: State) {
  try { window.localStorage.setItem(KEY, JSON.stringify(s)); window.dispatchEvent(new Event(SOULMATE_EVENT)); } catch {}
}
export function soulmateCreditsLeft(): number { const s = load(); return Math.max(0, s.credits - s.used); }
export function grantSoulmateCredit(paymentId: string, credits = 1): boolean {
  const s = load();
  if (paymentId && s.paymentIds.includes(paymentId)) return false;
  s.credits += Math.max(1, Math.floor(credits));
  if (paymentId) s.paymentIds.push(paymentId);
  save(s); return true;
}
export function consumeSoulmateCredit(): number {
  const s = load(); s.used += 1; save(s); return soulmateCreditsLeft();
}
