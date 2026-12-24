"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * 사진 크게 보기 — 배경/✕/아래로 스와이프하면 닫힘.
 * 카드(backdrop-filter) 안에 렌더하면 fixed가 카드 기준으로 잡혀
 * 아래에 붙어 잘리므로 body로 포털해 전체화면 가운데 띄운다.
 */
export function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [dragY, setDragY] = useState(0);
  const startY = useRef<number | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    // iOS 인앱 브라우저에서 아래로 당기면 시트/페이지가 빠져나가는 것을 막는다.
    const el = overlayRef.current;
    const block = (e: TouchEvent) => { e.preventDefault(); };
    el?.addEventListener("touchmove", block, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      document.body.style.overscrollBehavior = prevOverscroll;
      el?.removeEventListener("touchmove", block);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/92 p-4"
      style={{ touchAction: "none", overscrollBehavior: "none", height: "100dvh" }}
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onClick={onClose}
      onTouchStart={(e) => { startY.current = e.touches[0].clientY; }}
      onTouchMove={(e) => {
        if (startY.current == null) return;
        setDragY(Math.max(0, e.touches[0].clientY - startY.current));
      }}
      onTouchEnd={() => {
        if (dragY > 80) onClose();
        else setDragY(0);
        startY.current = null;
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="max-h-[88dvh] w-auto max-w-full select-none rounded-2xl object-contain"
        style={{
          transform: `translateY(${dragY}px)`,
          opacity: dragY > 0 ? Math.max(0.4, 1 - dragY / 400) : 1,
          transition: dragY === 0 ? "transform 0.2s ease, opacity 0.2s ease" : "none",
        }}
        onClick={(e) => e.stopPropagation()}
      />
      <button type="button" onClick={onClose} aria-label="닫기" className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/60 text-[16px] font-bold text-white">✕</button>
    </div>,
    document.body,
  );
}
