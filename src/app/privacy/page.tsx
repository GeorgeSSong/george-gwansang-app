import type { Metadata } from "next";
import Link from "next/link";
import { AutoTranslate } from "@/components/AutoTranslate";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SITE_CONFIG } from "@/config/site";

export const metadata: Metadata = {
  title: "개인정보처리방침",
  description: "관상랩 서비스의 개인정보·얼굴 사진 처리 방침을 안내합니다.",
};

const SECTIONS = [
  {
    title: "1. 얼굴 사진은 어떻게 처리되나요?",
    body: [
      "업로드한 얼굴 사진은 브라우저(모바일 기기) 안에서 최대 변 768px, 300KB 이하의 JPEG로 자동 리사이즈·압축되며, 이 과정에서 위치정보·촬영정보(EXIF)가 제거됩니다.",
      "압축된 사진은 분석 요청 시에만 서버로 전송되고, AI 관상 분석이 끝나는 즉시 서버 메모리에서 폐기됩니다. 서버·데이터베이스·스토리지 어디에도 저장되지 않으며, 로그에도 남기지 않습니다.",
      "운영 환경에서 실제 분석은 OpenAI API를 호출해 이뤄지며, 요청 시점에만 사진이 전송됩니다.",
      "화면에 보여지는 셀카 미리보기·결과 페이지·결과 카드 사진은 기기 안에서만 뷰티 필터(✨ 화사·💎 선명·🌟 내추럴·원본)로 보정되어 표시됩니다. AI 분석에는 보정 전 원본(압축본)이 사용됩니다.",
      "압축된 사진은 결과 화면 미리보기·결과 카드·사주 정보 보완 재분석을 위해 사용 중인 브라우저의 저장소(localStorage)에 30일간 보관되며, 기간이 지나면 자동으로 삭제됩니다.",
      "나의 과거·미래 모습 보기의 내 모습 이미지는 사용 중인 기기 브라우저 안에서만 만들어지며 사진이 서버나 외부 AI로 전송되지 않습니다. 생성된 내 모습 이미지는 재접속 시 다시 보여드리기 위해 사용 중인 브라우저의 저장소에 결과와 함께 30일간 보관되고 새로 촬영하면 삭제됩니다. 함께 그리는 인연 얼굴은 관상 분석 결과를 바탕으로 이미지 생성 AI(fal.ai)가 그리며, 본인 사진은 전송되지 않습니다.",
    ],
  },
  {
    title: "2. 함께 입력한 정보는 어떻게 쓰이나요?",
    body: [
      "이름(닉네임), 성별, 생년월일(양력·음력), 태어난 시간(모름 가능), 관심 분야는 모두 선택 입력입니다. 사진만 올려도 관상 분석이 가능하며, 생년월일을 입력한 경우에만 사주 결합 풀이가 추가됩니다.",
      "이름을 비워 두면 별도 이름을 저장하지 않고 기본 호칭(회원님)으로 보여드립니다.",
      "분석 결과는 서버에 저장되지 않고, 사용 중인 브라우저의 저장소(localStorage)에 30일간 보관됩니다. 기간이 지나면 결과도 삭제됩니다.",
      "유료로 그린 인연 얼굴 이미지도 재접속 시 다시 보여드리기 위해 같은 브라우저 저장소에 결과와 함께 30일간 보관되며, 새로 촬영하면 이전 이미지는 삭제됩니다.",
      "공유 링크(결과 페이지 주소)에는 한 줄 관상 타이틀, 점수, 동물상, 기운 요약만 담기며 사진·생년월일·성별 등은 포함되지 않습니다.",
    ],
  },
  {
    title: "3. 누구와 공유되나요?",
    body: [
      "입력하신 정보는 관상·사주 분석을 위한 AI 처리(OpenAI API)와, 인연 얼굴 이미지 생성(fal.ai, 본인 사진 미전송) 외의 제3자에게 제공되지 않습니다. 구매·결제·광고 목적의 정보 판매도 하지 않습니다.",
      "유료 리포트 결제 시 결제 처리를 위해 전자결제대행사(포트원, PG사)에 결제 정보가 전달됩니다. 회사는 결제 승인·취소·환불 대응을 위해 결제 식별번호, 결제 수단, 결제 금액, 결제 일시만 처리하며 카드번호 등 결제 수단 상세 정보는 저장하지 않습니다.",
    ],
  },
  {
    title: "4. 결과는 참고용이에요",
    body: [SITE_CONFIG.legal.disclaimer],
  },
  {
    title: "5. 문의처",
    body: [
      `고객센터: ${SITE_CONFIG.business.phone} (${SITE_CONFIG.business.customerServiceHours}) · 이메일: ${SITE_CONFIG.contact.email}`,
      SITE_CONFIG.contact.kakaoChannelUrl
        ? `카카오톡 1:1 문의: ${SITE_CONFIG.contact.kakaoChannelLabel} (${SITE_CONFIG.contact.kakaoChannelUrl})`
        : "카카오톡 채널은 준비 중입니다.",
      `상호: ${SITE_CONFIG.business.tradeName} · 대표자: ${SITE_CONFIG.business.representative} · 사업자등록번호: ${SITE_CONFIG.business.businessRegistrationNumber} · 주소: ${SITE_CONFIG.business.address}`,
    ],
  },
];

export default function PrivacyPage() {
  return (
    <div className="app-shell">
      <AutoTranslate>
      <SiteHeader
        right={
          <Link
            href="/"
            className="rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/75"
          >
            ← 홈
          </Link>
        }
      />

      <div className="mt-6 fade-up">
        <span className="label-eyebrow">PRIVACY</span>
        <h1 className="section-title mt-2 text-[25px] leading-snug">
          개인정보
          <br />
          처리방침
        </h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/60">
          {SITE_CONFIG.brand.name}은 얼굴 사진을 최소한으로만 다루고, 저장하지 않습니다.
        </p>
        <p className="mt-1 text-[11.5px] text-white/45">
          시행일자: 2026년 12월 21일 ·{" "}
          <Link
            href="/terms"
            className="underline decoration-white/25 underline-offset-2 hover:text-white/70"
          >
            이용약관 보기
          </Link>
        </p>
      </div>

      <div className="mt-5 space-y-3">
        {SECTIONS.map((section) => (
          <section key={section.title} className="glass p-4">
            <h2 className="text-[13.5px] font-extrabold text-gold-soft">{section.title}</h2>
            <div className="mt-2 space-y-2">
              {section.body.map((paragraph) => (
                <p key={paragraph} className="text-[12.5px] leading-relaxed text-white/70">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <Link href="/reading" className="btn-primary mt-6">
        ✦ 무료로 내 관상 보기
      </Link>

      <SiteFooter />
      </AutoTranslate>
    </div>
  );
}
