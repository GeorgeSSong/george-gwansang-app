import type { Metadata, Viewport } from "next";
import { LocaleProvider } from "@/lib/i18n";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { SITE_CONFIG } from "@/config/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: `${SITE_CONFIG.brand.name} — AI 관상 · 사주 무료 체험`,
    template: `%s · ${SITE_CONFIG.brand.name}`,
  },
  description: SITE_CONFIG.brand.description,
  applicationName: SITE_CONFIG.brand.name,
  keywords: ["관상", "사주", "무료 관상", "AI 관상", "관상 테스트", "동물상", "신년운세", "사주팔자"],
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: SITE_CONFIG.url,
    siteName: SITE_CONFIG.brand.name,
    title: `${SITE_CONFIG.brand.name} — AI 관상 · 사주 무료 체험`,
    description: SITE_CONFIG.brand.description,
  },
  twitter: {
    card: "summary",
    title: `${SITE_CONFIG.brand.name} — AI 관상 · 사주 무료 체험`,
    description: SITE_CONFIG.brand.description,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#07040f",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="bg-night-950" style={{ backgroundColor: "#07040f" }}>
      <body
        className="min-h-dvh bg-night-950 font-sans text-white antialiased"
        style={{ backgroundColor: "#07040f" }}
      >
        <div className="site-bg" aria-hidden="true" />
        <LocaleProvider>{children}</LocaleProvider>
        <GoogleAnalytics />
      </body>
    </html>
  );
}
