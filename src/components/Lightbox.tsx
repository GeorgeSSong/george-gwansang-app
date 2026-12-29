"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * 사진 크게 보기 — 배경/✕/아래로 스와이프하면 닫힘(확대 안 된 상태만).
 * 핀치 줌/축소, 확대 시 드래그 이동, 더블탭 줌 토글.
 * 카드(backdrop-filter) 안에 렌더하면 fixed가 카드 기준으로 잡혀
 * 아래에 붙어 잘리므로 body로 포털해 전체화면 가운데 띄운다.
 */
const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

type View = { scale: number; x: number; y: number };

function clampView(v: View): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale));
  if (scale <= MIN_SCALE + 0.01) return { scale: 1, x: 0, y: 0 };
  const maxX = ((scale - 1) * window.innerWidth) / 2;
  const maxY = ((scale - 1) * window.innerHeight) / 2;
  return {
    scale,
    x: Math.min(maxX, Math.max(-maxX, v.x)),
    y: Math.min(maxY, Math.max(-maxY, v.y)),
  };
}

export function Lightbox({ src, alt, onClose, footer }: { src: string; alt: string; onClose: () => void; footer?: ReactNode }) {
  return (
    <ZoomLightbox label={alt} onClose={onClose} footer={footer}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} draggable={false} className="max-h-[88dvh] w-auto max-w-full select-none rounded-2xl object-contain" />
    </ZoomLightbox>
  );
}

/** 글자 카드 등 임의 콘텐츠 전체화면 확대 — 핀치/더블탭/드래그/스와이프 닫기 동일 */
export function ZoomLightbox({ label, onClose, children, footer }: { label: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [dragY, setDragY] = useState(0);
  const [gesturing, setGesturing] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  // 제스처 상태
  const gesture = useRef<{
    mode: "none" | "swipe" | "pan" | "pinch";
    startX: number; startY: number;
    startView: View;
    startDist: number;
    midX: number; midY: number;
    moved: boolean;
    startTime: number;
  }>({ mode: "none", startX: 0, startY: 0, startView: { scale: 1, x: 0, y: 0 }, startDist: 0, midX: 0, midY: 0, moved: false, startTime: 0 });
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const suppressClick = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const poppedRef = useRef(false);

  // 닫힌 직후 합성 클릭이 아래 결과 화면 버튼으로 새어 페이지가 이탈하는 것 방지
  function requestClose() {
    const shield = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    document.addEventListener("click", shield, true);
    window.setTimeout(() => document.removeEventListener("click", shield, true), 600);
    onCloseRef.current();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") requestClose(); };
    window.addEventListener("keydown", onKey);
    // 뒤로가기/스와이프백이 페이지 이탈 대신 라이트박스만 닫게 히스토리 가드
    try { window.history.pushState({ gwLightbox: true }, ""); } catch { /* noop */ }
    const onPop = () => { poppedRef.current = true; onCloseRef.current(); };
    window.addEventListener("popstate", onPop);
    // iOS 인앱 시트: overflow hidden만으로는 아래로 당길 때 시트째 닫힌다.
    // body를 fixed로 고정하고 문서 전체 touchmove를 막아야 전파가 끊긴다.
    const scrollY = window.scrollY;
    const body = document.body;
    const html = document.documentElement;
    const prev = {
      bodyOverflow: body.style.overflow,
      bodyOverscroll: body.style.overscrollBehavior,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
      htmlOverflow: html.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
    };
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";
    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    const block = (e: TouchEvent) => { e.preventDefault(); };
    document.addEventListener("touchmove", block, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("touchmove", block);
      body.style.overflow = prev.bodyOverflow;
      body.style.overscrollBehavior = prev.bodyOverscroll;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.width = prev.bodyWidth;
      html.style.overflow = prev.htmlOverflow;
      html.style.overscrollBehavior = prev.htmlOverscroll;
      window.scrollTo(0, scrollY);
      // 우리가 쌓은 히스토리 항목 정리 (뒤로가기로 닫힌 경우엔 이미 빠짐)
      if (!poppedRef.current && (window.history.state as { gwLightbox?: boolean } | null)?.gwLightbox) {
        window.history.back();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function zoomAt(clientX: number, clientY: number, nextScale: number) {
    const cur = viewRef.current;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    // 탭한 지점의 사진 내용이 그대로 그 자리에 있게 이동량 계산
    const px = (dx - cur.x) / cur.scale;
    const py = (dy - cur.y) / cur.scale;
    setView(clampView({ scale: nextScale, x: dx - nextScale * px, y: dy - nextScale * py }));
  }

  function handleDoubleTap(x: number, y: number) {
    if (viewRef.current.scale > 1.01) setView({ scale: 1, x: 0, y: 0 });
    else zoomAt(x, y, DOUBLE_TAP_SCALE);
  }

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/92 p-4"
      style={{ touchAction: "none", overscrollBehavior: "none", height: "100dvh" }}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={() => {
        if (suppressClick.current) { suppressClick.current = false; return; }
        if (viewRef.current.scale <= 1.01) requestClose();
      }}
      onTouchStart={(e) => {
        setGesturing(true);
        const g = gesture.current;
        g.moved = false;
        g.startTime = Date.now();
        g.startView = viewRef.current;
        if (e.touches.length >= 2) {
          const [a, b] = [e.touches[0], e.touches[1]];
          g.mode = "pinch";
          g.startDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
          g.midX = (a.clientX + b.clientX) / 2;
          g.midY = (a.clientY + b.clientY) / 2;
        } else {
          g.startX = e.touches[0].clientX;
          g.startY = e.touches[0].clientY;
          g.mode = viewRef.current.scale > 1.01 ? "pan" : "swipe";
        }
      }}
      onTouchMove={(e) => {
        const g = gesture.current;
        if (g.mode === "pinch" && e.touches.length >= 2) {
          const [a, b] = [e.touches[0], e.touches[1]];
          const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
          const midX = (a.clientX + b.clientX) / 2;
          const midY = (a.clientY + b.clientY) / 2;
          const nextScale = g.startView.scale * (dist / g.startDist);
          const cx = window.innerWidth / 2;
          const cy = window.innerHeight / 2;
          const px = (g.midX - cx - g.startView.x) / g.startView.scale;
          const py = (g.midY - cy - g.startView.y) / g.startView.scale;
          g.moved = true;
          setView(clampView({
            scale: nextScale,
            x: midX - cx - nextScale * px,
            y: midY - cy - nextScale * py,
          }));
        } else if (g.mode === "pan" && e.touches.length === 1) {
          const dx = e.touches[0].clientX - g.startX;
          const dy = e.touches[0].clientY - g.startY;
          if (Math.abs(dx) + Math.abs(dy) > 4) g.moved = true;
          setView(clampView({ scale: g.startView.scale, x: g.startView.x + dx, y: g.startView.y + dy }));
        } else if (g.mode === "swipe" && e.touches.length === 1) {
          const dy = e.touches[0].clientY - g.startY;
          if (Math.abs(dy) > 4) g.moved = true;
          setDragY(Math.max(0, dy));
        }
      }}
      onTouchEnd={(e) => {
        const g = gesture.current;
        setGesturing(false);
        if (e.touches.length > 0) {
          // 핀치에서 손가락 하나만 뗀 경우: 남은 손가락 기준 팬으로 전환
          g.mode = viewRef.current.scale > 1.01 ? "pan" : "swipe";
          g.startX = e.touches[0].clientX;
          g.startY = e.touches[0].clientY;
          g.startView = viewRef.current;
          setGesturing(true);
          return;
        }
        if (g.mode === "swipe") {
          if (dragY > 80) { requestClose(); return; }
          setDragY(0);
        }
        if (g.moved) suppressClick.current = true;
        // 더블탭 판정: 짧고 안 움직인 탭
        const t = e.changedTouches[0];
        if (t && !g.moved && Date.now() - g.startTime < 300 && g.mode !== "pinch") {
          const now = Date.now();
          const prev = lastTap.current;
          if (prev && now - prev.time < 320 && Math.hypot(t.clientX - prev.x, t.clientY - prev.y) < 40) {
            lastTap.current = null;
            suppressClick.current = true;
            handleDoubleTap(t.clientX, t.clientY);
          } else {
            lastTap.current = { time: now, x: t.clientX, y: t.clientY };
          }
        }
        g.mode = "none";
      }}
      onTouchCancel={() => { setGesturing(false); setDragY(0); gesture.current.mode = "none"; }}
      onDoubleClick={(e) => { e.preventDefault(); handleDoubleTap(e.clientX, e.clientY); }}
      onWheel={(e) => {
        const next = viewRef.current.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15);
        zoomAt(e.clientX, e.clientY, next);
      }}
    >
      <div
        className="max-h-[88dvh] max-w-full select-none"
        style={{
          transform: `translate(${view.x}px, ${view.y + dragY}px) scale(${view.scale})`,
          opacity: dragY > 0 ? Math.max(0.4, 1 - dragY / 400) : 1,
          transition: gesturing ? "none" : "transform 0.2s ease, opacity 0.2s ease",
          cursor: view.scale > 1.01 ? "grab" : "zoom-in",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
      {footer ? (
        <div
          className="absolute inset-x-3 bottom-4 z-10 mx-auto max-w-md"
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {footer}
        </div>
      ) : null}
      <button type="button" onClick={requestClose} aria-label="닫기" className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/60 text-[16px] font-bold text-white">✕</button>
    </div>,
    document.body,
  );
}
