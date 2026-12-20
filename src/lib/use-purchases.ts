"use client";

import { useEffect, useState } from "react";
import { loadPurchases, PURCHASE_EVENT, type PurchaseRecord } from "@/lib/payment";
import type { PaidTier } from "@/lib/timeline";

/** 이 브라우저에서 결제 완료된 유료 리포트 구간 목록 (결제·복원 시 자동 갱신) */
export function usePurchasedTiers(): Partial<Record<PaidTier, PurchaseRecord>> {
  const [purchases, setPurchases] = useState<Partial<Record<PaidTier, PurchaseRecord>>>({});

  useEffect(() => {
    const sync = () => setPurchases(loadPurchases());
    sync();
    window.addEventListener(PURCHASE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PURCHASE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return purchases;
}
