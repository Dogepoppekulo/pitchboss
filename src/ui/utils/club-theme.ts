export interface ClubThemePalette {
  primaryHex: string;
  secondaryHex: string;
  mode: 'light' | 'dark';
  bgSourceHex: string;
  textPrimary: string;
  textMuted: string;
  accentInk: string;
  btnBg: string;
  btnText: string;
  anchorHue: number;
  secondaryHue: number;
  isMonochrome: boolean;
  bgDeep: string;
  bgBase: string;
  bgMid: string;
  bgGlow: string;
  bgGlowSecondary: string;
  streak: string;
  panelTop: string;
  panelBottom: string;
  sidebarBg: string;
  surfaceInner: string;
  tableHeadBg: string;
  borderSubtle: string;
  borderStrong: string;
  accent: string;
}

interface HslColor {
  h: number;
  s: number;
  l: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function parseHexToRgb(hex: string | undefined, fallback = '#00529f'): [number, number, number] {
  const raw = (hex || fallback).trim().replace(/^#/, '');
  let normalized = raw;
  if (/^[0-9a-fA-F]{3}$/.test(normalized)) {
    normalized = normalized
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return parseHexToRgb(fallback, '#00529f');
  }
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  weightB: number
): [number, number, number] {
  const t = clamp(weightB, 0, 1);
  return [
    a[0] * (1 - t) + b[0] * t,
    a[1] * (1 - t) + b[1] * t,
    a[2] * (1 - t) + b[2] * t,
  ];
}

function rgbToHsl(r: number, g: number, b: number): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  h *= 60;
  return { h, s, l };
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hn) * 255),
    Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  ];
}

export function relativeLuminanceFromRgb(r: number, g: number, b: number): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexToRgb(hex);
  return relativeLuminanceFromRgb(r, g, b);
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Returns dark or white ink guaranteeing maximum readability over a given hex background.
 */
export function getReadableTextOnHex(hex: string | undefined): '#0b0f17' | '#ffffff' {
  const safe = hex || '#1e293b';
  const cDark = contrastRatio(safe, '#0b0f17');
  const cLight = contrastRatio(safe, '#ffffff');
  return cDark > cLight + 0.8 ? '#0b0f17' : '#ffffff';
}

/**
 * Picks a vibrant, distinct team color for standings/scoreboard accents, promoting secondary
 * only when primary is near-pitch-black (< 0.025 luminance) and secondary has higher luminance.
 */
export function getStandingsRowColor(primaryHex?: string, secondaryHex?: string): string {
  const p = primaryHex || '#ffffff';
  const s = secondaryHex || '#38bdf8';
  const lumP = relativeLuminance(p);
  const lumS = relativeLuminance(s);
  if (lumP < 0.025 && lumS > 0.08) {
    return s;
  }
  return p;
}

function rgbaStr(rgb: [number, number, number], alpha: number): string {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;
}

/**
 * Computes an unmistakable club-colored studio palette with automatic WCAG >= 4.5:1 contrast safety:
 * - Very dark primary colors (e.g. black #111111) automatically promote the secondary color as background.
 * - Light backgrounds (white/yellow/sky) render in light mode with secondary/black ink text.
 * - Saturated chromatic clubs (e.g. AC Milan red, Inter blue) render visibly in club color with white text
 *   whenever dark secondary text would blend or fall under 4.5:1 contrast.
 */
export function computeClubTheme(primaryHex: string, secondaryHex: string): ClubThemePalette {
  const safePrimary = primaryHex || '#00529f';
  const safeSecondary = secondaryHex || '#ffffff';

  const lumP = relativeLuminance(safePrimary);
  const lumS = relativeLuminance(safeSecondary);

  // Rule 1: If primary is very dark/black, promote lighter secondary as background
  const swapDarkPrimary = lumP < 0.045 && lumS > lumP + 0.08;
  const bgSourceHex = swapDarkPrimary ? safeSecondary : safePrimary;
  const partnerHex = swapDarkPrimary ? safePrimary : safeSecondary;

  const bgRgb = parseHexToRgb(bgSourceHex, '#00529f');
  const bgHsl = rgbToHsl(...bgRgb);
  const partnerRgb = parseHexToRgb(partnerHex, '#ffffff');
  const partnerHsl = rgbToHsl(...partnerRgb);

  const isLightMode = relativeLuminanceFromRgb(...bgRgb) >= 0.34;
  const isMonochrome = bgHsl.s < 0.14 && partnerHsl.s < 0.14;
  const anchorHue = Math.round(bgHsl.s >= 0.14 ? bgHsl.h : partnerHsl.s >= 0.14 ? partnerHsl.h : 220);
  const secondaryHue = Math.round(partnerHsl.s >= 0.14 ? partnerHsl.h : (anchorHue + 20) % 360);

  if (isLightMode) {
    // Light surface (Juventus white, Real Madrid white, Dortmund yellow, Villarreal yellow, etc.)
    const bgMidRgb = mixRgb(bgRgb, [255, 255, 255], 0.14);
    const bgBaseRgb = mixRgb(bgRgb, [241, 245, 249], 0.12);
    const bgDeepRgb = mixRgb(bgRgb, [203, 213, 225], 0.24);
    const panelTopRgb = mixRgb(bgRgb, [255, 255, 255], 0.62);
    const panelBotRgb = mixRgb(bgRgb, [248, 250, 252], 0.48);
    const sidebarRgb = mixRgb(bgRgb, [255, 255, 255], 0.56);
    const innerRgb = mixRgb(bgRgb, [226, 232, 240], 0.54);
    const tableHeadRgb = mixRgb(bgRgb, [226, 232, 240], 0.42);
    const panelMidHex = rgbToHex(...mixRgb(panelTopRgb, panelBotRgb, 0.5));

    // Prefer club partner color for text if contrast >= 4.5, otherwise highest-contrast slate/white
    const partnerCr = contrastRatio(panelMidHex, partnerHex);
    const darkInk = '#0f172a';
    const whiteInk = '#ffffff';
    const textPrimary =
      partnerCr >= 4.5
        ? partnerHex
        : contrastRatio(panelMidHex, darkInk) >= contrastRatio(panelMidHex, whiteInk)
          ? darkInk
          : whiteInk;

    const textRgb = parseHexToRgb(textPrimary, darkInk);
    let mutedRgb = mixRgb(textRgb, panelBotRgb, 0.30);
    if (contrastRatio(panelMidHex, rgbToHex(...mutedRgb)) < 4.5) {
      mutedRgb = mixRgb(textRgb, panelBotRgb, 0.14);
    }
    const textMuted = rgbToHex(...mutedRgb);

    // Accent ink for highlights in light mode (readable >= 4.5 on panel)
    const accentCandidate = partnerHsl.s >= 0.25 && contrastRatio(panelMidHex, partnerHex) >= 4.5
      ? partnerHex
      : bgHsl.s >= 0.35
        ? rgbToHex(...hslToRgb(bgHsl.h, clamp(bgHsl.s, 0.55, 0.9), 0.28))
        : textPrimary;
    const accentInk =
      contrastRatio(panelMidHex, accentCandidate) >= 4.5 ? accentCandidate : textPrimary;

    // Primary CTA buttons contrast cleanly with both text and panel
    const btnBg = accentInk;
    const btnText = contrastRatio(btnBg, whiteInk) >= 4.5 ? whiteInk : darkInk;

    const borderRefRgb = partnerHsl.s >= 0.2 && contrastRatio(panelMidHex, partnerHex) >= 3
      ? partnerRgb
      : [15, 23, 42] as [number, number, number];

    return {
      primaryHex: safePrimary,
      secondaryHex: safeSecondary,
      mode: 'light',
      bgSourceHex,
      textPrimary,
      textMuted,
      accentInk,
      btnBg,
      btnText,
      anchorHue,
      secondaryHue,
      isMonochrome,
      bgMid: rgbToHex(...bgMidRgb),
      bgBase: rgbToHex(...bgBaseRgb),
      bgDeep: rgbToHex(...bgDeepRgb),
      bgGlow: rgbaStr(partnerHsl.s >= 0.25 ? partnerRgb : bgRgb, 0.18),
      bgGlowSecondary: rgbaStr(bgRgb, 0.22),
      streak: rgbaStr(borderRefRgb, 0.08),
      panelTop: rgbaStr(panelTopRgb, 0.94),
      panelBottom: rgbaStr(panelBotRgb, 0.96),
      sidebarBg: rgbaStr(sidebarRgb, 0.96),
      surfaceInner: rgbaStr(innerRgb, 0.78),
      tableHeadBg: rgbToHex(...tableHeadRgb),
      borderSubtle: rgbaStr(borderRefRgb, 0.18),
      borderStrong: rgbaStr(borderRefRgb, 0.38),
      accent: accentInk,
    };
  }

  // Chromatic Dark/Medium Surface (AC Milan red, Inter blue, Liverpool red, Fiorentina purple, Roma burgundy, etc.)
  const sat = clamp(bgHsl.s, 0.38, 0.88);
  const bgMidRgb = hslToRgb(bgHsl.h, sat, clamp(bgHsl.l * 0.88, 0.26, 0.38));
  const bgBaseRgb = hslToRgb(bgHsl.h, clamp(sat * 0.95, 0.34, 0.84), clamp(bgHsl.l * 0.68, 0.19, 0.29));
  const bgDeepRgb = hslToRgb(bgHsl.h, clamp(sat * 0.9, 0.30, 0.78), clamp(bgHsl.l * 0.48, 0.13, 0.21));
  const panelTopRgb = hslToRgb(bgHsl.h, clamp(sat * 0.88, 0.30, 0.78), clamp(bgHsl.l * 0.72, 0.22, 0.31));
  const panelBotRgb = hslToRgb(bgHsl.h, clamp(sat * 0.85, 0.28, 0.76), clamp(bgHsl.l * 0.56, 0.16, 0.24));
  const sidebarRgb = hslToRgb(bgHsl.h, clamp(sat * 0.9, 0.30, 0.80), clamp(bgHsl.l * 0.52, 0.14, 0.22));
  const innerRgb = hslToRgb(bgHsl.h, clamp(sat * 0.78, 0.25, 0.72), clamp(bgHsl.l * 0.42, 0.11, 0.18));
  const tableHeadRgb = hslToRgb(bgHsl.h, clamp(sat * 0.85, 0.28, 0.76), clamp(bgHsl.l * 0.62, 0.18, 0.26));

  const panelMidHex = rgbToHex(...mixRgb(panelTopRgb, panelBotRgb, 0.5));
  const whiteInk = '#ffffff';
  const darkInk = '#0f172a';
  const partnerCr = contrastRatio(panelMidHex, partnerHex);

  // Rule 2: If partner color fails WCAG 4.5:1 (e.g. black on AC Milan red!), automatically switch to white
  const textPrimary =
    partnerCr >= 4.5
      ? partnerHex
      : contrastRatio(panelMidHex, whiteInk) >= contrastRatio(panelMidHex, darkInk)
        ? whiteInk
        : darkInk;

  const textRgb = parseHexToRgb(textPrimary, whiteInk);
  let mutedRgb = mixRgb(textRgb, panelBotRgb, 0.20);
  if (contrastRatio(panelMidHex, rgbToHex(...mutedRgb)) < 4.5) {
    mutedRgb = mixRgb(textRgb, panelBotRgb, 0.08);
  }
  const textMuted = rgbToHex(...mutedRgb);

  const whiteAccent = '#ffffff';
  const goldAccent = '#fde047';
  const accentInk =
    contrastRatio(panelMidHex, whiteAccent) >= 4.8
      ? whiteAccent
      : contrastRatio(panelMidHex, goldAccent) >= 4.5
        ? goldAccent
        : whiteInk;

  return {
    primaryHex: safePrimary,
    secondaryHex: safeSecondary,
    mode: 'dark',
    bgSourceHex,
    textPrimary,
    textMuted,
    accentInk,
    btnBg: whiteAccent,
    btnText: '#090d16',
    anchorHue,
    secondaryHue,
    isMonochrome,
    bgDeep: rgbToHex(...bgDeepRgb),
    bgBase: rgbToHex(...bgBaseRgb),
    bgMid: rgbToHex(...bgMidRgb),
    bgGlow: rgbaStr(bgRgb, 0.42),
    bgGlowSecondary: rgbaStr(partnerHsl.s >= 0.25 ? partnerRgb : bgRgb, 0.24),
    streak: rgbaStr([255, 255, 255], 0.14),
    panelTop: rgbaStr(panelTopRgb, 0.90),
    panelBottom: rgbaStr(panelBotRgb, 0.95),
    sidebarBg: rgbaStr(sidebarRgb, 0.94),
    surfaceInner: rgbaStr(innerRgb, 0.72),
    tableHeadBg: rgbToHex(...tableHeadRgb),
    borderSubtle: rgbaStr(textRgb, 0.18),
    borderStrong: rgbaStr(textRgb, 0.34),
    accent: accentInk,
  };
}

export function clubThemeToCssVars(palette: ClubThemePalette): Record<string, string> {
  return {
    '--club-primary': palette.primaryHex,
    '--club-secondary': palette.secondaryHex,
    '--club-bg-source': palette.bgSourceHex,
    '--club-text': palette.textPrimary,
    '--club-text-muted': palette.textMuted,
    '--club-accent-ink': palette.accentInk,
    '--club-btn-bg': palette.btnBg,
    '--club-btn-text': palette.btnText,
    '--club-bg-deep': palette.bgDeep,
    '--club-bg-base': palette.bgBase,
    '--club-bg-mid': palette.bgMid,
    '--club-bg-glow': palette.bgGlow,
    '--club-bg-glow-secondary': palette.bgGlowSecondary,
    '--club-streak': palette.streak,
    '--club-panel-top': palette.panelTop,
    '--club-panel-bottom': palette.panelBottom,
    '--club-sidebar-bg': palette.sidebarBg,
    '--club-surface-inner': palette.surfaceInner,
    '--club-table-head': palette.tableHeadBg,
    '--club-border-subtle': palette.borderSubtle,
    '--club-border-strong': palette.borderStrong,
    '--club-accent': palette.accent,
  };
}
