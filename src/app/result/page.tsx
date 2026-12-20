import type { Metadata } from "next";
import { ResultClient } from "@/components/ResultClient";

export const metadata: Metadata = {
  title: "나의 관상·사주 리포트",
  robots: { index: false, follow: false },
};

export default async function ResultPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = params.d;
  const shareParam = typeof raw === "string" && raw.length <= 1200 ? raw : null;
  return <ResultClient shareParam={shareParam} />;
}
