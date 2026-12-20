import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentRedirectClient } from "@/components/PaymentRedirectClient";

export const metadata: Metadata = {
  title: "결제 완료",
  description: "관상랩 유료 리포트 결제 결과를 확인합니다.",
  robots: { index: false, follow: false },
};

export default function PaymentRedirectPage() {
  return (
    <Suspense fallback={null}>
      <PaymentRedirectClient />
    </Suspense>
  );
}
