import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <div className="glass-strong mt-20 p-6 text-center">
        <span className="text-[34px]" aria-hidden="true">
          ✦
        </span>
        <h1 className="section-title mt-3 text-[22px]">페이지를 찾지 못했어요</h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/60">
          주소가 바뀌었거나 아직 준비 중인 페이지예요. 홈에서 무료 관상·사주 체험을 시작해
          보세요.
        </p>
        <Link href="/" className="btn-primary mt-5">
          홈으로 가기
        </Link>
      </div>
      <SiteFooter />
    </div>
  );
}
