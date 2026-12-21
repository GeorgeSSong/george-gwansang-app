# 🔮 관상랩 (Gwansang Lab) — AI 관상 · 사주 무료 체험 웹앱

얼굴 사진 한 장과 생년월일로 **AI 관상(삼정·이목구비·동물상)** 과 **사주 팔자**를 함께 읽어
재물운·연애운·직장·사업운·올해 대운을 무료로 풀어주는 모바일 우선 Next.js 웹앱입니다.

- 프레임워크: **Next.js 16 (App Router) + React 19 + Tailwind CSS v4 + TypeScript**
- 배포: Vercel (Next.js 제로 설정)
- 저장소: `GeorgeSSong/george-gwansang-app`
- 서비스 주소: https://gwansang-lab-kr.vercel.app

---

## ✨ 주요 기능

| 구분 | 내용 |
| --- | --- |
| 얼굴 사진 업로드 | 📱 모바일 카메라 셀카 바로 찍기(`capture="user"`) + 🖼️ 앨범 선택 둘 다 지원 |
| 뷰티 필터 엔진 (스노우/소다풍) | `src/lib/beautify.ts` 클라이언트 픽셀 엔진 — YCbCr 피부 마스크 + Guided Filter 엣지 보존 피부 스무딩(잡티·모공 정리, 눈·눈썹·입술선 보존) + 이목구비 Unsharp Mask/Clarity + 프리셋별 톤 보정. 프리셋: ✨ 화사(여성 기본) / 💎 선명(남성 기본) / 🌟 내추럴(미선택 기본) / 원본 — 성별 선택 시 자동 적용, 미리보기·결과 사진 스트립 칩으로 언제든 전환. AI 분석에는 항상 보정 전 원본(압축본)을 전송하며, 선택한 프리셋은 sessionStorage에 보관되어 결과 페이지·공유 카드(canvas)에 동일 적용 |
| 자동 리사이즈·압축 | 업로드 전 브라우저 canvas에서 **최대 변 768px 이하 · 300KB 이하 JPEG** 로 자동 압축 (EXIF 위치·촬영정보 제거) |
| 사람 얼굴 판별·반려 (2중 검증) | **1차 (클라이언트)** `src/lib/face-check.ts` — 사진 선택/촬영 직후 빈·단색 사진, 하늘·초록 위주 풍경 등 확실한 비인간 이미지만 보수적으로 컷(브라우저 `FaceDetector` 지원 시 활용, 정상 셀카 오탐 방지 최우선 · 오탐 시 "이 사진으로 계속" 가능). **2차 (서버 AI Vision)** `src/lib/openai.ts` — 전용 얼굴 판별 호출 + 관상 분석 응답의 `isHumanFace`/`rejectionReason` 필드로 동물·사물·풍경·음식·문서·캐릭터·얼굴 가림 사진을 422 `NOT_HUMAN_FACE`로 반려하고 결과를 지어내지 않음. `/reading`에서 결과 화면으로 넘어가지 않고 친절한 안내 + 다시 찍기/다른 사진 고르기 버튼을 바로 표시. `?demo=1` 데모 체험 모드는 기존처럼 사진 없이 정상 동작 |
| 동물상 | 기본 8종(고양이·강아지·여우·사슴·곰·토끼·호랑이·늑대)에만 머물지 않고, 사진의 눈매·하관·분위기에 맞는 세부 동물상(아기공룡상·사막여우상·티벳여우상·쿼카상·카피바라상·수달상·치타상·흑표범상·다람쥐상·햄스터상·오리상·부엉이상·백조상·시바견상·아기사자상·랫서판다상 등)까지 폭넓게 매칭하고, `animal.reason`은 위트 있는 한 줄 포인트로 작성 |
| 입력 정보 | 이름(닉네임)·성별·생년월일(양력/음력 + 윤달)·태어난 시간(모름 선택 가능)·관심 분야는 **모두 선택 입력** — 사진만 올려도 바로 관상 단독 분석이 진행됩니다(이름 공백 시 기본 호칭 "회원님", 생년월일 입력 시 사주 결합 풀이 추가) |
| 사주 정보 바로 입력 | 사진만으로 본 결과 화면 맨 위 강조 배너에서 이름·생년월일·음력/윤달·출생시간·성별만 입력하면, 방금 올린 사진(세션 보관 압축본)을 그대로 재사용해 사주 결합 리포트로 즉시 재분석 |
| 사진 처리 동의 | *"업로드된 얼굴 사진은 AI 관상 분석 직후 서버에서 즉시 폐기되며, 어디에도 저장되지 않습니다."* 명시 + 필수 체크 |
| AI 분석 API | `POST /api/analyze` — OpenAI Vision(`gpt-4o-mini` 기본, `OPENAI_API_KEY`)으로 사진 + 사주를 함께 분석해 구조화된 JSON 반환 |
| 사주 계산 | 한국천문연구원 음양력 데이터(`korean-lunar-calendar`)로 음력→양력 변환, 절기 기준 사주 팔자·오행 분포(`lunar-javascript`) 계산 후 AI 프롬프트에 반영 |
| 결과 리포트 | 한 줄 관상 타이틀, 관상 조화 지수, 동물상·기운·키워드, 이목구비 3대 포인트(눈·코·입·턱선), 삼정(상정·중정·하정) 균형, 재물운·연애운·직장·사업운·올해 운세·총운, 1개월~5년 운세 타임라인, 행운 팁. 생년월일을 입력한 경우에만 사주 팔자·오행 분포와 사주 × 관상 인사이트가 추가됩니다 |
| 유료 전환 훅 | **4단 유료 리포트**(무료 1개월 0원 → 3개월 운세 리포트 990원 → 6개월 운세 리포트 3,900원 → 1년 운세 리포트 6,900원 → 3·5년 대운 심층 리포트 팩 9,900원) 잠금 카드 미리보기 + **포트원 V2 간편결제(카카오페이·토스페이, 테스트 채널)**. 유료 리포트는 모두 "결제 즉시 1회 제공되는 디지털 콘텐츠"이며, 결제가 완료되면 해당 구간이 결과 화면에서 바로 열립니다. **상위 리포트 결제 시 하위 기간 리포트 자동 해금** — 3·5년 대운 심층 리포트 팩(9,900원) → 1년·6개월·3개월, 1년 운세 리포트(6,900원) → 6개월·3개월, 6개월 운세 리포트(3,900원) → 3개월까지 모두 열리며, 잠금 카드·가격표·결제 모달에 포함 안내 문구가 표시됩니다(`tiersUnlockedByPurchase`·`unlockingTierFor`·`getUnlockingPurchase`). **🌟 프리오픈 감사 이벤트**(`NEXT_PUBLIC_PREOPEN_FREE_3M=true`, 기본값) 동안에는 **3개월 운세 리포트(990원)도 전원 무료 공개** — 타임라인 1개월·3개월 모두 점수·흐름 그래프·핵심 조언·행동 팁 전체 표시, 3개월 카드에 `🌟 프리오픈 감사 이벤트`·취소선 `990원` → `0원 (전원 무료)` 배지. 결제 정식 오픈 시 `NEXT_PUBLIC_PREOPEN_FREE_3M=false` 한 줄로 다시 잠금 |
| 바이럴 공유 | 1080×1350 결과 카드 이미지 저장/공유(Web Share API → 미지원 시 다운로드, 선택한 뷰티 프리셋으로 보정된 사진 포함), 공유 링크 복사(요약만 URL에 인코딩), 카카오톡 채널·고객센터 안내 자리(config) |
| 데모 모드 | `OPENAI_API_KEY` 미설정 또는 `/reading?demo=1` 이면 입력값 기반 샘플 리포트를 반환해 UI/UX 즉시 체험 가능. 키가 있으면 실제 OpenAI Vision 호출 |
| 개인정보 | 사진·결과를 서버에 저장하지 않음. 결과·압축본 사진(미리보기·카드·보완 재분석용)은 현재 브라우저 탭 `sessionStorage` 에만 임시 보관 |

---

## 🗂 프로젝트 구조

```
george-gwansang-app/
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                 # 랜딩 (/, 히어로·3단계·특징·개인정보·가격표·FAQ)
│  │  ├─ reading/page.tsx         # 입력 폼 (/reading, ?demo=1 데모 체험)
│  │  ├─ result/page.tsx          # 결과 화면 (/result, ?d=공유요약)
│  │  ├─ privacy/page.tsx         # 개인정보처리방침 (/privacy)
│  │  ├─ terms/page.tsx           # 이용약관·환불·청약철회 규정 (/terms)
│  │  ├─ payment/redirect/page.tsx # 포트원 모바일 결제 복귀 (/payment/redirect)
│  │  ├─ api/analyze/route.ts     # AI 분석 API (POST /api/analyze)
│  │  ├─ layout.tsx / globals.css # 메타데이터·폰트(NanumSquareNeo·NanumMyeongjo)·테마
│  │  └─ icon.svg / not-found.tsx
│  ├─ components/
│  │  ├─ ReadingForm.tsx          # 사진 업로드·입력 폼·로딩 오버레이
│  │  ├─ ResultClient.tsx         # 결과/공유요약/빈 화면
│  │  ├─ result/ScoreRing.tsx     # 점수 링
│  │  ├─ result/PremiumLockCard.tsx # 유료 리포트 안내 카드
│  │  ├─ result/FortuneTimeline.tsx # 운세 타임라인(무료·잠금·결제 완료)
│  │  ├─ result/PaymentModal.tsx  # 포트원 V2 결제 모달(카카오페이·토스페이)
│  │  ├─ PaymentRedirectClient.tsx # 모바일 결제 복귀 처리
│  │  └─ SiteHeader / SiteFooter / BrandMark
│  ├─ config/site.ts              # 🔧 브랜드명·연락처·사업자정보·프리미엄·문구 설정 (한 곳에서 변경)
│  ├─ lib/
│  │  ├─ payment.ts               # 포트원 V2 결제 요청·구매 기록
│  │  ├─ timeline.ts              # 운세 타임라인 6구간·4단 유료 리포트 정의
│  │  ├─ saju.ts                  # 음력 변환 + 사주 팔자·오행 계산 (서버)
│  │  ├─ openai.ts                # OpenAI Vision 호출 + 프롬프트 (사람 얼굴 1차 판별 + 관상·사주 분석)
│  │  ├─ face-check.ts            # 클라이언트 1차 얼굴 검사(빈/단색·풍경·FaceDetector 보조)
│  │  ├─ face-rejection.ts        # 얼굴 반려 코드·안내 문구 공용
│  │  ├─ analysis-normalize.ts    # AI 응답 → AnalysisResult 보정
│  │  ├─ demo-analysis.ts         # 데모 리포트 생성기
│  │  ├─ image.ts                 # 클라이언트 768px·300KB 압축
│  │  ├─ share.ts / share-card.ts # 공유 링크 페이로드 · 결과 카드 canvas 렌더
│  │  ├─ storage.ts               # sessionStorage 임시 보관
│  │  └─ validation.ts / rate-limit.ts
│  └─ types/lunar-javascript.d.ts
├─ .env.example
├─ vercel.json
└─ README.md
```

---

## 🚀 로컬 실행

```bash
npm install
cp .env.example .env.local   # OPENAI_API_KEY 입력 (없으면 데모 모드로 동작)
npm run dev                  # http://localhost:3000
```

```bash
npm run typecheck            # TypeScript 검사
npm run build                # 프로덕션 빌드 (타입·빌드 에러 0건 검증)
npm run start                # 프로덕션 서버
```

---

## 🔧 환경변수

| 변수 | 필수 | 설명 |
| --- | --- | --- |
| `OPENAI_API_KEY` | 운영 필수 | OpenAI API 키. 비어 있으면 데모 모드로 동작 |
| `OPENAI_MODEL` | 선택 | 기본 `gpt-4o-mini` |
| `OPENAI_TIMEOUT_MS` | 선택 | 기본 `45000` |
| `OPENAI_BASE_URL` | 선택 | 기본 `https://api.openai.com/v1` (프록시·게이트웨이 사용 시에만 변경) |
| `NEXT_PUBLIC_SITE_URL` | 배포 시 권장 | 예: `https://gwansang-lab-kr.vercel.app` (공유 링크·OG 태그) |
| `NEXT_PUBLIC_BRAND_NAME` | 선택 | 기본 `관상랩` — 이름 변경 시 이 값만 수정 |
| `NEXT_PUBLIC_BRAND_NAME_EN` | 선택 | 기본 `Gwansang Lab` |
| `NEXT_PUBLIC_KAKAO_CHANNEL_URL` | 선택 | 카카오톡 채널 URL (비우면 "준비 중" 표시) |
| `NEXT_PUBLIC_CONTACT_EMAIL` | 선택 | 고객센터 이메일 |
| `NEXT_PUBLIC_PREMIUM_ALERT_URL` | 선택 | 프리미엄 출시 알림 신청 폼(구글폼 등) URL |
| `NEXT_PUBLIC_PREOPEN_FREE_3M` | 선택 | 기본 `true` — 🌟 프리오픈 감사 이벤트: 결제 오픈 전까지 3개월(990원) 운세 전원 무료 공개. `false`로 바꾸면 3개월 구간이 다시 유료 잠금으로 돌아갑니다 |
| `NEXT_PUBLIC_PORTONE_STORE_ID` | 결제 필수 | 포트원 대표상점 Store ID (`store-1738f4b9-81ac-4d3e-a461-40d472dbd30f`) |
| `NEXT_PUBLIC_PORTONE_CHANNEL_KEY_KAKAOPAY` | 결제 필수 | 포트원 카카오페이 채널키 (현재 테스트 채널 `channel-key-f60b6556-c723-4cdc-adb0-d45eebf1361e`) |
| `NEXT_PUBLIC_PORTONE_CHANNEL_KEY_TOSSPAY` | 결제 필수 | 포트원 토스페이 채널키 (테스트 V2 채널 `관상랩_토스페이_테스트_V2` `channel-key-12d0aebb-bb14-4cd8-89bc-af24320cab84`) |
| `NEXT_PUBLIC_PORTONE_TEST_MODE` | 선택 | 기본 `true` — 결제 모달에 테스트 결제 안내 표시. 실연동 채널로 바꿀 때 `false` |

> 브랜드명·문구·프리미엄 카피는 `src/config/site.ts` 에 모여 있어 코드 수정 없이 바꿀 수 있습니다.

---

## ☁️ Vercel 배포 준비

1. Vercel 대시보드 → **Add New Project** → `GeorgeSSong/george-gwansang-app` 저장소 Import
2. **Environment Variables** 에 아래 등록
   - `OPENAI_API_KEY` (필수)
   - `NEXT_PUBLIC_SITE_URL` (예: `https://gwansang-lab-kr.vercel.app`)
   - 선택: `NEXT_PUBLIC_KAKAO_CHANNEL_URL`, `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_PREMIUM_ALERT_URL`
3. Deploy — Next.js 프로젝트로 자동 인식됩니다. (`vercel.json` 최소 설정 포함)

CLI로 배포할 경우:

```bash
npx vercel login
npx vercel --prod
```

---

## 🔒 개인정보 처리 원칙

- 얼굴 사진은 브라우저에서 768px·300KB 이하 JPEG로 재인코딩(EXIF 제거) 후 분석 요청 시에만 전송
- 서버는 사진을 파일·DB·로그 어디에도 저장하지 않으며, 응답 후 메모리에서 폐기
- 화면·결과 카드의 뷰티 필터(화사·선명·내추럴)는 기기 안에서만 적용되며, AI 분석에는 보정 전 압축본이 사용됨
- 분석 결과와 압축본 사진은 서버에 저장하지 않고 브라우저 탭 `sessionStorage` 에만 임시 보관 (탭을 닫으면 사라짐)
- 공유 링크에는 한 줄 관상·점수·동물상·기운 요약만 포함 (사진·생년월일 등 미포함)
- 자세한 내용: `/privacy`

## ⚠️ 고지

관상·사주 해석은 전통 철학과 상징을 바탕으로 한 **재미·참고용 콘텐츠**이며, 의학적·법률적·재정적 의사결정의 근거가 아닙니다.
