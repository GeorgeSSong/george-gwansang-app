import type { Metadata } from "next";
import { ReadingForm } from "@/components/ReadingForm";
import { PREOPEN_FREE_3M } from "@/config/site";

export const metadata: Metadata = {
  title: PREOPEN_FREE_3M ? "무료 관상·사주 체험 (프리오픈 3개월 무료)" : "무료 관상·사주 체험",
  description: PREOPEN_FREE_3M
    ? "얼굴 사진 한 장만으로 AI 관상과 사주를 무료로 읽어보세요. 🌟 프리오픈 감사 이벤트로 결제 오픈 전까지 3개월(1,900원) 운세까지 전원 무료! 사진은 분석 직후 서버에서 즉시 폐기됩니다."
    : "얼굴 사진 한 장만으로 AI 관상과 사주를 무료로 읽어보세요. 이름·생년월일을 넣으면 사주 결합 풀이가 더해지고, 사진은 분석 직후 서버에서 즉시 폐기됩니다.",
};

export default async function ReadingPage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string; retake?: string }>;
}) {
  const params = await searchParams;
  const demoMode = params.demo === "1" || params.demo === "true";
  return <ReadingForm demoMode={demoMode} autoRetake={params.retake === "1"} />;
}
