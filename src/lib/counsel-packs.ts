/** 유료 상품 정의 — 서버(약관)·클라이언트 공용. 타임라인은 무료, 유료 핵심은 고민상담+인연 얼굴. */

export interface CounselPack {
  id: "single" | "triple" | "extend";
  credits: number;
  price: number;
  priceLabel: string;
  name: string;
  orderName: string;
  note: string;
}

export const COUNSEL_PACKS: CounselPack[] = [
  {
    id: "single",
    credits: 1,
    price: 5900,
    priceLabel: "5,900원",
    name: "고민 1개, 10번 주고받기",
    orderName: "관상랩 고민상담 고민 1개 10번 주고받기 (디지털 콘텐츠)",
    note: "고민 하나를 10번 주고받으며 깊게 읽어드려요",
  },
  {
    id: "triple",
    credits: 3,
    price: 14900,
    priceLabel: "14,900원",
    name: "고민 3개, 각 10번 주고받기",
    orderName: "관상랩 고민상담 고민 3개 각 10번 주고받기 (디지털 콘텐츠)",
    note: "고민 1개당 약 4,967원 · 고민이 생길 때마다",
  },
  {
    id: "extend",
    credits: 1,
    price: 5900,
    priceLabel: "5,900원",
    name: "이 고민 이어서 10번 더 주고받기",
    orderName: "관상랩 고민상담 이어서 10번 더 주고받기 (디지털 콘텐츠)",
    note: "지금 고민 대화를 그대로 이어서 10번 더 주고받아요",
  },
];

export type CounselPackId = CounselPack["id"];

export function counselPackById(id: string | null | undefined): CounselPack {
  return COUNSEL_PACKS.find((pack) => pack.id === id) ?? COUNSEL_PACKS[0];
}

export interface SoulmatePack {
  id: "single" | "bundle";
  price: number;
  priceLabel: string;
  name: string;
  orderName: string;
  counselCredits: number;
  soulmateCredits: number;
  note: string;
}

export const SOULMATE_PACKS: SoulmatePack[] = [
  {
    id: "single",
    price: 2900,
    priceLabel: "2,900원",
    name: "관상 정밀분석으로 그린 나만의 인연 얼굴",
    orderName: "관상랩 나만의 인연 얼굴 그리기 (디지털 콘텐츠)",
    counselCredits: 0,
    soulmateCredits: 1,
    note: "내 관상·사주에 맞춰 인연 얼굴 1장을 새로 그려드려요",
  },
  {
    id: "bundle",
    price: 7900,
    priceLabel: "7,900원",
    name: "인연 얼굴 + 고민 1개, 10번 주고받기",
    orderName: "관상랩 인연 얼굴+고민상담 묶음 (디지털 콘텐츠)",
    counselCredits: 1,
    soulmateCredits: 1,
    note: "따로 사면 8,800원 · 묶으면 7,900원",
  },
];

export type SoulmatePackId = SoulmatePack["id"];

export function soulmatePackById(id: string | null | undefined): SoulmatePack {
  return SOULMATE_PACKS.find((pack) => pack.id === id) ?? SOULMATE_PACKS[0];
}

/**
 * 내 과거·미래 모습 보기 상품.
 * single 3,900원 = 내 모습(20~70대 선택) 1장 + 같은 나이대 인연 얼굴 재생성 + 1회 무료 재생성 포함.
 * bundle 8,900원 = single + 고민상담 고민 1개, 10번 주고받기 (따로 사면 9,800원).
 * 인연 얼굴만 재생성은 기존 SOULMATE_PACKS single 2,900원을 그대로 쓴다.
 */
export interface AgeTransformPack {
  id: "single" | "bundle";
  price: number;
  priceLabel: string;
  name: string;
  orderName: string;
  counselCredits: number;
  ageCredits: number;
  note: string;
}

export const AGE_TRANSFORM_PACKS: AgeTransformPack[] = [
  {
    id: "single",
    price: 3900,
    priceLabel: "3,900원",
    name: "나의 과거·미래 모습 보기",
    orderName: "관상랩 나의 과거·미래 모습 보기 (디지털 콘텐츠)",
    counselCredits: 0,
    ageCredits: 1,
    note: "내 사진으로 20~70대 모습 1장 + 같은 나이대 인연 얼굴 재생성 · 1회 무료 재생성 포함",
  },
  {
    id: "bundle",
    price: 8900,
    priceLabel: "8,900원",
    name: "나의 과거·미래 모습 보기 + 고민 1개, 10번 주고받기",
    orderName: "관상랩 내모습보기+고민상담 묶음 (디지털 콘텐츠)",
    counselCredits: 1,
    ageCredits: 1,
    note: "따로 사면 9,800원 · 묶으면 8,900원 · 1회 무료 재생성 포함",
  },
];

export type AgeTransformPackId = AgeTransformPack["id"];

export function ageTransformPackById(id: string | null | undefined): AgeTransformPack {
  return AGE_TRANSFORM_PACKS.find((pack) => pack.id === id) ?? AGE_TRANSFORM_PACKS[0];
}
