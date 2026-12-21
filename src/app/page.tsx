import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SITE_CONFIG } from "@/config/site";
import { PAID_TIER_ORDER, TIMELINE_TIERS } from "@/lib/timeline";

const STEPS = [
  {
    no: "01",
    title: "셀카 한 장",
    desc: "카메라로 바로 찍거나 앨범에서 선택해요. 사진은 768px·300KB 이하로 자동 압축되고, ✨ 화사 / 💎 선명 / 🌟 내추럴 뷰티 필터로 원하는 느낌을 골라 볼 수 있어요.",
  },
  {
    no: "02",
    title: "이름·생년월일은 선택",
    desc: "사진만 올려도 바로 관상 분석이 시작돼요. 이름·생년월일(양력·음력)·태어난 시간(모름 가능)을 넣으면 사주 결합 풀이가 더해져요.",
  },
  {
    no: "03",
    title: "관상 × 사주 리포트",
    desc: "AI가 얼굴의 삼정과 이목구비를 읽어 한 줄 관상부터 운세 타임라인까지 풀어드려요. 생년월일을 넣으면 사주 팔자까지 결합해요.",
  },
];

const HIGHLIGHTS = [
  {
    emoji: "🔮",
    title: "한 줄 관상 & 동물상",
    desc: "관상 조화 지수, 나만의 동물상, 기운 키워드를 카드로 정리해 드려요.",
  },
  {
    emoji: "👁️",
    title: "이목구비 3대 포인트",
    desc: "눈·눈썹, 코·입, 턱선과 상정·중정·하정 삼정 균형을 관상학으로 해석해요.",
  },
  {
    emoji: "🧭",
    title: "사주와 결합한 운세",
    desc: SITE_CONFIG.preopen.free3m
      ? "사주 팔자·오행 분포를 관상과 엮어 재물운·연애운·직장·사업운·올해 대운을 알려드려요. 지금은 프리오픈 감사 이벤트로 3개월 운세 타임라인까지 무료!"
      : "사주 팔자·오행 분포를 관상과 엮어 재물운·연애운·직장·사업운·올해 대운을 알려드려요.",
  },
  {
    emoji: "📸",
    title: "결과 카드 저장 · 공유",
    desc: "인스타그램 스토리·카톡 공유에 좋은 세로형 결과 카드를 이미지로 저장할 수 있어요.",
  },
];

const FAQS = [
  {
    q: "정말 무료인가요?",
    a: SITE_CONFIG.preopen.free3m
      ? "네. 지금은 🌟 프리오픈 감사 이벤트로 3개월 운세 리포트(990원)까지 전원 무료로 열어드려요. 이어지는 6개월 운세 리포트(3,900원) · 1년 운세 리포트(6,900원) · 3·5년 대운 심층 리포트 팩(9,900원)은 카카오페이·토스페이로 결제 즉시 1회 제공되는 디지털 콘텐츠이며, 결제하면 결과 화면에서 바로 열려요."
      : "네. 얼굴 관상과 사주 요약, 1개월 운세 리포트는 무료로 받아볼 수 있어요. 더 긴 기간의 운세는 3개월 운세 리포트(990원) · 6개월 운세 리포트(3,900원) · 1년 운세 리포트(6,900원) · 3·5년 대운 심층 리포트 팩(9,900원)으로 카카오페이·토스페이 결제 즉시 1회 제공돼요.",
  },
  {
    q: "유료 리포트는 어떤 상품인가요?",
    a: "모든 유료 리포트는 결제 즉시 1회 제공되는 디지털 운세 리포트 콘텐츠예요. 3개월·6개월·1년·3·5년 중 선택한 기간의 운세 타임라인을 결제 직후 바로 보여드리며, 이용 기간 동안 반복 제공되는 구독이나 이용권 상품이 아니에요. 상위 리포트를 결제하면 하위 기간 리포트도 모두 함께 열려요 — 3·5년 대운 심층 리포트 팩 결제 시 1년·6개월·3개월, 1년 운세 리포트 결제 시 6개월·3개월, 6개월 운세 리포트 결제 시 3개월 리포트가 함께 제공됩니다.",
  },
  {
    q: "결제한 리포트는 환불·청약철회가 되나요?",
    a: "유료 리포트는 결제 즉시 제공되는 디지털 콘텐츠로, 리포트를 아직 열람하지 않은 경우 결제일부터 7일 이내 결제 취소를 요청할 수 있어요. 리포트를 열람한 뒤에는 청약철회가 제한되며, 다만 시스템 오류로 리포트가 제공되지 않았거나 결제 금액이 표시 금액과 다르거나 중복 결제된 경우에는 전액 환불해 드려요. 자세한 내용은 이용약관 제11조(환불 및 청약철회)를 확인해 주세요.",
  },
  {
    q: "얼굴 사진은 어디에 저장되나요?",
    a: "업로드된 사진은 AI 분석을 위해 전송된 뒤 서버에서 즉시 폐기되며, 서버·데이터베이스 어디에도 저장되지 않습니다. 브라우저에서 리사이즈·압축할 때 위치정보 같은 EXIF 메타데이터도 함께 지워집니다.",
  },
  {
    q: "사주는 어떻게 계산하나요?",
    a: "한국천문연구원 음양력 데이터 기반 라이브러리로 음력→양력을 변환하고, 절기 기준으로 년·월·일·시주와 오행 분포를 계산한 뒤 AI 해석과 결합합니다. 태어난 시간을 모르면 시주를 제외하고 분석해요.",
  },
  {
    q: "생년월일을 꼭 넣어야 하나요?",
    a: "아니요. 얼굴 사진 한 장만 올려도 관상철학(이목구비·기운·동물상·운세 타임라인) 풀이를 바로 받아볼 수 있어요. 이름·생년월일·태어난 시간은 모두 선택이며, 생년월일을 넣으면 사주 팔자·오행 결합 풀이가 추가돼요. 결과 화면에서도 사주 정보만 바로 더 입력해 다시 풀 수 있어요.",
  },
  {
    q: "결과가 과학적으로 정확한가요?",
    a: "관상·사주 해석은 전통 철학과 상징을 바탕으로 한 재미·참고용 콘텐츠입니다. 의학·법률·투자 등 중요한 결정의 근거로 사용하지 마세요.",
  },
];

function FaceEmblem() {
  return (
    <div className="relative mx-auto flex h-[190px] w-[190px] items-center justify-center">
      <div className="absolute inset-0 rounded-full bg-violet-500/25 blur-3xl" aria-hidden="true" />
      <svg viewBox="0 0 200 200" className="relative h-full w-full float-slow" aria-hidden="true">
        <defs>
          <linearGradient id="ring" x1="0" y1="0" x2="200" y2="200" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#a78bfa" />
            <stop offset="0.55" stopColor="#f2c66d" />
            <stop offset="1" stopColor="#8b5cf6" />
          </linearGradient>
          <radialGradient id="core" cx="50%" cy="42%" r="60%">
            <stop offset="0" stopColor="#3b2a6d" stopOpacity="0.9" />
            <stop offset="1" stopColor="#120b28" stopOpacity="0.95" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="86" fill="url(#core)" stroke="url(#ring)" strokeWidth="1.6" />
        <circle cx="100" cy="100" r="72" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="2 6" />
        {/* 삼정 구역 */}
        <path d="M 46 76 A 60 60 0 0 1 154 76" fill="none" stroke="rgba(255,227,168,0.55)" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M 40 100 L 160 100" stroke="rgba(196,181,253,0.35)" strokeWidth="1" strokeDasharray="3 5" />
        <path d="M 46 124 A 60 60 0 0 0 154 124" fill="none" stroke="rgba(167,139,250,0.55)" strokeWidth="1.2" strokeLinecap="round" />
        {/* 상정·중정·하정 라벨 */}
        <text x="174" y="66" fontSize="9" fontWeight="700" fill="rgba(255,227,168,0.9)" fontFamily="'NanumSquareNeo',sans-serif">상정</text>
        <text x="174" y="103" fontSize="9" fontWeight="700" fill="rgba(255,255,255,0.65)" fontFamily="'NanumSquareNeo',sans-serif">중정</text>
        <text x="174" y="140" fontSize="9" fontWeight="700" fill="rgba(196,181,253,0.9)" fontFamily="'NanumSquareNeo',sans-serif">하정</text>
        <line x1="158" y1="63" x2="171" y2="63" stroke="rgba(255,255,255,0.25)" strokeWidth="0.8" />
        <line x1="158" y1="100" x2="171" y2="100" stroke="rgba(255,255,255,0.25)" strokeWidth="0.8" />
        <line x1="158" y1="137" x2="171" y2="137" stroke="rgba(255,255,255,0.25)" strokeWidth="0.8" />
        <text x="100" y="117" textAnchor="middle" fontSize="52" fontWeight="800" fill="url(#ring)" fontFamily="'NanumMyeongjo',serif">{SITE_CONFIG.brand.mark}</text>
        <text x="42" y="38" fontSize="14" fill="rgba(255,227,168,0.9)">✦</text>
        <text x="150" y="168" fontSize="11" fill="rgba(196,181,253,0.85)">✦</text>
        <text x="30" y="140" fontSize="8" fill="rgba(255,255,255,0.5)">✧</text>
      </svg>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="app-shell">
      <SiteHeader
        right={
          <Link
            href="/reading"
            className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[12px] font-bold text-white/85"
          >
            무료 체험
          </Link>
        }
      />

      {/* 🌟 프리오픈 감사 이벤트 배너 */}
      {SITE_CONFIG.preopen.free3m ? (
        <section className="mt-4 rounded-2xl border border-gold/45 bg-linear-to-r from-gold/15 via-violet-500/10 to-gold/10 px-4 py-3 text-center fade-up">
          <p className="text-[12.5px] font-extrabold leading-relaxed text-gold-soft">
            {SITE_CONFIG.preopen.banner}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/65">
            {SITE_CONFIG.preopen.notice}
          </p>
        </section>
      ) : null}

      {/* HERO */}
      <section className="relative mt-8 text-center">
        <div className="fade-up">
          <span className="label-eyebrow">
            AI GWANSANG × SAJU · {SITE_CONFIG.preopen.free3m ? "PRE-OPEN 3개월 무료" : "FREE"}
          </span>
          <h1 className="section-title mt-3 text-[30px] leading-[1.32] text-shadow-glow">
            얼굴에 새겨진 기운을,
            <br />
            별빛처럼 읽어드려요
          </h1>
          <p className="mx-auto mt-3 max-w-[300px] text-[13.5px] leading-relaxed text-white/70">
            {SITE_CONFIG.brand.name}은 AI가 얼굴 사진만으로도 관상을 읽어드리고, 생년월일을
            넣으면 사주와 결합해 나만의 운세를 풀어주는 무료 체험 서비스예요.
            {SITE_CONFIG.preopen.free3m ? (
              <>
                {" "}지금은 <strong className="text-gold-soft">프리오픈 기념 3개월까지 무료</strong>!
              </>
            ) : null}
          </p>
        </div>

        <div className="fade-up-delay mt-5">
          <FaceEmblem />
        </div>

        <div className="fade-up-delay-2 mt-6 space-y-3">
          <Link href="/reading" className="btn-primary">
            ✦ 내 관상·사주 무료로 보기
          </Link>
          <Link
            href="/reading?demo=1"
            className="btn-ghost w-full"
          >
            사진 없이 데모로 먼저 체험하기
          </Link>
          <p className="pt-1 text-[11px] font-semibold text-white/45">
            {SITE_CONFIG.preopen.free3m
              ? "프리오픈 기념 3개월(990원) 운세 전원 무료 · 가입 없음 · 카드 등록 없음"
              : "가입 없음 · 카드 등록 없음 · 사진은 분석 직후 즉시 폐기"}
          </p>
        </div>
      </section>

      {/* 3 STEPS */}
      <section className="mt-12">
        <div className="star-divider">HOW IT WORKS</div>
        <h2 className="section-title mt-4 text-center text-[21px]">3단계면 끝나요</h2>
        <ol className="mt-5 space-y-3">
          {STEPS.map((step) => (
            <li key={step.no} className="glass flex gap-4 p-4">
              <span className="font-serif text-[22px] font-extrabold leading-none text-gold/90">
                {step.no}
              </span>
              <div>
                <h3 className="text-[14.5px] font-extrabold text-white">{step.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-white/65">{step.desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* HIGHLIGHTS */}
      <section className="mt-12">
        <div className="star-divider">YOUR REPORT</div>
        <h2 className="section-title mt-4 text-center text-[21px]">리포트에서 알려드려요</h2>
        <div className="mt-5 grid grid-cols-2 gap-3">
          {HIGHLIGHTS.map((item) => (
            <div key={item.title} className="glass p-4">
              <span className="text-[22px]" aria-hidden="true">
                {item.emoji}
              </span>
              <h3 className="mt-2 text-[13.5px] font-extrabold text-white">{item.title}</h3>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/60">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* PRIVACY */}
      <section className="mt-10 glass-strong p-5">
        <span className="label-eyebrow">PRIVACY FIRST</span>
        <h2 className="section-title mt-2 text-[18px]">사진은 어디에도 저장되지 않아요</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/70">
          {SITE_CONFIG.legal.photoNotice} 분석 결과도 서버 DB가 아닌 현재 브라우저 탭에만
          임시로 보관돼요.
        </p>
        <ul className="mt-3 space-y-1.5 text-[12px] text-white/65">
          <li className="flex gap-2">
            <span className="text-lilac">✦</span> 브라우저에서 768px·300KB 이하로 자동 압축
          </li>
          <li className="flex gap-2">
            <span className="text-lilac">✦</span> 리사이즈 과정에서 위치·촬영정보(EXIF) 자동 제거
          </li>
          <li className="flex gap-2">
            <span className="text-lilac">✦</span> 회원가입·로그인 없이 바로 체험
          </li>
        </ul>
      </section>

      {/* 유료 운세 리포트 — 확정 가격표 */}
      <section className="mt-6 gold-frame p-5" aria-label="유료 운세 리포트 가격표">
        <div className="flex items-center justify-between">
          <span className="label-eyebrow">PRICE GUIDE</span>
          <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[10px] font-bold text-gold-soft">
            결제 즉시 열람
          </span>
        </div>
        <h2 className="section-title mt-2 text-[18px]">
          유료 운세 리포트 확정 가격표
        </h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/65">
          {SITE_CONFIG.preopen.free3m
            ? "지금은 🌟 프리오픈 감사 이벤트로 3개월 운세 리포트까지 무료로 열려 있어요. 더 긴 기간의 운세는 아래 가격으로 결제 즉시 1회 제공되는 디지털 리포트예요."
            : "무료 1개월 운세에 이어, 더 긴 기간의 운세를 담은 디지털 리포트를 결제 즉시 1회 제공해 드려요."}
        </p>
        <ul className="mt-4 space-y-2">
          {PAID_TIER_ORDER.map((tier) => {
            const info = TIMELINE_TIERS[tier];
            const freeNow = SITE_CONFIG.preopen.free3m && tier === "lite";
            const goldTier = tier === "gold" || tier === "premium";
            return (
              <li
                key={tier}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                  freeNow
                    ? "border-mint/40 bg-mint/[0.08]"
                    : goldTier
                      ? "border-gold/35 bg-gold/[0.07]"
                      : "border-lilac/30 bg-violet-500/[0.08]"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold text-white">
                    {freeNow ? "🔓 " : "🔒 "}
                    {info.name}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-white/55">
                    {info.summary}
                  </p>
                </div>
                <span className="shrink-0 text-right text-[13.5px] font-extrabold text-gold-soft">
                  {freeNow ? (
                    <>
                      <span className="block text-[10.5px] font-normal text-white/40 line-through">
                        {info.priceLabel}
                      </span>
                      <span className="text-mint">0원 (프리오픈 무료)</span>
                    </>
                  ) : (
                    info.priceLabel
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 rounded-xl border border-mint/30 bg-mint/[0.07] px-3 py-2 text-[11px] font-bold leading-relaxed text-mint">
          🎁 상위 리포트를 결제하면 하위 기간 리포트도 모두 함께 열려요 — 1년 결제 시
          6개월·3개월 포함, 3·5년 팩 결제 시 6개월·1년·3개월 모두 포함.
        </p>
        <p className="mt-3 text-[10.5px] leading-relaxed text-white/45">
          모든 유료 리포트는 결제 즉시 1회 제공되는 디지털 콘텐츠이며, 카카오페이·토스페이로
          결제할 수 있어요. 결제·환불 및 청약철회 규정은{" "}
          <Link
            href="/terms#refund"
            className="underline decoration-white/25 underline-offset-2 hover:text-white/70"
          >
            이용약관 제11조
          </Link>
          를 확인해 주세요.
        </p>
      </section>

      {/* FAQ */}
      <section className="mt-12">
        <div className="star-divider">FAQ</div>
        <h2 className="section-title mt-4 text-center text-[21px]">자주 묻는 질문</h2>
        <div className="mt-5 space-y-2.5">
          {FAQS.map((faq) => (
            <details key={faq.q} className="glass group p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[13.5px] font-bold text-white/90">
                {faq.q}
                <span className="text-lilac transition-transform group-open:rotate-45">＋</span>
              </summary>
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-white/65">{faq.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mt-12 text-center">
        <p className="text-[13px] font-semibold text-white/70">
          오늘의 나를, 얼굴과 사주로 한번 읽어보세요.
        </p>
        <Link href="/reading" className="btn-primary mt-4">
          ✦ 무료로 내 관상 보기
        </Link>
        {SITE_CONFIG.preopen.free3m ? (
          <p className="mt-2 text-[11px] font-semibold text-gold-soft/80">
            🌟 프리오픈 감사 이벤트 · 3개월(990원) 운세 전원 무료
          </p>
        ) : null}
      </section>

      <SiteFooter />
    </div>
  );
}
