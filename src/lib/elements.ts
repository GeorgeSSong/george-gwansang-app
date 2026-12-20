import type { ElementKey } from "./types";

/** 오행 표시용 상수 (클라이언트·서버 공용, 무거운 의존성 없음) */
export const ELEMENT_ORDER: ElementKey[] = ["wood", "fire", "earth", "metal", "water"];

export const ELEMENT_KO: Record<ElementKey, string> = {
  wood: "목",
  fire: "화",
  earth: "토",
  metal: "금",
  water: "수",
};

export const ELEMENT_HANJA: Record<ElementKey, string> = {
  wood: "木",
  fire: "火",
  earth: "土",
  metal: "金",
  water: "水",
};
