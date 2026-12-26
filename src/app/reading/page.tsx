import type { Metadata } from "next";
import { ReadingForm } from "@/components/ReadingForm";

export const metadata: Metadata = {
  title: "무료 관상·사주 체험 (운세 타임라인 무료)",
  description: "얼굴 사진 한 장만으로 AI 관상과 사주를 무료로 읽어보세요. 운세 타임라인까지 전원 무료이며, 사진은 분석 직후 서버에서 즉시 폐기됩니다.",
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
