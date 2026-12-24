/** 고민 털어놓기 상담권 상품 정의 — 서버(약관)·클라이언트 공용 */

export interface CounselPack {
  id: "single" | "triple";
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
    price: 3900,
    priceLabel: "3,900원",
    name: "상담 1회",
    orderName: "관상랩 고민 털어놓기 상담 1회 (디지털 콘텐츠)",
    note: "고민 하나를 깊게 읽어드려요",
  },
  {
    id: "triple",
    credits: 3,
    price: 9900,
    priceLabel: "9,900원",
    name: "상담 3회권",
    orderName: "관상랩 고민 털어놓기 상담 3회권 (디지털 콘텐츠)",
    note: "1회당 약 3,300원 · 고민이 생길 때마다",
  },
];

export type CounselPackId = CounselPack["id"];

export function counselPackById(id: string | null | undefined): CounselPack {
  return COUNSEL_PACKS.find((pack) => pack.id === id) ?? COUNSEL_PACKS[0];
}
