/**
 * 클라이언트 전용 스노우/소다 느낌 뷰티 필터 엔진.
 *
 * - AI 관상 분석 요청(/api/analyze)에는 항상 보정하지 않은 원본(압축본)을 보냅니다.
 * - 이 파일의 엔진은 "화면 미리보기 · 결과 페이지 · 결과 공유 카드(canvas)" 에만 쓰입니다.
 *
 * 파이프라인 (모두 클라이언트 canvas 픽셀 연산, 외부 라이브러리 없음):
 *   1) RGB → YCbCr 변환 후 피부색 범위(Cb/Cr/Y) + 중앙 가중치로 피부 마스크 계산
 *   2) Guided Filter(자기 유도 엣지 보존 필터)로 피부만 매끈하게:
 *      잡티·모공·피부결처럼 분산이 작은 결은 부드럽게 블렌딩하고,
 *      눈·눈썹·속눈썹·콧대·입술선처럼 분산이 큰 이목구비 엣지는 그대로 보존
 *   3) 밝기 미분(그라디언트) + 국소 명암으로 이목구비/윤곽 마스크를 만든 뒤
 *      Unsharp Mask + Clarity(미드 반경 대비)로 눈·눈썹·윤곽만 또렷하게
 *   4) 프리셋별 톤/혈색/광채 보정
 *      - radiant(✨ 화사): 맑은 피치·로즈 톤 리프트 + 부드러운 블룸 광채 + 생기 있는 혈색
 *      - sharp(💎 선명): 핑크기 없는 뉴트럴-쿨 톤 + 잡티 정리 + 이목구비·윤곽 입체감/선명도
 *      - natural(🌟 내추럴): 남녀 모두 자연스럽고 깔끔하게 보이는 균형 보정
 *      - original(원본): 무보정
 *
 * 속도: 768px(약 59만 픽셀) 기준 0.3초 이내에 끝나도록 적분 이미지 기반 O(N) 박스 필터만 사용합니다.
 */

import type { Gender } from "./types";

export type BeautyMode = "radiant" | "sharp" | "natural" | "original";
type ProcessedMode = Exclude<BeautyMode, "original">;

export interface BeautyPreset {
  id: BeautyMode;
  /** 칩에 보이는 짧은 라벨 */
  chip: string;
  /** 프리셋 이름 */
  name: string;
  /** 한 줄 설명 */
  tagline: string;
}

export const BEAUTY_PRESETS: readonly BeautyPreset[] = [
  {
    id: "radiant",
    chip: "✨ 화사",
    name: "화사뷰티",
    tagline: "맑은 피치·로즈 톤 피부 리프트 + 부드러운 광채와 생기 있는 혈색",
  },
  {
    id: "sharp",
    chip: "💎 선명",
    name: "샤프뷰티",
    tagline: "핑크기 없는 깨끗한 뉴트럴-쿨 톤 + 잡티 정리 + 또렷한 이목구비·윤곽",
  },
  {
    id: "natural",
    chip: "🌟 내추럴",
    name: "내추럴",
    tagline: "남녀 모두 자연스럽고 깔끔하게 잘 나와 보이는 균형 보정",
  },
  {
    id: "original",
    chip: "원본",
    name: "원본",
    tagline: "보정 없는 원본 사진",
  },
] as const;

const MODE_VALUES: ReadonlySet<string> = new Set(BEAUTY_PRESETS.map((p) => p.id));

export function isBeautyMode(value: unknown): value is BeautyMode {
  return typeof value === "string" && MODE_VALUES.has(value);
}

export function beautyPreset(mode: BeautyMode): BeautyPreset {
  return BEAUTY_PRESETS.find((p) => p.id === mode) ?? BEAUTY_PRESETS[2];
}

export function beautyChipLabel(mode: BeautyMode): string {
  return beautyPreset(mode).chip;
}

/** 성별 선택 시 자동으로 어울리는 기본 프리셋 */
export function defaultBeautyModeForGender(gender: Gender | string | null | undefined): BeautyMode {
  if (gender === "female") return "radiant";
  if (gender === "male") return "sharp";
  return "natural";
}

/* ------------------------------------------------------------------ */
/* 수학 헬퍼                                                           */
/* ------------------------------------------------------------------ */

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * 적분 이미지 기반 O(N) 박스 평균 필터 (경계는 가장자리 픽셀 복제).
 * 반경 안 픽셀 수로 나눈 평균을 dst에 씁니다. 입력/출력은 같은 배열이어도 됩니다.
 */
function createBoxMean(w: number, h: number) {
  const stride = w + 1;
  const integral = new Float64Array((w + 1) * (h + 1));
  return function* boxMean(
    src: Float32Array,
    radius: number,
    dst: Float32Array,
  ): Generator<void, void, void> {
    const r = Math.max(1, Math.round(radius));
    integral.fill(0);
    for (let y = 0; y < h; y += 1) {
      let rowSum = 0;
      const rowOff = y * w;
      const prevOff = y * stride;
      const curOff = (y + 1) * stride;
      for (let x = 0; x < w; x += 1) {
        rowSum += src[rowOff + x];
        integral[curOff + x + 1] = integral[prevOff + x + 1] + rowSum;
      }
      if ((y & 63) === 63) yield;
    }
    for (let y = 0; y < h; y += 1) {
      const y0 = y - r < 0 ? 0 : y - r;
      const y1 = y + r >= h ? h - 1 : y + r;
      const top = y0 * stride;
      const bottom = (y1 + 1) * stride;
      const rowH = y1 - y0 + 1;
      const rowOff = y * w;
      for (let x = 0; x < w; x += 1) {
        const x0 = x - r < 0 ? 0 : x - r;
        const x1 = x + r >= w ? w - 1 : x + r;
        const sum =
          integral[bottom + x1 + 1] -
          integral[top + x1 + 1] -
          integral[bottom + x0] +
          integral[top + x0];
        dst[rowOff + x] = sum / (rowH * (x1 - x0 + 1));
      }
      if ((y & 63) === 63) yield;
    }
  };
}

/* ------------------------------------------------------------------ */
/* 프리셋별 파라미터                                                   */
/* ------------------------------------------------------------------ */

interface ModeConfig {
  /** Guided Filter 반경(768px 기준 픽셀, 해상도에 비례해 스케일) */
  smoothRadius: number;
  /** Guided Filter 정규화 항(밝기 분산, 0~255 단위). 클수록 잡티를 더 매끈하게 */
  smoothEps: number;
  /** 피부 스무딩 블렌딩 강도 0~1 */
  smoothStrength: number;
  chromaRadius: number;
  chromaSmooth: number;
  /** 이목구비 마스크 바깥 전역 샤프닝 */
  sharpenGlobal: number;
  /** 눈·눈썹·입술선·윤곽 등 feature 영역 샤프닝 */
  featureSharpen: number;
  /** 중간 반경 로컬 대비(입체감/윤곽) */
  clarityAmount: number;
  /** 톤 커브: pow( v, curvePower ) */
  curvePower: number;
  /** 0.5 기준 대비 배율 */
  contrast: number;
  /** 피부 리프트 (0~255 × (1-Yn)) */
  skinLift: number;
  /** 피부 어두운 부위(눈 밑 등) 추가 리프트 */
  shadowLift: number;
  /** 피부 하이라이트 광택 가산 */
  shine: number;
  /** 피부 하이라이트 번들거림 감쇠 */
  shineDamp: number;
  /** 피부 Cr(붉은기/혈색) 시프트 */
  skinCr: number;
  /** 피부 Cb(노란기/푸른기) 시프트 */
  skinCb: number;
  globalCr: number;
  globalCb: number;
  skinSat: number;
  globalSat: number;
  tintR: number;
  tintG: number;
  tintB: number;
  /** 하이라이트 블룸(소프트 글로우) 강도 0~1 */
  bloom: number;
  /** 입술 붉은기/채도 강화 0~1 (스노우 립 틴트) */
  lipBoost: number;
  /** 눈동자·속눈썹 어두운 디테일 강화 0~1 */
  eyeBoost: number;
  /** 볼 홍조(블러셔) 강도 0~1 */
  blush: number;
}

const MODE_CONFIG: Record<ProcessedMode, ModeConfig> = {
  // ✨ 화사뷰티 — 맑은 피치/로즈 톤 피부 리프트 + 부드러운 글로우 + 생기 있는 혈색
  radiant: {
    smoothRadius: 9,
    smoothEps: 280,
    smoothStrength: 0.93,
    chromaRadius: 9,
    chromaSmooth: 0.7,
    sharpenGlobal: 0.2,
    featureSharpen: 0.8,
    clarityAmount: 0.05,
    curvePower: 0.92,
    contrast: 1.0,
    skinLift: 9,
    shadowLift: 7,
    shine: 10,
    shineDamp: 0,
    skinCr: 2.2,
    skinCb: -0.4,
    globalCr: 0.2,
    globalCb: -0.1,
    skinSat: 0.05,
    globalSat: 0.02,
    tintR: 0.6,
    tintG: 0.3,
    tintB: 0.8,
    bloom: 0.5,
    lipBoost: 0.45,
    eyeBoost: 0.6,
    blush: 0.22,
  },
  // 💎 샤프뷰티 — 핑크기 없이 깨끗한 뉴트럴-쿨 톤 + 잡티 정리 + 이목구비·윤곽 입체감
  sharp: {
    smoothRadius: 9,
    smoothEps: 380,
    smoothStrength: 0.97,
    chromaRadius: 9,
    chromaSmooth: 0.8,
    sharpenGlobal: 0.38,
    featureSharpen: 1.25,
    clarityAmount: 0.22,
    curvePower: 0.985,
    contrast: 1.05,
    skinLift: 8,
    shadowLift: 6,
    shine: 0,
    shineDamp: 8,
    skinCr: -3.0,
    skinCb: 1.2,
    globalCr: -0.5,
    globalCb: 0.4,
    skinSat: -0.03,
    globalSat: 0.01,
    tintR: -1,
    tintG: 0,
    tintB: 1.4,
    bloom: 0,
    lipBoost: 0.45,
    eyeBoost: 1.0,
    blush: 0.15,
  },
  // 🌟 내추럴 — 남녀 모두 자연스럽고 깔끔한 균형 보정
  natural: {
    smoothRadius: 9,
    smoothEps: 240,
    smoothStrength: 0.92,
    chromaRadius: 9,
    chromaSmooth: 0.65,
    sharpenGlobal: 0.2,
    featureSharpen: 0.8,
    clarityAmount: 0.07,
    curvePower: 0.93,
    contrast: 1.0,
    skinLift: 10,
    shadowLift: 8,
    shine: 10,
    shineDamp: 0,
    skinCr: 1.8,
    skinCb: -0.3,
    globalCr: 0.1,
    globalCb: 0,
    skinSat: 0.03,
    globalSat: 0.02,
    tintR: 0.5,
    tintG: 0.5,
    tintB: 0.5,
    bloom: 0.45,
    lipBoost: 0.6,
    eyeBoost: 0.65,
    blush: 0.35,
  },
};

function buildToneLut(power: number, contrast: number): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i += 1) {
    let v = Math.pow(i / 255, power);
    if (contrast !== 1) v = 0.5 + (v - 0.5) * contrast;
    lut[i] = Math.round(clamp01(v) * 255);
  }
  return lut;
}

/* ------------------------------------------------------------------ */
/* 핵심 픽셀 파이프라인                                                */
/* ------------------------------------------------------------------ */

/**
 * RGBA 픽셀 버퍼(data, 길이 w*h*4)를 제자리에서 뷰티 보정합니다.
 * mode === "original" 이면 아무것도 하지 않습니다.
 */
function* beautyPipelineStages(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mode: BeautyMode,
): Generator<void, void, void> {
  if (mode === "original") return;
  const w = Math.floor(width);
  const h = Math.floor(height);
  const n = w * h;
  if (n <= 0 || data.length < n * 4) return;
  const cfg = MODE_CONFIG[mode];
  if (!cfg) return;

  // 해상도 스케일 (768px 기준으로 튜닝된 반경을 이미지 크기에 맞춤)
  const k = Math.min(1.5, Math.max(0.3, Math.min(w, h) / 768));
  const rSmooth = Math.max(2, Math.round(cfg.smoothRadius * k));
  const rChroma = Math.max(2, Math.round(cfg.chromaRadius * k));
  const rSharp = Math.max(1, Math.round(1.4 * k));
  const rClarity = Math.max(3, Math.round(16 * k));
  const rLocal = Math.max(4, Math.round(12 * k));
  const rFeather = Math.max(1, Math.round(2 * k));
  const rMask = Math.max(2, Math.round(6 * k));
  const rBloom = Math.max(6, Math.round(20 * k));
  const epsSmooth = cfg.smoothEps * (0.35 + 0.65 * k); // 작은 해상도에서는 분산이 커지므로 완화

  const boxMean = createBoxMean(w, h);

  const Y = new Float32Array(n);
  const Cb = new Float32Array(n);
  const Cr = new Float32Array(n);

  // 1) RGB → YCbCr (BT.601 full range)
  for (let i = 0, p = 0; i < n; i += 1, p += 4) {
    if ((i & 0x1ffff) === 0x1ffff) yield;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    Y[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    Cb[i] = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    Cr[i] = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  }

  // 메모리 절약: 단계별 임시 버퍼를 재사용합니다 (768px 기준 약 21MB)
  const meanI = new Float32Array(n);
  const meanII = new Float32Array(n);
  const scratch = new Float32Array(n);
  const meanY = new Float32Array(n);

  // 2) YCbCr 피부 영역 마스크 (피부색 범위 + 중앙 가중치, 부드러운 경계)
  const skin = new Float32Array(n);
  {
    const invW = 1 / w;
    const invH = 1 / h;
    for (let y = 0; y < h; y += 1) {
      if ((y & 63) === 63) yield;
      const cy = (y + 0.5) * invH - 0.46;
      const cyTerm = (cy * cy) / (2 * 0.4 * 0.4);
      const rowOff = y * w;
      for (let x = 0; x < w; x += 1) {
        const i = rowOff + x;
        const cb = Cb[i];
        const cr = Cr[i];
        const yy = Y[i];
        // 고전적인 YCbCr 피부 범위(Cb 77~127, Cr 133~173)를 여유 있게 넓힌 소프트 밴드
        let m =
          smoothstep(60, 78, cb) *
          (1 - smoothstep(126, 142, cb)) *
          smoothstep(120, 134, cr) *
          (1 - smoothstep(176, 192, cr)) *
          smoothstep(20, 44, yy) *
          (1 - smoothstep(244, 255, yy)) *
          smoothstep(-4, 14, cr - cb);
        if (m > 0) {
          // 배경/모서리의 우연한 살구색을 줄이기 위한 완만한 중앙 가중치
          const cx = (x + 0.5) * invW - 0.5;
          const prior = 0.78 + 0.22 * Math.exp(-((cx * cx) / (2 * 0.36 * 0.36) + cyTerm));
          m *= prior;
        }
        skin[i] = m;
      }
    }
    // 마스크 가장자리를 부드럽게 (배경↔얼굴 경계에서 보정이 튀지 않도록). 박스 필터는 제자리 적용 가능
    yield* boxMean(skin, rMask, skin);
  }

  yield;
  // 3) 이목구비(엣지 + 어두운 디테일) 마스크
  const feature = new Float32Array(n);
  {
    yield* boxMean(Y, rLocal, meanY);
    for (let y = 0; y < h; y += 1) {
      if ((y & 63) === 63) yield;
      const yUp = y > 0 ? y - 1 : 0;
      const yDn = y < h - 1 ? y + 1 : h - 1;
      const rowOff = y * w;
      const rowUp = yUp * w;
      const rowDn = yDn * w;
      for (let x = 0; x < w; x += 1) {
        const xL = x > 0 ? x - 1 : 0;
        const xR = x < w - 1 ? x + 1 : w - 1;
        const i = rowOff + x;
        const gx = Y[rowOff + xR] - Y[rowOff + xL];
        const gy = Y[rowDn + x] - Y[rowUp + x];
        const g = Math.sqrt(gx * gx + gy * gy);
        // 경계가 뚜렷한 이목구비(눈·눈썹·속눈썹·콧대·입술선·윤곽)
        const edge = smoothstep(10, 48, g);
        // 주변보다 유독 어두운 디테일(눈동자·속눈썹·눈썹·콧구멍·입술선)
        const my = meanY[i];
        const dark = smoothstep(14, 44, my - Y[i]) * smoothstep(14, 46, my);
        const f = edge > dark ? edge : dark;
        feature[i] = f > 1 ? 1 : f;
      }
    }
    // 마스크 페더링 (제자리 적용)
    yield* boxMean(feature, rFeather, feature);
  }

  yield;
  // 4) Guided Filter(자기 유도) 엣지 보존 피부 스무딩
  {
    for (let i = 0; i < n; i += 1) {
      if ((i & 0x1ffff) === 0x1ffff) yield;
      const v = Y[i];
      scratch[i] = v * v;
    }
    yield* boxMean(Y, rSmooth, meanI); // meanI
    yield* boxMean(scratch, rSmooth, meanII); // meanII
    // a = var / (var + eps), b = mean * (1 - a) → meanI=a, meanII=b
    for (let i = 0; i < n; i += 1) {
      if ((i & 0x1ffff) === 0x1ffff) yield;
      const m = meanI[i];
      let variance = meanII[i] - m * m;
      if (variance < 0) variance = 0;
      const a = variance / (variance + epsSmooth);
      meanI[i] = a;
      meanII[i] = m * (1 - a);
    }
    yield* boxMean(meanI, rSmooth, scratch); // meanA
    yield* boxMean(meanII, rSmooth, meanY); // meanB (재사용)
    for (let i = 0; i < n; i += 1) {
      if ((i & 0x1ffff) === 0x1ffff) yield;
      const smoothed = scratch[i] * Y[i] + meanY[i];
      const sk = skin[i];
      if (sk <= 0.001) continue;
      // 이목구비 엣지는 조금 더 덜 건드림 (Guided Filter가 이미 보존하지만 한 겹 더)
      const weight = sk * cfg.smoothStrength * (1 - 0.35 * feature[i]);
      Y[i] += (smoothed - Y[i]) * weight;
    }
  }

  yield;
  // 5) 색차(Cb/Cr) 스무딩 — 붉은기 얼룩/혈색 번짐을 피부 안에서만 정리
  {
    yield* boxMean(Cb, rChroma, meanI);
    yield* boxMean(Cr, rChroma, meanII);
    for (let i = 0; i < n; i += 1) {
      if ((i & 0x1ffff) === 0x1ffff) yield;
      const weight = skin[i] * cfg.chromaSmooth;
      if (weight <= 0.001) continue;
      Cb[i] += (meanI[i] - Cb[i]) * weight;
      Cr[i] += (meanII[i] - Cr[i]) * weight;
    }
  }

  yield;
  // 6) 이목구비 미세 또렷함 (Unsharp Mask + Clarity)
  {
    yield* boxMean(Y, rSharp, meanI); // blurFine
    yield* boxMean(Y, rClarity, meanII); // blurMid
    for (let i = 0; i < n; i += 1) {
      if ((i & 0x1ffff) === 0x1ffff) yield;
      const f = feature[i];
      const sk = skin[i];
      const detail = Y[i] - meanI[i]; // 고주파 미세 디테일
      let delta = detail * (cfg.sharpenGlobal + (cfg.featureSharpen - cfg.sharpenGlobal) * f);
      // 평평한 피부(모공/잡티)는 다시 도드라지지 않게 샤프닝 억제
      delta *= 1 - 0.55 * sk * (1 - f);
      // 중간 반경 로컬 대비 → 윤곽·입체감 (과도한 헤일로 방지용 클램프)
      let clarity = Y[i] - meanII[i];
      if (clarity > 30) clarity = 30;
      else if (clarity < -30) clarity = -30;
      delta += clarity * cfg.clarityAmount * (0.35 + 0.65 * f);
      if (delta > 28) delta = 28;
      else if (delta < -28) delta = -28;
      Y[i] += delta;
    }
  }


  yield;
  // 6.5) 스노우급 포인트 보정 — 입술 틴트 · 눈 또렷함 · 볼 홍조
  {
    // 입술: 피부보다 Cr가 확실히 높은 영역만 소프트 마스크로 잡아 붉은기/채도 강화
    // 눈: feature 마스크 중 어두운 디테일(눈동자·속눈썹·눈썹)을 살짝 더 어둡고 선명하게
    // 볼: 얼굴 중앙 양쪽 볼 위치 가우시안으로 은은한 홍조
    const invW2 = 1 / w;
    const invH2 = 1 / h;
    for (let y = 0; y < h; y += 1) {
      if ((y & 63) === 63) yield;
      const ny = (y + 0.5) * invH2;
      const rowOff = y * w;
      for (let x = 0; x < w; x += 1) {
        const i = rowOff + x;
        const nx = (x + 0.5) * invW2;
        // 입술 마스크: Cr 높음 + Cb 낮음 + 중간 밝기 + 얼굴 하단 중앙 부근
        const lip =
          smoothstep(150, 172, Cr[i]) *
          (1 - smoothstep(112, 126, Cb[i])) *
          smoothstep(30, 60, Y[i]) *
          (1 - smoothstep(205, 235, Y[i])) *
          smoothstep(0.48, 0.6, ny) *
          (1 - smoothstep(0.86, 0.96, ny)) *
          (1 - smoothstep(0.2, 0.34, Math.abs(nx - 0.5)));
        if (lip > 0.01 && cfg.lipBoost > 0) {
          const wgt = lip * cfg.lipBoost;
          Cr[i] += (Cr[i] - 128) * 0.32 * wgt + 4.5 * wgt;
          Cb[i] -= 2.5 * wgt;
          Y[i] -= 3 * wgt; // 살짝 어둡게 해 입술 윤곽 강조
        }
        // 눈 디테일: 어두운 feature를 더 깊게
        if (cfg.eyeBoost > 0) {
          const darkDetail = feature[i] * (1 - smoothstep(70, 150, Y[i]));
          if (darkDetail > 0.01) {
            Y[i] -= 14 * cfg.eyeBoost * darkDetail * (Y[i] / 255 + 0.25);
          }
        }
        // 볼 홍조: 양쪽 볼 가우시안
        if (cfg.blush > 0 && skin[i] > 0.05) {
          const dy = (ny - 0.58) / 0.11;
          const dxL = (nx - 0.3) / 0.13;
          const dxR = (nx - 0.7) / 0.13;
          const g = Math.max(
            Math.exp(-(dxL * dxL + dy * dy)),
            Math.exp(-(dxR * dxR + dy * dy)),
          );
          const wgt = g * skin[i] * cfg.blush;
          if (wgt > 0.01) {
            Cr[i] += 6.5 * wgt;
            Cb[i] -= 1.5 * wgt;
            Y[i] += 2 * wgt;
          }
        }
      }
    }
  }

  yield;
  // 7) 톤/혈색/광택 보정
  const lut = buildToneLut(cfg.curvePower, cfg.contrast);
  for (let i = 0; i < n; i += 1) {
    if ((i & 0x1ffff) === 0x1ffff) yield;
    const sk = skin[i];
    const rawY = Y[i];
    const idx = rawY < 0 ? 0 : rawY > 255 ? 255 : rawY | 0;
    let y2 = lut[idx];
    const yn = y2 / 255;

    // 피부 리프트: 맑고 화사하게, 어두운 피부(눈 밑 그늘 등)는 결을 살리며 추가로 밝힘
    if (sk > 0.001) {
      y2 += cfg.skinLift * sk * (1 - yn);
      y2 += cfg.shadowLift * sk * (1 - smoothstep(70, 190, y2));
      // 피부 하이라이트 광택(물광) 또는 번들거림 완화
      if (cfg.shine > 0) {
        y2 += cfg.shine * sk * smoothstep(196, 238, y2) * (1 - y2 / 255);
      }
      if (cfg.shineDamp > 0) {
        y2 -= cfg.shineDamp * sk * smoothstep(205, 246, y2);
      }
    }
    if (y2 < 0) y2 = 0;
    else if (y2 > 255) y2 = 255;
    Y[i] = y2;

    // 혈색/색온도: 피부에만 프리셋 색조를 얹고, 전역 톤은 아주 약하게
    let cr2 = Cr[i] + cfg.skinCr * sk + cfg.globalCr;
    let cb2 = Cb[i] + cfg.skinCb * sk + cfg.globalCb;
    // 채도: 피부/배경 분리 미세 조정
    const sat = 1 + cfg.skinSat * sk + cfg.globalSat * (1 - sk);
    cr2 = 128 + (cr2 - 128) * sat;
    cb2 = 128 + (cb2 - 128) * sat;
    Cr[i] = cr2;
    Cb[i] = cb2;
  }

  yield;
  // 8) 하이라이트 블룸(소프트 글로우) — radiant/natural 만
  let glow: Float32Array | null = null;
  if (cfg.bloom > 0) {
    for (let i = 0; i < n; i += 1) {
      if ((i & 0x1ffff) === 0x1ffff) yield;
      const v = (Y[i] - 178) / 70;
      meanI[i] = v <= 0 ? 0 : v >= 1 ? 1 : v;
    }
    glow = meanII;
    yield* boxMean(meanI, rBloom, glow);
  }

  yield;
  // 9) YCbCr → RGB (+ 전역 틴트 + 블룸 스크린 합성)
  for (let i = 0, p = 0; i < n; i += 1, p += 4) {
    if ((i & 0x1ffff) === 0x1ffff) yield;
    const yy = Y[i];
    const cb = Cb[i] - 128;
    const cr = Cr[i] - 128;
    let r = yy + 1.402 * cr;
    let g = yy - 0.344136 * cb - 0.714136 * cr;
    let b = yy + 1.772 * cb;

    r += cfg.tintR;
    g += cfg.tintG;
    b += cfg.tintB;

    if (glow) {
      const gl = glow[i] * cfg.bloom;
      if (gl > 0.002) {
        // 따뜻한 피치빛 소프트 글로우 (screen 합성)
        r = 255 - (255 - r) * (1 - 0.2 * gl);
        g = 255 - (255 - g) * (1 - 0.145 * gl);
        b = 255 - (255 - b) * (1 - 0.145 * gl);
      }
    }

    data[p] = r < 0 ? 0 : r > 255 ? 255 : r + 0.5;
    data[p + 1] = g < 0 ? 0 : g > 255 ? 255 : g + 0.5;
    data[p + 2] = b < 0 ? 0 : b > 255 ? 255 : b + 0.5;
    // 알파(data[p+3])는 그대로 유지
  }
}

/** 동기 실행 (공유 카드 등) */
export function applyBeautyPipeline(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mode: BeautyMode,
): void {
  for (const _ of beautyPipelineStages(data, width, height, mode)) {
    // 단계 사이 양보 없이 끝까지 실행
  }
}

/**
 * 비동기 실행 (미리보기): 파이프라인이 잘게 쪼개 양보 지점을 내주면
 * 약 8ms 이상 연속으로 돌았을 때만 실제로 이벤트 루프에 양보합니다.
 * 원본 사진이 화면에 그대로 떠 있는 동안 백그라운드에서 계산되므로,
 * 메인 스레드가 오래 막혀 흰 화면으로 번쩍이는 현상을 막습니다.
 */
export async function applyBeautyPipelineAsync(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mode: BeautyMode,
): Promise<void> {
  let lastYield = performance.now();
  for (const _ of beautyPipelineStages(data, width, height, mode)) {
    const now = performance.now();
    if (now - lastYield >= 4) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      lastYield = performance.now();
    }
  }
}

/* ------------------------------------------------------------------ */
/* 이미지/canvas 연동                                                   */
/* ------------------------------------------------------------------ */

// 미리보기 연산량을 줄여 촬영 직후 메인 스레드 부담을 낮춥니다 (화면 표시 크기 대비 충분한 해상도).
export const PREVIEW_MAX_SIDE = 384;

export function loadPhotoForCanvas(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("photo load failed"));
    img.src = dataUrl;
  });
}

/** canvas를 비동기로 JPEG 인코딩해 data URL로 돌려줍니다 (동기 toDataURL 회피). */
async function encodeCanvasJpeg(canvas: HTMLCanvasElement, quality: number): Promise<string> {
  const blob = await new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob === "function") {
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality);
    } else {
      resolve(null);
    }
  });
  if (!blob) return canvas.toDataURL("image/jpeg", quality);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("photo encode failed"));
    reader.readAsDataURL(blob);
  });
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * 미리보기용: 원본(압축본) data URL 에 뷰티 엔진을 적용해 data URL 로 돌려줍니다.
 * - 최대 변을 maxSide(기본 600px) 이하로 제한해 백그라운드에서 시간 분할 처리.
 * - mode === "original" 이면 원본 data URL을 그대로 반환.
 * - 픽셀 접근이 막히면(테인트 캔버스 등) 원본을 그대로 반환.
 */
export async function renderBeautifiedPreview(
  dataUrl: string,
  mode: BeautyMode,
  options?: { maxSide?: number; quality?: number; delayMs?: number },
): Promise<string> {
  if (mode === "original") return dataUrl;
  // 원본 미리보기가 화면에 먼저 그려진 뒤 백그라운드에서 보정을 시작합니다.
  // (작은 썸네일 연산은 가벼워 지연 없이 바로 처리)
  const delayMs = options?.delayMs ?? ((!options?.maxSide || options.maxSide > 224) ? 350 : 0);
  if (delayMs > 0) {
    await new Promise<void>((resolve) => setTimeout(resolve, delayMs));
  }
  const img = await loadPhotoForCanvas(dataUrl);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) return dataUrl;

  const maxSide = options?.maxSide ?? PREVIEW_MAX_SIDE;
  const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return dataUrl;

  // 그리기 실패 시 투명/흰 캔버스가 화면을 대체하지 않도록 어두운 배경을 먼저 깝니다.
  ctx.fillStyle = "#07040f";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);

  const statsOf = (data: Uint8ClampedArray) => {
    let sum = 0;
    let sumSq = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 16) {
      const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
      sum += v;
      sumSq += v * v;
      n += 1;
    }
    const mean = n ? sum / n : 0;
    return { mean, std: Math.sqrt(Math.max(0, sumSq / Math.max(1, n) - mean * mean)) };
  };

  try {
    const imageData = ctx.getImageData(0, 0, w, h);
    const before = statsOf(imageData.data);
    // 입력 캔버스 자체가 단색(그리기 실패)이면 보정본을 만들지 않고 원본 유지
    if (before.std < 2) return dataUrl;
    await applyBeautyPipelineAsync(imageData.data, w, h, mode);
    const after = statsOf(imageData.data);
    // 보정 결과가 하얗게 날아가거나 단색이 됐으면 화면에 올리지 않고 원본 유지
    if (after.std < 2 || (after.mean > 245 && before.mean < 200)) return dataUrl;
    ctx.putImageData(imageData, 0, 0);
  } catch {
    return dataUrl;
  }
  try {
    return await encodeCanvasJpeg(canvas, options?.quality ?? 0.9);
  } catch {
    return dataUrl;
  }
}

/**
 * 공유 카드용: cover 크롭한 w×h 사진에 뷰티 엔진을 적용한 캔버스.
 * 보정 모드에서는 2배 슈퍼샘플링 후 최종 크기로 그려 더 매끈하게 보입니다.
 */
function buildBeautifiedPhotoCanvas(
  img: HTMLImageElement,
  w: number,
  h: number,
  mode: BeautyMode,
): HTMLCanvasElement | null {
  const sourceW = img.naturalWidth || img.width;
  const sourceH = img.naturalHeight || img.height;
  if (!sourceW || !sourceH) return null;

  const supersample = mode === "original" ? 1 : 2;
  const cw = Math.max(1, Math.round(w * supersample));
  const ch = Math.max(1, Math.round(h * supersample));

  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  // cover 크롭 (얼굴이 위쪽에 오는 셀카가 많아 세로는 살짝 위로 치우침)
  const scale = Math.max(cw / sourceW, ch / sourceH);
  const cropW = cw / scale;
  const cropH = ch / scale;
  const sx = (sourceW - cropW) / 2;
  const sy = Math.max(0, (sourceH - cropH) * 0.28);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, cw, ch);

  if (mode !== "original") {
    try {
      const imageData = ctx.getImageData(0, 0, cw, ch);
      applyBeautyPipeline(imageData.data, cw, ch, mode);
      ctx.putImageData(imageData, 0, 0);
    } catch {
      // 픽셀 접근이 막혀도(테인트 캔버스 등) 크롭된 사진만 적용
    }
  }
  return canvas;
}

const HALO_COLORS: Record<BeautyMode, [string, string]> = {
  radiant: ["rgba(255, 224, 196, 0.38)", "rgba(196, 181, 253, 0.2)"],
  natural: ["rgba(255, 236, 214, 0.3)", "rgba(196, 181, 253, 0.18)"],
  sharp: ["rgba(190, 216, 255, 0.32)", "rgba(167, 139, 250, 0.18)"],
  original: ["rgba(255, 255, 255, 0.16)", "rgba(196, 181, 253, 0.1)"],
};

/**
 * 뷰티 보정된 인물 사진을 둥근 사각형(radius) 프레임으로 그립니다.
 * 뒤에 은은한 글로우와 골드 테두리가 함께 그려집니다.
 */
export function drawBeautifiedPortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  mode: BeautyMode = "radiant",
): void {
  const cx = x + w / 2;
  const cy = y + h / 2;

  // 1) 뒤 은은한 글로우 (프리셋별 색온도)
  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy, w * 0.22, cx, cy, w * 0.92);
  const [haloInner, haloOuter] = HALO_COLORS[mode] ?? HALO_COLORS.radiant;
  halo.addColorStop(0, haloInner);
  halo.addColorStop(0.55, haloOuter);
  halo.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(x - w * 0.6, y - h * 0.6, w * 2.2, h * 2.2);
  ctx.restore();

  // 2) 뷰티 엔진으로 보정한 사진 (둥근 클립)
  const photo = buildBeautifiedPhotoCanvas(img, w, h, mode);
  if (photo) {
    ctx.save();
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(photo, x, y, w, h);
    ctx.restore();
  }

  // 3) 골드 테두리
  ctx.save();
  roundedRectPath(ctx, x, y, w, h, radius);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(242, 198, 109, 0.9)";
  ctx.shadowColor = "rgba(242, 198, 109, 0.55)";
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.restore();
}

export function beautyLabel(mode: BeautyMode, locale: string): { chip: string; name: string; tagline: string } {
  const preset = beautyPreset(mode);
  if (locale === "ko") return preset;
  const table: Record<string, Record<string, { chip: string; name: string; tagline: string }>> = {
    en: {
      radiant: { chip: "✨ Glow", name: "Glow Beauty", tagline: "Clear peach-rose tone lift with soft radiance" },
      sharp: { chip: "💎 Sharp", name: "Sharp Beauty", tagline: "Clean neutral-cool tone, clearer features and contour" },
      natural: { chip: "🌟 Natural", name: "Natural", tagline: "Balanced retouch that looks clean and natural for everyone" },
      original: { chip: "Original", name: "Original", tagline: "Your photo without retouching" },
    },
    ja: {
      radiant: { chip: "✨ 華やか", name: "華やかビューティー", tagline: "澄んだピーチ・ローズトーンと柔らかな輝き" },
      sharp: { chip: "💎 シャープ", name: "シャープビューティー", tagline: "クリーンなニュートラルクールトーン、はっきりした輪郭" },
      natural: { chip: "🌟 ナチュラル", name: "ナチュラル", tagline: "誰でも自然できれいに見えるバランス補正" },
      original: { chip: "原本", name: "原本", tagline: "補正なしの元の写真" },
    },
    zh: {
      radiant: { chip: "✨ 亮丽", name: "亮丽美颜", tagline: "清透蜜桃玫瑰色调与柔和光泽" },
      sharp: { chip: "💎 清晰", name: "清晰美颜", tagline: "干净中性冷色调，五官轮廓更清晰" },
      natural: { chip: "🌟 自然", name: "自然", tagline: "男女都自然干净的平衡修图" },
      original: { chip: "原图", name: "原图", tagline: "未修图的原照片" },
    },
  };
  return table[locale]?.[mode] ?? preset;
}
