import type { Metadata } from "next";
import { ResultClient } from "@/components/ResultClient";

export const metadata: Metadata = {
  title: "나의 관상·사주 리포트",
  robots: { index: false, follow: false },
};

export default async function ResultPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string | string[]; r?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = params.d;
  const shareParam = typeof raw === "string" && raw.length <= 1200 ? raw : null;
  const resultParam = typeof params.r === "string" && params.r.length <= 80 ? params.r : null;
  return <ResultClient shareParam={shareParam} resultParam={resultParam} />;
}
