import type { Metadata } from "next";
import Link from "next/link";
import { AutoTranslate } from "@/components/AutoTranslate";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { SITE_CONFIG } from "@/config/site";
import { AGE_TRANSFORM_PACKS, COUNSEL_PACKS, SOULMATE_PACKS } from "@/lib/counsel-packs";

export const metadata: Metadata = {
  title: "이용약관",
  description:
    "관상랩 서비스 이용약관 — 고민상담·인연 얼굴·나의 과거·미래 모습 보기 유료 결제, 환불·청약철회, 책임 사항을 안내합니다.",
};

const EFFECTIVE_DATE = "2026년 12월 21일";

export default function TermsPage() {
  const { business, brand } = SITE_CONFIG;
  const company = business.tradeName;
  const service = brand.name;
  const email = business.email;
  const phone = business.phone;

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
        <span className="label-eyebrow">TERMS OF SERVICE</span>
        <h1 className="section-title mt-2 text-[25px] leading-snug">이용약관</h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-white/60">
          시행일자: {EFFECTIVE_DATE}
        </p>
      </div>

      <div className="mt-5 space-y-3 text-[12.5px] leading-relaxed text-white/70">
        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제1조 (목적)</h2>
          <p className="mt-2">
            이 약관은 {company}(이하 &ldquo;회사&rdquo;라 합니다)가 제공하는 {service}(AI 관상·사주
            디지털 콘텐츠 서비스, 이하 &ldquo;서비스&rdquo;라 합니다)의 이용과 관련하여 회사와
            이용자 간의 권리, 의무 및 책임사항, 결제·환불·청약철회 등 필요한 사항을 규정함을
            목적으로 합니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제2조 (용어의 정의)</h2>
          <p className="mt-2">이 약관에서 사용하는 용어의 정의는 다음과 같습니다.</p>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
            <li>
              &ldquo;서비스&rdquo;란 구현되는 단말기(PC, 스마트폰, 태블릿 등 각종 유무선 장치를
              포함)와 관계없이 이용자가 이용할 수 있는 회사가 제공하는 AI 관상·사주 분석 및 운세
              리포트 콘텐츠를 의미합니다.
            </li>
            <li>
              &ldquo;이용자&rdquo;란 이 약관에 따라 회사가 제공하는 서비스를 받는 자를 말하며,
              회원가입 없이 서비스를 이용하는 비회원을 포함합니다.
            </li>
            <li>
              &ldquo;분석 결과&rdquo;란 이용자가 입력한 얼굴 사진·생년월일 등 정보를 바탕으로 회사가
              제공하는 관상·사주 리포트 및 운세 타임라인 콘텐츠를 의미합니다.
            </li>
            <li>
              &ldquo;디지털 콘텐츠&rdquo;란 회사가 유료로 제공하는 유료 운세 리포트 등 결제 즉시
              1회 제공되는 디지털 형태의 콘텐츠를 의미합니다.
            </li>
            <li>
              &ldquo;결제&rdquo;란 이용자가 유료 서비스를 이용하기 위하여 전자결제대행사(포트원,
              PG사)를 통해 결제하는 행위를 말합니다.
            </li>
          </ol>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제3조 (약관의 효력 및 변경)</h2>
          <p className="mt-2">
            이 약관은 웹사이트에 공지하거나 전자우편 등의 방법으로 이용자에게 공지됨으로써, 공지된
            시점부터 그 효력이 발생합니다.
          </p>
          <p className="mt-2">
            관련 법령에 위배되지 않는 범위 안에서 회사는 이 약관을 개정할 수 있으며, 개정된 약관은
            적용 일자 및 개정사유를 명시하여 웹사이트에 그 적용 일자 7일 이전부터 공지합니다. 다만,
            이용자에게 불리하게 약관 내용을 변경하는 경우에는 최소한 30일 이상의 사전 유예기간을
            두고 공지합니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제4조 (약관 외 준칙)</h2>
          <p className="mt-2">
            이 약관에서 정하지 아니한 사항에 대해서는 관련 법령 또는 회사가 정한 개별약관,
            운영정책 및 규칙 등의 규정에 따릅니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제5조 (이용자에 대한 통지)</h2>
          <p className="mt-2">
            회사는 이 약관에 별도 규정이 없는 한 이용자에게 전자우편, 문자메시지, 푸시 알림 등의
            전자적 수단을 이용하여 통지할 수 있습니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제6조 (이용계약의 체결)</h2>
          <p className="mt-2">
            무료 서비스는 별도의 회원가입 없이 이용할 수 있으며, 유료 서비스의 이용계약은 이용자가
            결제 화면에서 상품·가격·환불 규정을 확인하고 결제를 완료하는 때 체결됩니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제7조 (서비스의 제공)</h2>
          <p className="mt-2">
            회사의 서비스는 연중무휴, 1일 24시간 제공을 원칙으로 하며, 시스템 점검·장애 등 부득이한
            경우 일부 또는 전부의 제공이 일시 중단될 수 있습니다.
          </p>
          <p className="mt-2">회사가 제공하는 서비스의 내용은 다음과 같습니다.</p>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
            <li>얼굴 사진 기반 AI 관상(삼정·이목구비·동물상) 분석</li>
            <li>생년월일 기반 사주 팔자·오행 분석 및 관상 결합 풀이</li>
            <li>1개월 무료 운세 타임라인 및 유료 디지털 운세 리포트 제공</li>
            <li>결과 카드 저장·공유 등 부가 기능</li>
          </ol>
          <p className="mt-2">
            유료 디지털 리포트는 결제가 완료되는 즉시 1회 제공되며, 이용자는 해당 결과 화면에서
            콘텐츠를 열람할 수 있습니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제8조 (개인정보보호)</h2>
          <p className="mt-2">
            회사는 이용자의 개인정보를 중요시하며, 개인정보보호법 등 관련 법규를 준수합니다. 회사는{" "}
            <Link
              href="/privacy"
              className="underline decoration-white/30 underline-offset-2 hover:text-white/90"
            >
              개인정보처리방침
            </Link>
            을 통하여 이용자가 제공하는 정보가 어떠한 용도와 방식으로 처리되는지 안내합니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">
            제9조 (서비스의 성격 및 인공지능 결과의 신뢰성)
          </h2>
          <p className="mt-2">
            회사가 제공하는 서비스는 전통 관상학·사주철학과 상징을 바탕으로 한 오락·참고용
            콘텐츠이며, 과학적·의학적·법률적·재정적 조언이 아닙니다. 이용자는 분석 결과를 참고
            자료로만 활용하여야 하며, 이를 근거로 중요한 의사결정을 하여서는 안 됩니다.
          </p>
          <p className="mt-2">
            회사는 인공지능이 생성한 모든 결과에 대하여 정확성, 적중률, 만족도를 보장하지 않습니다.
            분석 결과의 정확성이나 적중률에 대한 주관적 불만족은 서비스의 하자에 해당하지 않으며,
            제11조에서 정한 경우를 제외하고 환불 사유가 되지 않습니다.
          </p>
          <p className="mt-2">
            동일한 인공지능 엔진을 사용하더라도 결과 생성 시마다 세부 문구가 달라질 수 있습니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">
            제10조 (유료서비스 및 결제)
          </h2>
          <p className="mt-2">
            회사가 제공하는 유료 서비스는 모두 결제 즉시 제공되는 디지털 콘텐츠(고민상담·인연 얼굴 그리기·나의 과거·미래 모습 보기)이며, 이용 기간 동안 반복 제공되는 구독 상품이 아닙니다.
          </p>

          <p className="mt-2">
            운세 타임라인(1개월·3개월·1년·3년)은 무료로 공개됩니다. 유료 상품은 고민상담,
            인연 얼굴 그리기, 나의 과거·미래 모습 보기이며, 아래 가격(부가세 포함)으로 결제 즉시 제공되는 디지털 콘텐츠입니다.
          </p>
          <div className="mt-2.5 overflow-hidden rounded-xl border border-white/12">
            <div className="grid grid-cols-[1fr_auto] gap-2 bg-white/[0.06] px-3 py-2 text-[11px] font-extrabold text-white/80">
              <span>유료 디지털 콘텐츠</span>
              <span>가격 (부가세 포함)</span>
            </div>
            {COUNSEL_PACKS.map((pack) => (
              <div key={pack.id} className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-white/8 px-3 py-2 text-[11.5px]">
                <span className="font-bold text-white/80">
                  고민상담 {pack.name}
                  <span className="mt-0.5 block text-[10px] font-normal text-white/45">
                    결제 즉시 제공 · 디지털 콘텐츠 · {pack.note}
                  </span>
                </span>
                <span className="text-right font-extrabold text-gold-soft">{pack.priceLabel}</span>
              </div>
            ))}
            {AGE_TRANSFORM_PACKS.map((pack) => (
              <div key={`age-${pack.id}`} className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-white/8 px-3 py-2 text-[11.5px]">
                <span className="font-bold text-white/80">
                  {pack.name}
                  <span className="mt-0.5 block text-[10px] font-normal text-white/45">
                    결제 즉시 제공 · 디지털 콘텐츠 · {pack.note} · AI가 그린 가상 이미지
                  </span>
                </span>
                <span className="text-right font-extrabold text-gold-soft">{pack.priceLabel}</span>
              </div>
            ))}
            {SOULMATE_PACKS.map((pack) => (
              <div key={pack.id} className="grid grid-cols-[1fr_auto] items-center gap-2 border-t border-white/8 px-3 py-2 text-[11.5px]">
                <span className="font-bold text-white/80">
                  {pack.name}
                  <span className="mt-0.5 block text-[10px] font-normal text-white/45">
                    결제 즉시 제공 · 디지털 콘텐츠 · {pack.note} · 실제 사람이 아닌 가상 이미지
                  </span>
                </span>
                <span className="text-right font-extrabold text-gold-soft">{pack.priceLabel}</span>
              </div>
            ))}
          </div>
          <p className="mt-2">
            무료로 보여주는 인연 얼굴은 동물상에 매칭되는 샘플 이미지이며, 유료 결제 시
            관상 정밀분석으로 나만의 인연 얼굴을 새로 그려드립니다. 그린 이미지가 마음에
            들지 않으면 1회 무료로 재생성할 수 있습니다. 유료로 다시 그릴 때마다 무료
            재생성 1회가 새로 지급되며, 무료 재생성을 모두 쓴 뒤의 재생성은 추가 결제가 필요합니다.
          </p>
          <p className="mt-2">
            나의 과거·미래 모습 보기는 이용자의 사진으로 20대부터 70대까지 선택한 나이대의
            모습을 AI로 그려드리는 상품으로, 같은 나이대 인연 얼굴(60대까지) 재생성과
            1회 무료 재생성이 포함됩니다. 무료 재생성으로 다시 볼 때도 내 모습과 같은
            나이대 인연 얼굴을 함께 다시 그려드립니다. 생성된 이미지는 실제 과거·미래
            모습을 보장하는 것이 아닌 AI 가상 이미지입니다.
          </p>

          <p className="mt-2">
            결제 방법은 포트원을 통한 카카오페이·토스페이 등 간편결제를 원칙으로 하며, 기타 회사가
            제공·안내하는 결제 수단을 사용할 수 있습니다. 결제 시점의 가격과 상품명은 결제 화면에
            표시된 내용에 따릅니다.
          </p>
          <p className="mt-2">
            이용자가 결제를 위하여 입력한 정보에 대한 책임은 이용자에게 있습니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">
            제10조의2 (이용자의 의무)
          </h2>
          <p className="mt-2">
            이용자는 서비스 이용 시 정확한 정보(생년월일, 출생 시간 등)를 입력하여야 하며, 부정확한
            정보 입력으로 인한 분석 결과의 오류에 대해서는 회사가 책임지지 않습니다.
          </p>
          <p className="mt-2">
            이용자는 서비스를 통해 제공받은 분석 결과를 회사의 사전 서면 동의 없이 복제, 배포,
            출판, 방송, 상업적 목적으로 이용하거나 제3자에게 제공하여서는 안 됩니다.
          </p>
        </section>

        <section id="delivery" className="glass scroll-mt-4 p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">
            제10조의3 (디지털 콘텐츠의 제공 방법·제공 기간 및 배송비)
          </h2>
          <p className="mt-2">
            회사의 유료 서비스는 실물 상품이 아닌 디지털 콘텐츠로, 실물의 배송은 이루어지지
            않습니다.
          </p>
          <p className="mt-2">
            제공 방법: 이용자가 결제를 완료하면 별도의 배송 절차 없이 즉시 웹사이트 결과 화면을
            통해 해당 유료 리포트가 1회 제공됩니다.
          </p>
          <p className="mt-2">
            제공 기간(배송 기간): 결제 완료 시점에 제공이 완료되며, 결제일로부터 1년 이내에
            제공이 완료되는 디지털 콘텐츠입니다.
          </p>
          <p className="mt-2">
            배송비: 디지털 콘텐츠이므로 배송비는 없습니다(0원).
          </p>
        </section>

        <section id="refund" className="glass scroll-mt-4 p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">
            제11조 (환불 및 청약철회)
          </h2>
          <p className="mt-2">
            이용자는 회사에 환불(결제 취소·청약철회)을 요구할 수 있으며, 환불은 회사가 안내하는
            정책 및 방법에 따라 진행됩니다.
          </p>
          <p className="mt-2">
            회사의 유료 리포트는 결제 즉시 제공되는 디지털 콘텐츠입니다. 이용자가 결제 후 아직
            리포트를 확인하지 않은 경우(결과 화면에서 해당 유료 리포트를 열람하지 않은 경우)
            결제일로부터 7일 이내에 회사에 결제 취소(계약 해지)를 요청할 수 있습니다.
          </p>
          <p className="mt-2">
            유료 리포트를 확인한 경우(결제 즉시 제공되는 디지털 콘텐츠를 1회 이상 열람한 경우)에는
            「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항 제5호에 따라 청약철회가
            제한됩니다. 이용자는 결제 시 이에 대한 동의를 완료한 것으로 간주합니다.
          </p>
          <p className="mt-2">
            본 서비스는 관상·사주 기반 오락·참고용 콘텐츠로서, 분석 결과의 정확성·적중률·만족도에
            대한 주관적 불만족은 환불 사유에 해당하지 않습니다. (제9조 참조)
          </p>
          <p className="mt-2">다만, 다음 각 호에 해당하는 경우 전액 환불이 가능합니다.</p>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5">
            <li>결제 후 시스템 오류로 인해 유료 리포트가 정상적으로 제공되지 않은 경우</li>
            <li>결제 금액이 표시 금액과 상이하게 청구된 경우</li>
            <li>동일 상품에 대해 중복 결제가 이루어진 경우</li>
          </ol>
          <p className="mt-2">
            회사는 환불 의무가 발생한 날로부터 3영업일 내에 환불절차를 진행합니다. 환불(취소)
            요청은 고객센터 전화({phone}, {business.customerServiceHours}) 또는 이메일(
            <a
              href={`mailto:${email}`}
              className="underline decoration-white/30 underline-offset-2 hover:text-white/90"
            >
              {email}
            </a>
            )로 접수할 수 있습니다. 결제 수단에 따른 환불 시점은 각 PG사·카드사의 처리 기준에
            따릅니다.
          </p>
          <p className="mt-2">
            환불이 완료되면 해당 결제에 연결된 유료 리포트 열람 권한이 즉시 종료됩니다. 이미
            열람·저장(캡처·복사 등)한 내용까지 회수할 수는 없으며, 환불 이후 서비스 내 재열람은
            제공되지 않습니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">
            제12조 (데이터 보관 및 파기)
          </h2>
          <p className="mt-2">
            회사는 얼굴 사진과 분석 결과를 서버에 저장하지 않으며, 분석 결과는 이용 중인 브라우저
            브라우저 저장소에 30일간 보관되고 기간이 지나면 파기됩니다. 다만, 결제 관련 기록은
            전자상거래 등 관련 법령에 따라 별도 보관합니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">제13조 (면책사항)</h2>
          <p className="mt-2">
            회사는 천재지변 또는 이에 준하는 불가항력으로 인하여 서비스를 제공할 수 없는 경우에는
            책임을 부담하지 아니합니다.
          </p>
          <p className="mt-2">
            회사는 이용자가 서비스를 이용하며 기대하는 수익을 얻지 못한 것에 대하여 책임을 지지
            않으며, 분석 결과를 바탕으로 한 의사결정에 대한 책임은 이용자에게 있습니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">
            제14조 (관할법원 및 준거법)
          </h2>
          <p className="mt-2">
            서비스와 관련하여 분쟁이 발생한 경우 관할법원은 회사 소재지 관할법원으로 정하며,
            준거법은 대한민국의 법령을 적용합니다.
          </p>
        </section>

        <section className="glass p-4">
          <h2 className="text-[13.5px] font-extrabold text-gold-soft">부칙</h2>
          <p className="mt-2">이 약관은 {EFFECTIVE_DATE}부터 시행합니다.</p>
        </section>

        {/* 사업자 정보 */}
        <section className="glass p-4 text-[11.5px] text-white/55">
          <h2 className="text-[13px] font-extrabold text-white/80">사업자 정보</h2>
          <p className="mt-2">
            상호: {business.tradeName} · 대표자: {business.representative} · 사업자등록번호:{" "}
            {business.businessRegistrationNumber} · 통신판매업신고번호:{" "}
            {business.mailOrderReportNumber}
          </p>
          <p className="mt-1">주소: {business.address}</p>
          <p className="mt-1">
            고객센터: {business.phone} ({business.customerServiceHours}) · 이메일: {email}
          </p>
        </section>
      </div>

      <Link href="/reading" className="btn-primary mt-6">
        ✦ 무료로 내 관상 보기
      </Link>

      <SiteFooter />
      </AutoTranslate>
    </div>
  );
}
